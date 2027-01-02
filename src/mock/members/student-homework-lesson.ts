/**
 * `StudentHomeworkLessonApi` on the mock store — homeworks, photo batches, the AI check and the live lesson
 * (docs/spec/90-addendum-5.md Part A is canonical; 03-student-homework-lesson.md §3 – §4; 00 §2.6 – §2.7;
 * 90-addendum-3 for the daily budgets; 90-addendum-6 §4 – §5 for verdict scripting and timing).
 *
 * Order of the checks inside a method is the SITE's order (A.5 "site order": the first failing condition
 * wins) — e.g. the per-student hourly limit of a check is consumed before anything is validated, and an
 * upload is validated before the homework is looked up.
 *
 * A homework check is asynchronous: `startHomeworkCheck` creates a PENDING row and schedules two jobs on the
 * mock clock (PENDING → CHECKING at +1 s, terminal at +8 s). The handlers below apply the terminal step —
 * verdicts, statuses, photo detach, notification, events, journal — exactly once, inside the first API call
 * made after the job became due. A hand-in of the lesson works the same way, but its acceptance, check and
 * projection are `ctx.submissions` (`rules/lesson-submission.ts`, 96 R13): the whiteboard hands in through them too.
 *
 * Privacy: every response is a projection. `errorKind`, `errorNote`, `confidence`, `copySuspected`,
 * `injectionSuspected`, `injectionNote`, `modelUsed`, the raw error text, reference answers, teacher
 * planning fields and attendance never leave this file.
 */
import type { StudentHomeworkLessonApi } from "@/api/client";
import { isApiError, type ApiError } from "@/api/errors";
import type {
  ActiveLessonDto,
  AttachedPhoto,
  DerivedLessonStatus,
  HomeworkAssignment,
  HomeworkCheck,
  HomeworkNumberMark,
  HomeworkNumberStatus,
  HomeworkSummaryDto,
  Lesson,
  LessonAssignmentItem,
  LessonItemDto,
  LessonItemStateDto,
  LessonItemSubmission,
  LessonParticipant,
  Locale,
  SolutionCheckStatus,
  StudentCheckDto,
  StudentCheckResultDto,
  StudentHomeworkNumberDto,
  TopicHomeworkNumber,
  UploadCallOptions,
} from "@/api/types";
import { AI_QUEUES, LIMITS, RETRY_AFTER_SECONDS, aiBudgetLimit } from "@/api/types";
import { homeworkLabelWithTopics } from "@/domain/auto-title";
import { LOST_CHECK_AFTER_MS } from "@/domain/check-queue-state";
import { allowedPhotoExtensions } from "@/domain/files";
import { homeworkAttentionRank, sortHomeworksByAttention, type AttentionHomework } from "@/domain/homework-attention";
import { canRequestHomeworkEdit } from "@/domain/homework-edit";
import { homeworkPdfFileNames } from "@/domain/homework-pdf-name";
import { homeworkPhotoLimit } from "@/domain/homework-photo-limit";
import { buildHomeworkPhotoGallery } from "@/domain/homework-photos";
import { deriveLessonStatus, lessonClosesAt, pickOpenLesson } from "@/domain/lesson-status";
import { LESSON_SUBMISSION_MAX_PHOTOS, canSubmitLessonItem, isExtraPartUnlocked, isLessonItemClosed, isLessonItemPassed } from "@/domain/lesson-live";
import { DAY_MS, MINUTE_MS } from "@/domain/moscow-time";
import { compareHomeworkNumbers, normalizeHomeworkNumber } from "@/domain/numbers";
import type { ReferenceAnswer } from "@/domain/reference-answer-leak";
import { createRecentMemory } from "@/domain/repeat-guard";
import { lessonTopicTitles } from "@/domain/schedule-view";
import { NO_AI_CONSENT_ERROR, classifySolutionCheckError } from "@/domain/solution-check-error-text";
import { selectCompletedCheckIdsToPrune } from "@/domain/solution-check-history";
import {
  MAX_DECODED_PIXELS,
  classifySolutionFile,
  isServerConvertible,
  readImageSize,
  realFormatOf,
  safeSolutionFileName,
  solutionFileExtension,
  toJpegFileName,
} from "@/domain/solution-photo-format";
import { toStudentFacingResults } from "@/domain/solution-check-student-view";
import { clippedText } from "@/domain/storable";
import {
  MAX_ORIGINAL_FILE_NAME_LENGTH,
  MAX_UPLOAD_SIZE_BYTES,
  UploadValidationError,
  validateUploadMetadata,
  validateUploadedBytes,
} from "@/domain/upload-validation";
import { DEVICE_ZONE } from "@/domain/time-zone";
import { whiteboardPhase } from "@/domain/whiteboard";
import { getDictionary } from "@/i18n/get-dictionary";
import { format, plural } from "@/lib/i18n/format";

import type { MockContext } from "../context";
import type { MockControls } from "../controls";
import { liveItemState } from "../rules/lesson-submission";
import { retryAfterSeconds } from "../rules/rate-limit";
import type { MockJob, MockRowScript, MockUser, ScriptedResult } from "../store/schema";
import { MOCK_MODEL_NAME, failedCheckError, failureRefundsBudget, scriptHomeworkCheck, settleScriptedResults } from "../verdict-script";

/** `getStudentLiveLesson`: lessons that started at most 24 hours ago, the first 20 by `startsAt`. */
const LIVE_LESSON_LOOKBACK_MS = DAY_MS;
const LIVE_LESSON_CANDIDATES = 20;

const HOMEWORK_BUDGET = "api:homework-checks:global";

const JOBS = { begin: "homeworkCheck.begin", finish: "homeworkCheck.finish" } as const;

/** Raw texts the site's worker stores for a failure before the model is called (03 §4.5). */
const RAW_ERRORS = {
  disabled: "Автопроверка отключена разработчиком.",
  nothingToCheck: "Нет фото решения или номеров для проверки.",
} as const;

/** A file of the request that has a size, with its content; null = the bytes cannot be read, the file is judged by its name. */
type PickedPhoto = { uri: string; name: string; mimeType: string; size: number; bytes: Uint8Array | null };

/**
 * A picked photo after the checks of its format: trimmed name, MIME type of the extension. `converted` — a
 * server-convertible image (HEIC, WEBP…) the mock "converted" to JPEG: its bytes are not a JPEG. `sentName` — the name
 * in the words of a later refusal.
 */
type ValidatedPhoto = { uri: string; originalName: string; mimeType: string; size: number; converted: boolean; sentName: string; bytes: Uint8Array | null };

/** What a homework remembers of a photo it has just attached (95-sync-student M2). */
type RecentPhoto = { photoId: string; fileId: string; createdAt: string };

/** A repeated upload of the same bytes is recognised for ten minutes (site `recentUploads`). */
const RECENT_UPLOAD_MS = 10 * MINUTE_MS;

/** So many bytes of a photo go into its fingerprint; compressed pictures of one size differ long before that. */
const FINGERPRINT_SAMPLES = 65_536;

/**
 * [MOBILE] The site's SHA-256 of the sent bytes, as something a phone computes at once: the length and an FNV-1a hash of
 * evenly taken bytes.
 */
function photoFingerprint(bytes: Uint8Array): string {
  const step = Math.max(1, Math.floor(bytes.length / FINGERPRINT_SAMPLES));
  let hash = 0x811c9dc5;
  for (let index = 0; index < bytes.length; index += step) hash = Math.imul(hash ^ (bytes[index] ?? 0), 0x01000193);
  return `${bytes.length}:${(hash >>> 0).toString(36)}`;
}

/** A number of a homework with the student's own state. */
type HomeworkNumberView = { number: TopicHomeworkNumber; status: HomeworkNumberStatus | null; note: string };

type HomeworkView = {
  assignment: HomeworkAssignment;
  summary: Omit<HomeworkSummaryDto, "numbers">;
  numbers: HomeworkNumberView[];
  latestCheck: HomeworkCheck | undefined;
};

/** One item of a participant's set with what the live rules need. */
type LessonItemView = {
  item: LessonAssignmentItem;
  /** Newest submission by `submittedAt`. */
  latest: LessonItemSubmission | undefined;
  state: ReturnType<typeof liveItemState>;
};

type NextCheckOutcome = NonNullable<MockControls["nextCheckOutcome"]>;

const isActiveStatus = (status: string): boolean => status === "PENDING" || status === "CHECKING";

const localeOfJob = (job: MockJob): Locale => (job.payload.locale === "en" ? "en" : "ru");

export function createStudentHomeworkLesson(ctx: MockContext): StudentHomeworkLessonApi {
  const { store, errors, auth, q, limits } = ctx;

  // ───────────────────────────── shared: queue, budgets, uploads ─────────────────────────────

  /**
   * The photos attached in the last minutes: «homework + content» → the row. It is checked against the row itself, so a
   * deleted photo may be sent again and a re-seeded dataset is not confused with the old one.
   */
  const recentUploads = createRecentMemory<RecentPhoto>(RECENT_UPLOAD_MS, ctx.now);

  /** `503 queueFull` of the two start endpoints: the demo switch, or 200 checks really waiting. */
  const assertQueueHasRoom = (target: "homework" | "lesson"): void => {
    const waiting = store.homeworkChecks.count((check) => check.status === "PENDING") + store.submissions.count((submission) => submission.status === "PENDING");
    if (!ctx.switches.current().checkQueueFull && waiting < AI_QUEUES.checkQueueMax) return;
    errors.fail({
      status: 503,
      code: "queueFull",
      message: (dict) => (target === "homework" ? dict.apiStudent.homeworkChecks.queueFull : dict.apiStudent.lessonSubmissions.queueFull),
      retryAfterSeconds: RETRY_AFTER_SECONDS.checkQueueFull,
    });
  };

  /** How many photos may be attached to a homework of his now: without the AI no check ever takes the earlier ones away. */
  const photoLimitOf = (studentId: string): number => homeworkPhotoLimit(ctx.settings(), ctx.ai.mode(studentId, "homework") !== "off");

  /** «не больше N фото» — the one `photoLimit` error of both upload endpoints (`params.max`). */
  const photoLimitError = (target: "homework" | "lesson", max: number): ApiError => {
    const dict = ctx.dict();
    const template = target === "homework" ? dict.apiStudent.homeworkSubmissions.photoLimit : dict.apiStudent.lessonSubmissions.photoLimit;
    return errors.make({
      status: 400,
      code: "photoLimit",
      message: format(template, { count: plural(ctx.locale(), max, dict.apiStudent.upload.photoCount) }),
      params: { max },
    });
  };

  /** The class of a `validateUploadMetadata` refusal (00 §2.4), with the validator's own text. */
  const uploadMetadataError = (error: unknown): ApiError => {
    const texts = ctx.dict().topics.lib.upload;
    const message = error instanceof UploadValidationError ? error.message : null;
    if (message === format(texts.nameTooLong, { max: MAX_ORIGINAL_FILE_NAME_LENGTH })) {
      return errors.make({ status: 400, code: "uploadBadName", message: texts.nameTooLong, params: { max: MAX_ORIGINAL_FILE_NAME_LENGTH } });
    }
    if (message === texts.badChars) return errors.make({ status: 400, code: "uploadBadName", message });
    if (message === texts.extension || message === texts.mimeMismatch) return errors.make({ status: 400, code: "uploadUnsupportedType", message });
    // Unreachable for student photos (the aggregate checks run first); kept for parity with the validator.
    if (message === texts.tooBig) return errors.make({ status: 413, code: "uploadTooLarge", message });
    if (message === texts.emptySize) return errors.make({ status: 400, code: "uploadRejected", message });
    // The content checks of `saveUploadedFile` (`validateUploadedBytes`) answer 400 with the validator's text.
    if (message === texts.sizeMismatch) return errors.make({ status: 400, code: "uploadRejected", message });
    if (message === texts.signature) return errors.make({ status: 400, code: "uploadUnsupportedType", message });
    return errors.make({ status: 400, code: "uploadRejected", message: (dict) => dict.apiStudent.upload.fileRejected });
  };

  /**
   * The multipart checks both upload routes share, in the site's order: a file entry with a positive size
   * (`uploadInvalid`), more files than may ever be attached (`photoLimit`, before a single file is read), the
   * 15 MiB sum (`uploadTooLarge`).
   */
  const requireFiles = (files: unknown, target: "homework" | "lesson", maxCount: number): Omit<PickedPhoto, "bytes">[] => {
    const entries: unknown[] = Array.isArray(files) ? files : [];
    const picked: Omit<PickedPhoto, "bytes">[] = [];
    for (const entry of entries) {
      const file = (entry ?? {}) as { uri?: unknown; name?: unknown; mimeType?: unknown; size?: unknown };
      const size = typeof file.size === "number" && Number.isFinite(file.size) ? file.size : 0;
      if (size <= 0) break;
      picked.push({
        uri: typeof file.uri === "string" ? file.uri : "",
        name: typeof file.name === "string" ? file.name : "",
        mimeType: typeof file.mimeType === "string" ? file.mimeType : "",
        size,
      });
    }
    if (picked.length === 0 || picked.length !== entries.length) {
      return errors.fail({ status: 400, code: "uploadInvalid", message: (dict) => dict.apiStudent.upload.invalidPhotoData });
    }
    if (picked.length > maxCount) throw photoLimitError(target, maxCount);

    const total = picked.reduce((sum, file) => sum + file.size, 0);
    if (!Number.isSafeInteger(total) || total > MAX_UPLOAD_SIZE_BYTES) {
      return errors.fail({ status: 413, code: "uploadTooLarge", message: (dict) => dict.apiStudent.upload.photosTooLarge });
    }
    return picked;
  };

  /**
   * The files with their content, read before the resource checks so that no await separates those checks from the
   * write. Content that cannot be read (null) is not checked.
   */
  const withBytes = (files: readonly Omit<PickedPhoto, "bytes">[]): Promise<PickedPhoto[]> =>
    Promise.all(files.map(async (file) => ({ ...file, bytes: await ctx.files.readUploadBytes(file.uri) })));

  /**
   * The cheap check of one file, before anything is looked up (site `withRealFormat` + `assertAcceptableSolutionFile` +
   * the naming part of `normalizeSolutionUpload`): the format is taken from the CONTENT — «Скриншот.jpg» that is a PNG
   * is a PNG (M4); PNG / JPEG pass, server-convertible images become JPEG, anything else is refused. Throws the refusal.
   */
  const acceptPhoto = (file: PickedPhoto): ValidatedPhoto => {
    const real = file.bytes ? realFormatOf(file.name, file.mimeType, file.bytes) : { name: file.name, mimeType: file.mimeType };
    const kind = classifySolutionFile(real.name, real.mimeType);
    const storable = kind === "jpeg" || kind === "png";
    if (!storable && !isServerConvertible(real.name)) {
      return errors.fail({
        status: 400,
        code: "uploadUnsupportedType",
        message: (dict) => dict.apiStudent.upload.unsupportedSolutionFile,
        params: { name: real.name },
      });
    }
    // [MOBILE] The mock has no image decoder: a convertible file is "converted" by its name and type only.
    let name = safeSolutionFileName(real.name);
    let mimeType = real.mimeType;
    if (!storable) {
      name = toJpegFileName(real.name);
      mimeType = "image/jpeg";
    } else if (!allowedPhotoExtensions.includes(solutionFileExtension(real.name))) {
      // «photo.jfif» or a file without an extension: the content is fine, only the name changes.
      name = kind === "png" ? toJpegFileName(real.name).replace(/\.jpg$/, ".png") : toJpegFileName(real.name);
      mimeType = kind === "png" ? "image/png" : "image/jpeg";
    }
    let metadata: ReturnType<typeof validateUploadMetadata>;
    try {
      metadata = validateUploadMetadata(name, mimeType, file.size, ctx.locale());
    } catch (error) {
      throw uploadMetadataError(error);
    }
    // `assertStorableSolutionPhoto`: only PNG / JPEG reach the storage.
    if (!allowedPhotoExtensions.includes(metadata.extension)) {
      return errors.fail({ status: 400, code: "uploadUnsupportedType", message: (dict) => dict.apiStudent.upload.onlyPngOrJpg });
    }
    return { uri: file.uri, originalName: metadata.originalName, mimeType: metadata.mimeType, size: file.size, converted: !storable, sentName: real.name, bytes: file.bytes };
  };

  /**
   * The content check of one file, where the site stores it (`normalizeSolutionUpload`, `validateUploadedBytes`): bytes
   * of no known format, a frame over 60 Mpx, a size that is not the declared one. Throws the refusal.
   */
  const checkPhotoContent = (photo: ValidatedPhoto): void => {
    const { bytes, sentName } = photo;
    if (!bytes) return;
    if (!realFormatOf(sentName, photo.mimeType, bytes).recognized) {
      errors.fail({ status: 400, code: "uploadRejected", message: (dict) => dict.apiStudent.upload.convertFailed, params: { name: sentName } });
    }
    if (photo.converted) return;
    // A ready PNG / JPEG whose header declares a frame over 60 Mpx is refused before any decoding.
    const frame = readImageSize(bytes);
    if (frame && frame.width * frame.height > MAX_DECODED_PIXELS) {
      errors.fail({ status: 400, code: "uploadRejected", message: (dict) => dict.apiStudent.upload.photoTooManyPixels, params: { name: sentName } });
    }
    try {
      validateUploadedBytes(bytes, photo.originalName, photo.mimeType, photo.size, ctx.locale());
    } catch (error) {
      throw uploadMetadataError(error);
    }
  };

  /** Runs a check over each file; the refusals are collected, the files that passed go on. */
  const sift = <In, Out>(files: readonly In[], refused: ApiError[], check: (file: In) => Out): Out[] => {
    const passed: Out[] = [];
    for (const file of files) {
      try {
        passed.push(check(file));
      } catch (error) {
        if (!isApiError(error)) throw error;
        refused.push(error);
      }
    }
    return passed;
  };

  /** Every file of a batch was refused: the first refusal; several speak together, and then no file is «the» file. */
  const allRefused = (refused: readonly ApiError[]): ApiError => {
    const [first] = refused;
    if (!first) return errors.internal();
    if (refused.length === 1) return first;
    return errors.make({ status: first.status, code: first.code, message: refused.map((error) => error.message).join(" ") });
  };

  /** Upload progress of an in-process "request": cumulative bytes after each stored file. A listener error never fails the upload. */
  const reportProgress = (opts: UploadCallOptions | undefined, photos: readonly ValidatedPhoto[]): void => {
    if (!opts?.onProgress) return;
    const total = photos.reduce((sum, photo) => sum + photo.size, 0);
    let sent = 0;
    try {
      for (const photo of photos) {
        sent += photo.size;
        opts.onProgress(total > 0 ? Math.min(100, Math.round((sent / total) * 100)) : 100);
      }
    } catch {
      // Progress is advisory.
    }
  };

  const actorOf = (user: MockUser | undefined): Pick<MockUser, "id" | "name" | "role"> | null => (user ? { id: user.id, name: user.name, role: user.role } : null);

  // ───────────────────────────── homework: projections ─────────────────────────────

  /** Photos attached right now, in upload order. */
  const attachedPhotos = (assignmentId: string): AttachedPhoto[] =>
    q.homeworkPhotos(assignmentId).flatMap((photo) => {
      const file = ctx.files.get(photo.fileId);
      return file ? [{ id: photo.id, fileId: file.id, originalName: file.originalName, mimeType: file.mimeType, createdAt: photo.createdAt }] : [];
    });

  /**
   * The reference answers the model had in the same request — of every number of the homework (site
   * `loadHomeworkReferences`): the student's texts are compared with them and they never leave this file. The answer of
   * a number that is credited is no secret any more.
   */
  const homeworkReferences = (assignmentId: string): ReferenceAnswer[] => {
    const studentId = q.homework(assignmentId)?.studentId;
    return q
      .homeworkNumbers(assignmentId)
      .map((number) => {
        const status = studentId ? q.status(studentId, number.id)?.status : null;
        return { number: number.number, answerLatex: number.answerLatex, solved: status === "GREEN" || status === "YELLOW" };
      })
      .sort((left, right) => compareHomeworkNumbers(left.number, right.number));
  };

  /**
   * The student's view of a check (M12). The results are read together, not one by one: an inscription for the AI in one
   * number hides the texts of the whole check. The error is its class only.
   */
  const checkDto = (check: HomeworkCheck): StudentCheckDto => {
    // Sorted first, by the order the helper answers in: a result finds its number by its place.
    const rows = q
      .checkResults(check.id)
      .flatMap((row) => {
        const number = q.number(row.homeworkNumberId);
        return number ? [{ row, number }] : [];
      })
      .sort((left, right) => compareHomeworkNumbers(left.number.number, right.number.number));
    const facing = toStudentFacingResults(
      rows.map(({ row, number }) => ({
        number: number.number,
        verdict: row.verdict,
        recognizedAnswer: row.recognizedAnswer,
        comment: row.comment,
        injectionSuspected: row.injectionSuspected,
      })),
      ctx.locale(),
      rows.length > 0 ? homeworkReferences(check.assignmentId) : [],
    );
    const results: StudentCheckResultDto[] = facing.flatMap((result, index) => {
      const entry = rows[index];
      return entry
        ? [{ number: result.number, homeworkNumberId: entry.number.id, verdict: result.verdict, recognizedAnswer: result.recognizedAnswer, comment: result.comment }]
        : [];
    });
    return {
      id: check.id,
      status: check.status,
      errorCode: check.status === "FAILED" ? classifySolutionCheckError(check.error) : null,
      createdAt: check.createdAt,
      checkedAt: check.checkedAt,
      results,
    };
  };

  const homeworkNumberViews = (assignment: HomeworkAssignment): HomeworkNumberView[] =>
    q.homeworkNumbers(assignment.id).map((number) => {
      const row = q.status(assignment.studentId, number.id);
      return { number, status: row?.status ?? null, note: row?.note ?? "" };
    });

  /** The mark at a number as the pupil gets it; `markedBefore` is there only when it is true (102 · 2.9). */
  const markOf = (assignment: HomeworkAssignment, { number, status }: HomeworkNumberView): HomeworkNumberMark => ({
    status,
    ...(q.isMarkedBefore(assignment.id, number.id) ? { markedBefore: true } : {}),
  });

  const solvedCountOf = (numbers: readonly HomeworkNumberView[]): number => numbers.filter((entry) => entry.status === "GREEN" || entry.status === "YELLOW").length;

  const attentionInput = (view: Pick<HomeworkView, "assignment" | "numbers" | "latestCheck">): AttentionHomework => ({
    handedIn: q.isHandedIn(view.assignment.id),
    createdAt: view.assignment.createdAt,
    deadlineAt: view.assignment.deadlineAt,
    numbers: view.numbers.map((entry) => ({ status: entry.status })),
    latestCheck: view.latestCheck ? { status: view.latestCheck.status, results: q.checkResults(view.latestCheck.id).map((result) => ({ verdict: result.verdict })) } : null,
  });

  const homeworkTopicTitles = (assignment: HomeworkAssignment) => {
    const { mainTopicTitle, topicTitle } = q.homeworkTopics(assignment);
    return { mainTopicTitle, topicTitle };
  };

  /** Batches already sent for a check, newest first (the student's «Уже отправлены на проверку»). */
  const photoGallery = (assignmentId: string) => {
    const rows = q.homeworkChecks(assignmentId).flatMap((check) =>
      q.checkPhotos(check.id).flatMap((photo) => {
        const file = store.files.get(photo.fileId);
        return file ? [{ fileId: file.id, originalName: file.originalName, checkId: check.id, checkCreatedAt: check.createdAt, checkStatus: check.status }] : [];
      }),
    );
    const gallery = buildHomeworkPhotoGallery([], rows);
    return {
      checked: gallery.checked.map((batch) => ({
        checkId: batch.checkId,
        sentAt: batch.sentAt,
        status: batch.status as SolutionCheckStatus,
        photos: batch.photos.map((photo) => ({ fileId: photo.fileId, originalName: photo.originalName })),
      })),
      total: gallery.total,
    };
  };

  /** The newest PENDING join request of the student whose lesson is open for work right now (site `getStudentPendingJoinRequest` + page rule). */
  const pendingJoinRequest = (studentId: string, now: number): { lessonId: string; title: string; startsAt: string } | null => {
    const pending = store.joinRequests
      .by("studentId", studentId)
      .filter((request) => request.status === "PENDING")
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id))
      .flatMap((request) => {
        const lesson = q.lesson(request.lessonId);
        return lesson && lesson.finishedAt === null ? [lesson] : [];
      })[0];
    if (!pending || pending.startsAt === null || deriveLessonStatus(pending, now) !== "ACTIVE") return null;
    return { lessonId: pending.id, title: ctx.titles.lesson(pending), startsAt: pending.startsAt };
  };

  const homeworkView = (assignment: HomeworkAssignment, now: number): HomeworkView => {
    const numbers = homeworkNumberViews(assignment);
    const photos = q.homeworkPhotos(assignment.id);
    const refusedAt = photos.length > 0 ? ctx.ai.lastRefusedAt(assignment.studentId) : null;
    const latestCheck = q.latestHomeworkCheck(assignment.id);
    const solvedCount = solvedCountOf(numbers);
    return {
      assignment,
      numbers,
      latestCheck,
      summary: {
        id: assignment.id,
        title: assignment.title,
        orderInTopic: q.homeworkOrderInTopic(assignment),
        topicId: assignment.topicId,
        ...homeworkTopicTitles(assignment),
        deadlineAt: assignment.deadlineAt,
        createdAt: assignment.createdAt,
        totalNumbers: numbers.length,
        solvedCount,
        mistakesCount: numbers.filter((entry) => entry.status === "YELLOW").length,
        solvedPercent: numbers.length > 0 ? Math.round((solvedCount / numbers.length) * 100) : 0,
        photosCount: photos.length,
        handedIn: q.isHandedIn(assignment.id),
        photosReviewed: q.arePhotosReviewed(assignment.id),
        sentWithoutAi: refusedAt !== null && photos.every((photo) => Date.parse(photo.createdAt) <= refusedAt.getTime()),
        attentionRank: homeworkAttentionRank(attentionInput({ assignment, numbers, latestCheck }), now) as HomeworkSummaryDto["attentionRank"],
        latestCheckStatus: latestCheck?.status ?? null,
      },
    };
  };

  // ───────────────────────────── homework: check lifecycle ─────────────────────────────

  /** Keeps the newest `completedChecksKept` finished checks of a student; older ones go with their photos. */
  const pruneCompletedChecks = (studentId: string): void => {
    const checks = q
      .homeworksOfStudent(studentId)
      .flatMap((assignment) => store.homeworkChecks.by("assignmentId", assignment.id))
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.id.localeCompare(left.id));
    for (const checkId of selectCompletedCheckIdsToPrune(checks, ctx.settings().completedChecksKept)) {
      const photos = store.homeworkCheckPhotos.by("checkId", checkId);
      for (const photo of photos) store.homeworkCheckPhotos.delete(photo.id);
      ctx.cascade.deleteHomeworkCheck(checkId);
      for (const photo of photos) ctx.files.removeIfUnreferenced(photo.fileId);
    }
  };

  /**
   * FAILED: nothing is detached and no status changes. `preModel` = the failure happened before the model
   * was called — both daily slots (the school's and the student's) go back and (like on the site) the journal gets no
   * row.
   */
  const failHomeworkCheck = (check: HomeworkCheck, rawError: string, preModel: boolean): void => {
    const assignment = q.homework(check.assignmentId);
    store.homeworkChecks.update(check.id, { status: "FAILED", activeSlot: null, error: clippedText(rawError, 500), checkedAt: ctx.nowIso() });
    store.rowScripts.delete(check.id);
    if (preModel) {
      limits.releaseBudget(HOMEWORK_BUDGET);
      if (assignment) limits.releaseStudentAiSlot("homework", assignment.studentId);
    } else if (assignment && rawError !== NO_AI_CONSENT_ERROR) {
      ctx.audit.write({
        category: "AI",
        action: "solution.check",
        outcome: "failed",
        actor: actorOf(q.user(assignment.studentId)),
        targetType: "HomeworkAssignment",
        targetId: assignment.id,
        targetLabel: q.topic(assignment.topicId)?.title ?? null,
        text: { key: "solution.check.failed" },
        model: check.modelUsed ?? MOCK_MODEL_NAME,
        durationMs: Math.max(0, ctx.now() - Date.parse(check.createdAt)),
        error: rawError,
        meta: { checkId: check.id, aiCalls: 1, modelCallStarted: true },
      });
    }
    if (assignment) pruneCompletedChecks(assignment.studentId);
  };

  const hasConsentFor = (check: HomeworkCheck): boolean => {
    const studentId = q.homework(check.assignmentId)?.studentId;
    return studentId !== undefined && ctx.ai.hasConsent(studentId);
  };

  /** PENDING → CHECKING — the worker picks the task up; a check that cannot run fails here, before the model. */
  const beginHomeworkCheck = (checkId: string): void => {
    const check = store.homeworkChecks.get(checkId);
    if (!check || check.status !== "PENDING" || check.activeSlot !== 1) return;
    if (!ctx.settings().aiEnabled) return failHomeworkCheck(check, RAW_ERRORS.disabled, true);
    if (q.checkPhotos(check.id).length === 0 || q.homeworkNumbers(check.assignmentId).length === 0) {
      return failHomeworkCheck(check, RAW_ERRORS.nothingToCheck, true);
    }
    // The consent may have gone while the check waited in the queue: the photos stay with the homework, the teacher will look at them.
    if (!hasConsentFor(check)) return failHomeworkCheck(check, NO_AI_CONSENT_ERROR, true);
    store.homeworkChecks.update(check.id, { status: "CHECKING", modelUsed: MOCK_MODEL_NAME });
  };

  /** Results of a seeded row script, matched to the assignment's numbers by the normalised label. */
  const scriptedHomeworkResults = (script: MockRowScript, numbers: readonly HomeworkNumberView[]): { homeworkNumberId: string; result: ScriptedResult }[] => {
    if (script.outcome.kind !== "results") return [];
    const byLabel = new Map(numbers.map((entry) => [normalizeHomeworkNumber(entry.number.number), entry.number.id] as const));
    return script.outcome.results.flatMap((result) => {
      const homeworkNumberId = byLabel.get(normalizeHomeworkNumber(result.number));
      return homeworkNumberId ? [{ homeworkNumberId, result }] : [];
    });
  };

  /** CHECKING → DONE / FAILED: rule V decides the verdicts, then the site's pipeline runs (03 §4.2 – §4.4). */
  const finishHomeworkCheck = (checkId: string, locale: Locale): void => {
    beginHomeworkCheck(checkId);
    const check = store.homeworkChecks.get(checkId);
    if (!check || check.status !== "CHECKING" || check.activeSlot !== 1) return;
    const assignment = q.homework(check.assignmentId);
    if (!assignment) return;
    // Between two attempts the consent is read again. It is no failure of the site (no journal row), but the shares are spent.
    if (!hasConsentFor(check)) return failHomeworkCheck(check, NO_AI_CONSENT_ERROR, false);

    const numbers = homeworkNumberViews(assignment);
    const snapshot = q.checkPhotos(check.id);

    // Precedence: the armed one-shot control, the script of a seeded in-flight row, rule V-H.
    const control: NextCheckOutcome | null = ctx.switches.takeNextCheckOutcome();
    const script = store.rowScripts.get(check.id);
    let scripted: { homeworkNumberId: string; result: ScriptedResult }[];
    if (control?.kind === "failed") {
      return failHomeworkCheck(check, failedCheckError(control.errorClass, "homework"), failureRefundsBudget(control.errorClass));
    } else if (control?.kind === "doneEmpty") {
      scripted = [];
    } else if (!control && script?.outcome.kind === "failed") {
      return failHomeworkCheck(check, failedCheckError(script.outcome.errorClass, "homework"), failureRefundsBudget(script.outcome.errorClass));
    } else if (!control && script) {
      scripted = scriptedHomeworkResults(script, numbers);
    } else {
      const ruleInput = numbers.map((entry) => ({ homeworkNumberId: entry.number.id, number: entry.number.number, status: entry.status }));
      scripted = scriptHomeworkCheck(ruleInput, snapshot.length, locale, control?.verdicts).map(({ entry, result }) => ({ homeworkNumberId: entry.homeworkNumberId, result }));
    }
    // One result per number, in the same order.
    const settled = settleScriptedResults(
      scripted.map((entry) => entry.result),
      ctx.settings().aiMinConfidence,
    );
    const results = settled.flatMap((result, index) => {
      const homeworkNumberId = scripted[index]?.homeworkNumberId;
      return homeworkNumberId ? [{ homeworkNumberId, result }] : [];
    });

    const checkedAt = ctx.nowIso();
    store.homeworkChecks.update(check.id, { status: "DONE", activeSlot: null, checkedAt });
    store.rowScripts.delete(check.id);

    let applied = 0;
    for (const { homeworkNumberId, result } of results) {
      store.homeworkCheckResults.insert({
        id: store.nextId("res"),
        checkId: check.id,
        homeworkNumberId,
        verdict: result.verdict,
        recognizedAnswer: result.recognizedAnswer,
        comment: result.comment,
        confidence: result.confidence,
        copySuspected: result.copySuspected,
        copyReason: result.copyReason,
        errorKind: result.errorKind,
        errorNote: result.errorNote,
        injectionSuspected: result.injectionSuspected,
        injectionNote: result.injectionNote,
      });
      // A homework check never lowers a colour and yields to a mark made after the check was started.
      const written = ctx.progress.write({
        source: "homework_check",
        verdict: result.verdict,
        checkStartedAt: new Date(check.createdAt),
        studentId: assignment.studentId,
        homeworkNumberId,
        references: { assignmentId: assignment.id, checkId: check.id },
      });
      if (written.decision.write) applied += 1;
    }

    // The batch is checked: its photos leave the homework and live on in the check history only. Photos
    // attached after the start are not part of the snapshot and stay as the beginning of the next batch.
    const consumed = new Set(snapshot.map((photo) => photo.fileId));
    for (const photo of store.homeworkPhotos.by("assignmentId", assignment.id)) {
      if (consumed.has(photo.fileId)) store.homeworkPhotos.delete(photo.id);
    }

    pruneCompletedChecks(assignment.studentId);

    const correct = results.filter((entry) => entry.result.verdict === "CORRECT").length;
    const incorrect = results.filter((entry) => entry.result.verdict === "INCORRECT").length;
    const uncertain = results.filter((entry) => entry.result.verdict === "UNCERTAIN").length;

    ctx.notify.create({
      userId: assignment.studentId,
      type: "homework-checked",
      params: { correct, incorrect, uncertain, applied },
      href: `/student/homeworks/${assignment.id}`,
    });
    // The teacher's row takes the summary of the check; a failed check is no news for him (98 §6).
    ctx.notify.homeworkSubmitted(assignment.id, "checked");
    if (applied > 0) ctx.emit({ kind: "student-progress-changed", studentId: assignment.studentId, topicId: assignment.topicId });

    // The actor of an automatic check is the student who sent the photos.
    ctx.audit.write({
      category: "AI",
      action: "solution.check",
      actor: actorOf(q.user(assignment.studentId)),
      targetType: "HomeworkAssignment",
      targetId: assignment.id,
      targetLabel: q.topic(assignment.topicId)?.title ?? null,
      text: { key: "solution.check", params: { correct, incorrect, uncertain } },
      model: check.modelUsed ?? MOCK_MODEL_NAME,
      durationMs: Math.max(0, ctx.now() - Date.parse(check.createdAt)),
      meta: { checkId: check.id, aiCalls: 1, numbers: numbers.length, photos: snapshot.length },
    });
  };

  /**
   * Sweep of the lost checks of one homework: an active check nobody is working on for 2 minutes (no job left — e.g.
   * its handler was lost) turns FAILED `interrupted`, so a poll sees a terminal status and a new start is not refused
   * forever. Only a lost PENDING gives its daily slots back.
   */
  const dropLostHomeworkChecks = (assignment: HomeworkAssignment): void => {
    let lostPending = 0;
    let swept = 0;
    for (const check of store.homeworkChecks.by("assignmentId", assignment.id)) {
      if (check.activeSlot !== 1 || ctx.jobs.pending(check.id).length > 0) continue;
      if (ctx.now() - Date.parse(check.createdAt) <= LOST_CHECK_AFTER_MS) continue;
      if (check.status === "PENDING") lostPending += 1;
      swept += 1;
      store.homeworkChecks.update(check.id, { status: "FAILED", activeSlot: null, error: failedCheckError("interrupted", "homework"), checkedAt: ctx.nowIso() });
      store.rowScripts.delete(check.id);
    }
    for (let slot = 0; slot < lostPending; slot += 1) {
      limits.releaseBudget(HOMEWORK_BUDGET);
      limits.releaseStudentAiSlot("homework", assignment.studentId);
    }
    if (swept > 0) pruneCompletedChecks(assignment.studentId);
  };

  ctx.jobs.handle(JOBS.begin, (job) => beginHomeworkCheck(job.refId));
  ctx.jobs.handle(JOBS.finish, (job) => finishHomeworkCheck(job.refId, localeOfJob(job)));

  // ───────────────────────────── live lesson: projections ─────────────────────────────

  const lessonItemViews = (participantId: string): LessonItemView[] =>
    q.items(participantId).map((item) => ({ item, latest: q.latestSubmission(item.id), state: liveItemState(q, item) }));

  /** `closed` / `canSubmit` / `passed` of every item (A.6 rule 7), `order` asc. */
  const lessonItemStates = (views: readonly LessonItemView[], status: DerivedLessonStatus): LessonItemStateDto[] => {
    const extraUnlocked = isExtraPartUnlocked(views.map((view) => view.state));
    return views.map((view) => {
      const locked = view.item.isExtra && !extraUnlocked;
      const checking = view.latest !== undefined && isActiveStatus(view.latest.status);
      return {
        id: view.item.id,
        result: view.item.result,
        submission: view.latest ? ctx.submissions.toStudentDto(view.latest) : null,
        closed: isLessonItemClosed(view.state),
        canSubmit: status === "ACTIVE" && !locked && !checking && canSubmitLessonItem(view.state),
        // Also a hand-in accepted without an AI check: the student did all that depended on him (95-sync-student §2.3).
        passed: isLessonItemPassed(view.state),
      };
    });
  };

  /** Starts the timers of seeded in-flight submissions when they are first returned to a client. */
  const touchSubmissions = (views: readonly LessonItemView[]): void => {
    for (const view of views) {
      if (view.latest && view.latest.activeSlot === 1) ctx.jobs.touch(view.latest.id);
    }
  };

  const activeLessonDto = (user: MockUser, lesson: Lesson, participant: LessonParticipant, startsAt: string): ActiveLessonDto => {
    const views = lessonItemViews(participant.id);
    touchSubmissions(views);
    const states = lessonItemStates(views, "ACTIVE");
    const items: LessonItemDto[] = [];
    views.forEach((view, index) => {
      const number = q.number(view.item.homeworkNumberId);
      const state = states[index];
      if (!number || !state) return;
      items.push({
        id: view.item.id,
        order: view.item.order,
        isExtra: view.item.isExtra,
        number: number.number,
        homeworkNumberId: number.id,
        topicId: number.topicId,
        topicTitle: q.topic(number.topicId)?.title ?? "",
        // The statement is sent for every item, a locked extra part included (A.8 item 6).
        conditionLatex: number.conditionLatex,
        result: state.result,
        submission: state.submission,
        closed: state.closed,
        canSubmit: state.canSubmit,
        passed: state.passed,
      });
    });
    return {
      ...ctx.titles.naming(lesson),
      lessonId: lesson.id,
      startsAt,
      durationMinutes: lesson.durationMinutes,
      // The schedule, never `finishedAt`: an early finish is observed through the `/state` poll (A.8 item 2).
      endsAt: new Date(Date.parse(startsAt) + Math.max(0, lesson.durationMinutes) * MINUTE_MS).toISOString(),
      // Submissions are accepted until the end + 20 min (or the early finish).
      closesAt: (lessonClosesAt(lesson) ?? new Date(Date.parse(startsAt) + Math.max(0, lesson.durationMinutes) * MINUTE_MS)).toISOString(),
      joinedAt: participant.joinedAt,
      items,
      teacherNames: leaderNames(lesson),
      call: ctx.lessonCalls.view(user, lesson),
    };
  };

  /** `lessonLeaderNames`: the primary leader if he is a TEACHER, then the co-leaders by join order. */
  const leaderNames = (lesson: Lesson): string[] => q.lessonLeaders(lesson).map((leader) => leader.name);

  /** `lessonTopicTitles`: the lesson's own topic, then the topics of the participant's set (no numbers before the start). */
  const upcomingTopicTitles = (lesson: Lesson, participant: LessonParticipant): string[] => {
    const topicRef = (topicId: string | null | undefined) => {
      const topic = q.topic(topicId);
      return topic ? { id: topic.id, title: topic.title } : null;
    };
    return lessonTopicTitles(
      topicRef(lesson.topicId),
      q.items(participant.id).flatMap((item) => {
        const topic = topicRef(q.number(item.homeworkNumberId)?.topicId);
        return topic ? [topic] : [];
      }),
    );
  };

  /** `getStudentOpenBoardLessonId`: the student's LESSON whose whiteboard is open now, start nearest to now. */
  const openBoardLessonId = (studentId: string, now: number): string | null => {
    let best: { id: string; distance: number } | null = null;
    for (const participant of store.participants.by("studentId", studentId)) {
      const lesson = q.lesson(participant.lessonId);
      if (!lesson || lesson.kind !== "LESSON" || lesson.startsAt === null || whiteboardPhase(lesson, now) !== "open") continue;
      const distance = Math.abs(Date.parse(lesson.startsAt) - now);
      if (best === null || distance < best.distance) best = { id: lesson.id, distance };
    }
    return best?.id ?? null;
  };

  // ───────────────────────────── the ten methods ─────────────────────────────

  return {
    async listHomeworks(opts) {
      ctx.throwIfAborted(opts?.signal);
      const user = auth.requireStudent();
      const now = ctx.now();
      const views = q.homeworksOfStudent(user.id).map((assignment) => homeworkView(assignment, now));
      const sorted = sortHomeworksByAttention(views.map((view) => ({ ...attentionInput(view), view })), now);
      return {
        serverNow: ctx.nowIso(),
        // False only when the homework table is missing on a server — never in the mock.
        available: true,
        limits: { maxPhotosPerAssignment: photoLimitOf(user.id) },
        aiMode: ctx.ai.mode(user.id, "homework"),
        assignments: sorted.map(({ view }) => ({
          ...view.summary,
          numbers: view.numbers.map((entry) => ({ homeworkNumberId: entry.number.id, number: entry.number.number, ...markOf(view.assignment, entry) })),
        })),
      };
    },

    async getHomework(assignmentId, opts) {
      ctx.throwIfAborted(opts?.signal);
      const user = auth.requireStudent();
      const assignment = ctx.guard.ownHomework(user, assignmentId);
      const view = homeworkView(assignment, ctx.now());
      // SPEC-GAP: 90-addendum-6 §5 starts the timer of a seeded in-flight check at "the first read of the
      // row". The list carries only `latestCheckStatus`, so the read that counts is the one returning the
      // check itself (this method and the poll) — the running state is then visible on the detail screen.
      if (view.latestCheck?.activeSlot === 1) ctx.jobs.touch(view.latestCheck.id);
      const numbers: StudentHomeworkNumberDto[] = view.numbers.map((entry) => {
        const topic = q.topic(entry.number.topicId);
        return {
          homeworkNumberId: entry.number.id,
          number: entry.number.number,
          topicId: entry.number.topicId,
          topicTitle: topic?.title ?? "",
          conditionLatex: entry.number.conditionLatex,
          ...markOf(assignment, entry),
          note: entry.note,
          topicTasksFile: ctx.files.storedRef(topic?.homeworkFileId ?? null),
          topicTheoryFile: ctx.files.storedRef(topic?.theoryFileId ?? null),
        };
      });
      return {
        serverNow: ctx.nowIso(),
        limits: { maxPhotosPerAssignment: photoLimitOf(user.id), noteMaxLength: LIMITS.noteMaxLength },
        // False only when the `note` column is missing on a server.
        notesEnabled: true,
        // The switch of the panel and the answers: what the start endpoint tests; the mocked model is always "configured".
        aiMode: ctx.ai.mode(user.id, "homework"),
        aiOff: ctx.ai.off(user.id),
        assignment: {
          ...view.summary,
          photos: attachedPhotos(assignment.id),
          latestCheck: view.latestCheck ? checkDto(view.latestCheck) : null,
          numbers,
          photoGallery: photoGallery(assignment.id),
        },
      };
    },

    async uploadHomeworkPhotos(assignmentId, files, opts) {
      ctx.throwIfAborted(opts?.signal);
      const user = auth.requireStudent();
      limits.enforce("api:homework-submissions");
      const max = photoLimitOf(user.id);
      const picked = await withBytes(requireFiles(files, "homework", max));
      ctx.throwIfAborted(opts?.signal);

      // A bad file does not cancel the others: it is named in `rejected` (95-sync-student §2.2 item 1).
      const refused: ApiError[] = [];
      const accepted = sift(picked, refused, acceptPhoto);
      if (accepted.length === 0) throw allRefused(refused);
      const assignment = ctx.guard.ownHomework(user, assignmentId);

      // The answer of an earlier upload may have been lost: a photo that is attached already is skipped in silence.
      const keyOf = (photo: ValidatedPhoto): string | null => (photo.bytes ? `${assignment.id}:${photoFingerprint(photo.bytes)}` : null);
      const isAttached = (key: string | null): boolean => {
        const recent = key ? recentUploads.get(key) : null;
        const row = recent ? store.homeworkPhotos.get(recent.photoId) : undefined;
        return recent !== null && row !== undefined && row.assignmentId === assignment.id && row.fileId === recent.fileId && row.createdAt === recent.createdAt;
      };
      const fresh = accepted.map((photo) => ({ photo, key: keyOf(photo) })).filter(({ key }) => !isAttached(key));
      const answer = (created: readonly string[]) => {
        const attached = attachedPhotos(assignment.id);
        const ids = new Set(created);
        return { photos: attached.filter((photo) => ids.has(photo.id)), photosCount: attached.length, rejected: refused.map((error) => error.message) };
      };
      if (fresh.length === 0) return answer([]);

      // The limit counts the photos attached right now, not all photos ever uploaded.
      if (q.homeworkPhotos(assignment.id).length + fresh.length > max) throw photoLimitError("homework", max);
      const storable = sift(fresh, refused, (entry) => {
        checkPhotoContent(entry.photo);
        return entry;
      });
      if (storable.length === 0) throw allRefused(refused);

      const created = store.transaction(() => {
        const createdAt = ctx.nowIso();
        return storable.map(({ photo, key }) => {
          const file = ctx.files.createFromUpload({ uri: photo.uri, name: photo.originalName, mimeType: photo.mimeType, size: photo.size }, user.id);
          const row = store.homeworkPhotos.insert({ id: store.nextId("hwp"), assignmentId: assignment.id, fileId: file.id, createdAt });
          if (key) recentUploads.set(key, { photoId: row.id, fileId: file.id, createdAt });
          return row.id;
        });
      });
      reportProgress(opts, storable.map(({ photo }) => photo));

      // The issuer of the homework learns from his bell that a solution has come (98 R22).
      if (created.length > 0) ctx.notify.homeworkSubmitted(assignment.id, "sent");
      // No status changes; the teacher's review screen refreshes on this event.
      ctx.emit({ kind: "student-progress-changed", studentId: user.id, topicId: assignment.topicId });
      return answer(created);
    },

    async deleteHomeworkPhoto(assignmentId, photoId) {
      const user = auth.requireStudent();
      limits.enforce("api:homework-submissions");
      // Only a photo attached right now to THIS homework of THIS student; anything else is the same 404.
      const photo = store.homeworkPhotos.get(photoId);
      const assignment = q.homework(photo?.assignmentId);
      if (!photo || !assignment || assignment.id !== assignmentId || assignment.studentId !== user.id) throw errors.notFound("photoNotFound");

      store.transaction(() => {
        store.homeworkPhotos.delete(photo.id);
        // A file already snapshotted by a running or finished check stays alive in the check history.
        ctx.files.removeIfUnreferenced(photo.fileId);
      });
      ctx.notify.homeworkSubmitted(assignment.id, "removed");
      ctx.emit({ kind: "student-progress-changed", studentId: user.id, topicId: assignment.topicId });
      return { photosCount: q.homeworkPhotos(assignment.id).length };
    },

    async startHomeworkCheck(assignmentId) {
      const user = auth.requireStudent();
      assertQueueHasRoom("homework");
      // Consumed before any validation: it exists to stop hammering before any work is done.
      limits.enforce("api:homework-checks");
      if (!ctx.settings().aiEnabled) {
        return errors.fail({ status: 503, code: "checkDisabled", message: (dict) => dict.apiStudent.homeworkChecks.disabled });
      }
      // He has not allowed the AI yet (the page asks him before this request), or somebody has just switched it off: the photos are with the
      // homework already, the teacher will look at them. Before a slot of any limit is taken.
      if (!ctx.ai.hasConsent(user.id)) {
        return errors.fail({ status: 409, code: "noConsent", message: (dict) => dict.apiStudent.homeworkChecks.noConsent });
      }

      const owned = q.homework(assignmentId);
      // A teacher is editing this homework with AI right now (91-sync-student §2.7): verdicts are matched to the
      // numbers, so a check must not start in the middle of the edit. Before the stale-check cleanup, as on the site.
      if (owned && owned.studentId === user.id && !canRequestHomeworkEdit(owned.aiEdit, ctx.now())) {
        return errors.fail({ status: 409, code: "editInProgress", message: (dict) => dict.apiStudent.homeworkChecks.editInProgress });
      }
      if (owned && owned.studentId === user.id) dropLostHomeworkChecks(owned);
      const assignment = ctx.guard.ownHomework(user, assignmentId);

      const photos = q.homeworkPhotos(assignment.id);
      if (photos.length === 0) {
        return errors.fail({ status: 400, code: "attachPhotosFirst", message: (dict) => dict.apiStudent.homeworkChecks.attachPhotosFirst });
      }
      if (q.homeworkNumbers(assignment.id).length === 0) {
        return errors.fail({ status: 400, code: "noNumbers", message: (dict) => dict.apiStudent.homeworkChecks.noNumbers });
      }
      if (q.activeHomeworkCheck(assignment.id)) {
        return errors.fail({ status: 409, code: "alreadyRunning", message: (dict) => dict.apiStudent.homeworkChecks.alreadyRunning });
      }
      // SPEC-GAP: `409 photosChanged` (a photo deleted while the snapshot is written) and `409 concurrentChange`
      // need two requests racing on the server; the in-process mock is single-threaded. 90-addendum-5 A.5 marks
      // them "debug switch", but 90-addendum-6 §2 (CORRECTION to A.6.5 – A.6.6) limits the switches to the fields
      // of `MockControls` (§9.1), which has none for them — so the mock never produces these two codes.

      // The row and the snapshot of the attached photos (upload order) in one transaction.
      const check = store.transaction(() => {
        const row = store.homeworkChecks.insert({
          id: store.nextId("chk"),
          assignmentId: assignment.id,
          status: "PENDING",
          activeSlot: 1,
          modelUsed: null,
          error: null,
          createdAt: ctx.nowIso(),
          checkedAt: null,
        });
        // At most what one check takes, the oldest first: more may be attached from the days without the AI, they wait for the next one.
        photos.slice(0, ctx.settings().maxPhotosPerAssignment).forEach((photo, order) => {
          store.homeworkCheckPhotos.insert({ id: store.nextId("chp"), checkId: row.id, fileId: photo.fileId, order });
        });
        return row;
      });

      // The daily slots are taken last, when it is known that there is something to check: the student's own share
      // first, then the school's budget. On a refusal the row is removed again, otherwise the student would be left
      // with an eternal PENDING; the photos stay attached.
      const undo = (): void =>
        store.transaction(() => {
          for (const photo of store.homeworkCheckPhotos.by("checkId", check.id)) store.homeworkCheckPhotos.delete(photo.id);
          ctx.cascade.deleteHomeworkCheck(check.id);
        });
      if (limits.takeStudentAiSlot("homework", user.id) === "limit") {
        undo();
        // No `retryAfterSeconds`: the button is not locked for the rest of the day (96 §3).
        return errors.fail({ status: 429, code: "dailyLimit", message: (dict) => dict.apiStudent.homeworkChecks.dailyLimit });
      }
      const budget = limits.consumeBudget(HOMEWORK_BUDGET);
      if (!budget.allowed) {
        limits.releaseStudentAiSlot("homework", user.id);
        ctx.audit.aiRefused("homeworkChecks", "budgetExhausted", user, { limit: aiBudgetLimit(HOMEWORK_BUDGET, ctx.settings()) });
        undo();
        throw errors.rateLimited(retryAfterSeconds(budget));
      }

      // The queue task carries the request language: the model writes its comments in it.
      const payload = { locale: ctx.locale() };
      ctx.jobs.schedule(JOBS.begin, check.id, ctx.timings.checkBeginMs, payload);
      ctx.jobs.schedule(JOBS.finish, check.id, ctx.timings.checkFinishMs, payload);

      return { check: checkDto(check) };
    },

    async getLatestHomeworkCheck(assignmentId, opts) {
      ctx.throwIfAborted(opts?.signal);
      const user = auth.requireStudent();
      limits.enforce("api:homework-check-status");
      const assignment = ctx.guard.ownHomework(user, assignmentId);
      // A dead check is returned as FAILED instead of spinning forever.
      dropLostHomeworkChecks(assignment);

      const check = q.latestHomeworkCheck(assignment.id);
      if (check?.activeSlot === 1) ctx.jobs.touch(check.id);
      const numbers = homeworkNumberViews(assignment);
      return {
        check: check ? checkDto(check) : null,
        photos: attachedPhotos(assignment.id),
        numbers: numbers.map((entry) => ({ homeworkNumberId: entry.number.id, status: entry.status })),
        solvedCount: solvedCountOf(numbers),
      };
    },

    async getLiveLesson(opts) {
      ctx.throwIfAborted(opts?.signal);
      const user = auth.requireStudent();
      // Results of a lesson that has just ended are closed lazily, on this read.
      ctx.lessons.finalizeDue({ studentId: user.id });

      const now = ctx.now();
      const candidates = store.participants
        .by("studentId", user.id)
        .flatMap((participant) => {
          const lesson = q.lesson(participant.lessonId);
          if (!lesson || lesson.kind !== "LESSON" || !lesson.startsAt) return [];
          const startsAt = Date.parse(lesson.startsAt);
          return Number.isFinite(startsAt) && startsAt >= now - LIVE_LESSON_LOOKBACK_MS ? [{ lesson, participant, startsAt, startsAtIso: lesson.startsAt }] : [];
        })
        .sort((left, right) => left.startsAt - right.startsAt || left.lesson.id.localeCompare(right.lesson.id))
        .slice(0, LIVE_LESSON_CANDIDATES);

      // Two lessons may be open back to back (one in its after-window, the next one already started):
      // `pickOpenLesson` prefers the one running by the schedule (91-sync-student §2.2). [MOBILE] The one he has chosen himself goes before it while it
      // is open for work (102 · 4.14); one that has closed, or is not his, is no error: the address may be an old link.
      const asked = candidates.find((entry) => entry.lesson.id === opts?.lessonId && deriveLessonStatus(entry.lesson, now) === "ACTIVE");
      const openLesson =
        asked?.lesson ??
        pickOpenLesson(
          candidates.map((entry) => entry.lesson),
          now,
        );
      const active = openLesson ? candidates.find((entry) => entry.lesson === openLesson) : undefined;
      // Not yet inside its 5-minute entry window; computed even when a lesson is running.
      const upcoming = candidates.find((entry) => deriveLessonStatus(entry.lesson, now) === "PLANNED");

      return {
        serverNow: new Date(now).toISOString(),
        limits: { maxPhotosPerSubmission: LESSON_SUBMISSION_MAX_PHOTOS },
        aiMode: ctx.ai.mode(user.id, "lesson"),
        active: active ? activeLessonDto(user, active.lesson, active.participant, active.startsAtIso) : null,
        upcoming: upcoming
          ? {
              ...ctx.titles.naming(upcoming.lesson),
              lessonId: upcoming.lesson.id,
              startsAt: upcoming.startsAtIso,
              durationMinutes: upcoming.lesson.durationMinutes,
              teacherNames: leaderNames(upcoming.lesson),
              topicTitles: upcomingTopicTitles(upcoming.lesson, upcoming.participant),
            }
          : null,
        // `getStudentPendingJoinRequest`: the newest PENDING request whose lesson was not finished early; the page
        // shows it only while nothing is active and that lesson is open for work.
        pendingJoinRequest: active ? null : pendingJoinRequest(user.id, now),
        openBoardLessonId: openBoardLessonId(user.id, now),
      };
    },

    async joinLesson(lessonId) {
      const user = auth.requireStudent();
      limits.enforce("api:lesson-join");
      const { lesson, participant } = ctx.guard.ownLesson(user, lessonId);
      // Idempotent: only the first call stamps the participant and tells the teacher's board.
      if (ctx.lessons.markPresence(user.id, lesson.id) === "not_active") {
        return errors.fail({ status: 409, code: "lessonNotActive", message: (dict) => dict.apiStudent.lesson.notActive });
      }
      return { joinedAt: q.participant(participant.id)?.joinedAt ?? ctx.nowIso() };
    },

    async submitLessonItem(lessonId, itemId, files, opts) {
      ctx.throwIfAborted(opts?.signal);
      const user = auth.requireStudent();
      // Without the AI nothing waits in its queue: the solution is taken and waits for the teacher.
      const aiCheck = ctx.submissions.aiCheckOf(user.id);
      if (aiCheck) assertQueueHasRoom("lesson");
      // Consumed before any validation.
      limits.enforce("api:lesson-checks");
      // All or nothing: the first refusal names its file, and nothing of the hand-in is stored (95-sync-student §2.2).
      const picked = await withBytes(requireFiles(files, "lesson", LESSON_SUBMISSION_MAX_PHOTOS));
      ctx.throwIfAborted(opts?.signal);
      const photos = picked.map(acceptPhoto);

      const { submission } = ctx.submissions.acceptLessonItemSubmission({
        user,
        lessonId,
        itemId,
        photos: photos.map((photo) => ({ uri: photo.uri, name: photo.originalName, mimeType: photo.mimeType, size: photo.size })),
        aiCheck,
        // The site stores the files (and checks their content) before its transaction looks for a running check.
        beforeStore() {
          photos.forEach(checkPhotoContent);
          ctx.throwIfAborted(opts?.signal);
        },
      });
      reportProgress(opts, photos);
      return { submission: ctx.submissions.toStudentDto(submission) };
    },

    async getLiveLessonState(lessonId, opts) {
      ctx.throwIfAborted(opts?.signal);
      const user = auth.requireStudent();
      limits.enforce("api:lesson-check-status");
      const { lesson, participant } = ctx.guard.ownLesson(user, lessonId);
      ctx.submissions.dropLostChecks({ lessonId: lesson.id, studentId: user.id });

      const views = lessonItemViews(participant.id);
      touchSubmissions(views);
      // Valid in any status: FINISHED (the schedule ran out or the teacher finished early) ends the live screen.
      const status = q.lessonStatus(lesson);
      return { serverNow: ctx.nowIso(), status, items: lessonItemStates(views, status) };
    },

    async downloadHomeworkPdf(assignmentId, opts) {
      const user = auth.requireStudent();
      limits.enforce("homework-pdf#student");
      // `/student/homeworks/{id}/pdf`: the student's own homework, tasks only — the reference answers are never
      // part of this document. A homework without numbers has nothing to print: 404 like a foreign one.
      const assignment = ctx.guard.ownHomework(user, assignmentId);
      if (q.homeworkNumbers(assignment.id).length === 0) throw errors.notFound("homeworkNotFound");

      // «ДЗ 2 · Тема — до 12 декабря.pdf» (93-sync-student §2.10, M8): the site's `filename*` (utf8) name. The
      // label is the one of the document itself — always Russian, with every topic (`buildHomeworkPrintData`
      // uses `homeworkLabelWithTopics` with the ru dictionary); the deadline day is that of the downloader's zone.
      // `format: "html"` is the print version the app falls back to after `503 pdfRendererUnavailable` [MOBILE].
      const html = opts?.format === "html";
      const { mainTopicTitle, topicTitle } = q.homeworkTopics(assignment);
      const label = homeworkLabelWithTopics(
        { title: assignment.title, orderInTopic: q.homeworkOrderInTopic(assignment), mainTopicTitle, topicTitle },
        getDictionary("ru").common,
      );
      const { utf8 } = homeworkPdfFileNames(
        {
          title: label,
          deadlineAt: assignment.deadlineAt ? new Date(assignment.deadlineAt) : null,
          createdAt: new Date(assignment.createdAt),
          timeZone: DEVICE_ZONE,
        },
        false,
      );
      const fileName = html ? utf8.replace(/\.pdf$/, ".html") : utf8;
      // SPEC-GAP: the mock has no own document kinds for a homework yet (`src/mock/assets.ts` is shared); the report
      // sample (one-page PDF) and the handout print page stand in for the tasks PDF and its print version.
      const uri = await ctx.documents.download(html ? "lessonPrint" : "studentReport", fileName);
      return { uri, fileName };
    },
  };
}
