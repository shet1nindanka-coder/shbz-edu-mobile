/**
 * Mock member `board` — the lesson whiteboard (docs/spec/93-sync-whiteboard.md §3.2, §3.6; 94 R6, R7;
 * 95-sync-whiteboard.md A1, A2, §3.5; sheets: 101-sync-contract.md §4, §8).
 *
 * The member is the site's routes `app/api/lesson-boards/**`: the session, the rate limit of the route's scope,
 * the lazy prune of expired boards (§3.6.4), then the board rules of `ctx.board` (`rules/board.ts`: access,
 * phase, ops, live, presence, images, the stream) — the very functions the scripted participant uses too.
 *
 * Board writes are an idempotent outbox on the screen (94 R6): `applyOps` with an already written id counts it
 * in `skipped` (never an error), `uploadImage` of the same id by the same author resolves with the stored item.
 * Board 403s (`boardLocked`, `boardLeaderOnly`, `boardForeignSheet`, the limits of the sheets) are endpoint refusals: they never sign out (94 R7).
 *
 * Every successful call of a student counts as being at the lesson (`ctx.lessons.notePresence`, 96 R12); the scripted
 * participant does not come through here, so it marks nobody.
 */
import type { BoardApi } from "@/api/client";
import { AI_QUEUES, RETRY_AFTER_SECONDS, type RealtimeConnectionState } from "@/api/types";
import { canSubmitLessonItem, isExtraPartUnlocked } from "@/domain/lesson-live";
import {
  WHITEBOARD_MAX_IMAGE_BYTES,
  WHITEBOARD_PAGE_CEILING,
  inspectWhiteboardImage,
  isWhiteboardItemId,
  parseBoardRegion,
  parseImageData,
} from "@/domain/whiteboard";

import type { MockContext } from "../context";
import { identifyBoardNumber } from "../rules/board-identify";
import { liveItemState } from "../rules/lesson-submission";
import type { MockUser } from "../store/schema";

/** Steps of the simulated transfer of a board photo (like the topic files of `content.uploadFile`). */
const UPLOAD_PROGRESS_STEPS = [0, 25, 50, 75] as const;

/** The school's daily budget of lesson checks: finding the number of a framed area is a call of the model too. */
const LESSON_BUDGET = "api:lesson-checks:global";

export function createBoard(ctx: MockContext): BoardApi {
  const { auth, errors, limits, board, q, store } = ctx;

  const badImage = () => errors.make({ status: 400, code: "boardBadImage", message: (dict) => dict.apiCommon.whiteboard.badImage });
  const tooManyPixels = () =>
    errors.make({ status: 400, code: "boardTooManyPixels", message: (dict) => dict.apiCommon.whiteboard.tooManyPixels });

  /** The call of a student went through: he is on the board, hence at the lesson. */
  const noted = <T>(user: MockUser, lessonId: string, value: T): T => {
    ctx.lessons.notePresence(user.id, lessonId);
    return value;
  };

  /** Work of the server that takes a moment (the picture, the model); none when the latency is switched off (tests). */
  const serverWork = async (ms: number): Promise<void> => {
    if (store.controls.latency.maxMs > 0) await ctx.clock.sleep(ms);
  };

  /** `503 queueFull`, as `studentWork.submitLessonItem`: the demo switch, or a full queue of waiting checks. */
  const assertQueueHasRoom = (): void => {
    const waiting = store.homeworkChecks.count((check) => check.status === "PENDING") + store.submissions.count((submission) => submission.status === "PENDING");
    if (!ctx.switches.current().checkQueueFull && waiting < AI_QUEUES.checkQueueMax) return;
    errors.fail({
      status: 503,
      code: "queueFull",
      message: (dict) => dict.apiStudent.lessonSubmissions.queueFull,
      retryAfterSeconds: RETRY_AFTER_SECONDS.checkQueueFull,
    });
  };

  /** One AI call: the student's own daily share first, then the school's budget, both or none (96 R14). */
  const takeAiSlot = (user: MockUser): boolean => {
    if (limits.takeStudentAiSlot("lesson", user.id) === "limit") return false;
    if (limits.consumeBudget(LESSON_BUDGET).allowed) return true;
    limits.releaseStudentAiSlot("lesson", user.id);
    return false;
  };

  /** The numbers the student can hand in right now, main part first (`q.items` order). */
  const submittableItems = (participantId: string) => {
    const views = q.items(participantId).map((item) => {
      const latest = q.latestSubmission(item.id);
      return { item, state: liveItemState(q, item), checking: latest?.status === "PENDING" || latest?.status === "CHECKING" };
    });
    const extraOpen = isExtraPartUnlocked(views.map((view) => view.state));
    return views
      .filter((view) => canSubmitLessonItem(view.state) && !view.checking && (!view.item.isExtra || extraOpen))
      .map(({ item }) => ({ id: item.id, number: q.number(item.homeworkNumberId)?.number ?? "", isExtra: item.isExtra }));
  };

  /** Progress is advisory: a listener's error never fails the upload. */
  const reportProgress = (onProgress: ((percent: number) => void) | undefined, percent: number): void => {
    try {
      onProgress?.(percent);
    } catch {
      // Ignored.
    }
  };

  return {
    async getBoard(lessonId, opts) {
      const user = auth.requireUser();
      ctx.throwIfAborted(opts?.signal);
      board.prune();
      limits.enforce("api:whiteboard-read");
      return noted(user, lessonId, board.view(user, lessonId));
    },

    async applyOps(lessonId, input) {
      const user = auth.requireUser();
      board.prune();
      limits.enforce("api:whiteboard-ops");
      return noted(user, lessonId, board.applyOps(user, lessonId, input));
    },

    async sendLive(lessonId, input) {
      const user = auth.requireUser();
      board.prune();
      limits.enforce("api:whiteboard-live");
      noted(user, lessonId, board.sendLive(user, lessonId, input));
    },

    async sendPresence(lessonId, input) {
      const user = auth.requireUser();
      board.prune();
      limits.enforce("api:whiteboard-presence");
      noted(user, lessonId, board.sendPresence(user, lessonId, input));
    },

    async addPage(lessonId, input) {
      const user = auth.requireUser();
      board.prune();
      limits.enforce("api:whiteboard-page");
      return noted(user, lessonId, board.addPage(user, lessonId, input));
    },

    async callStudents(lessonId, input) {
      const user = auth.requireUser();
      board.prune();
      limits.enforce("api:whiteboard-call");
      board.callStudents(user, lessonId, input);
    },

    async uploadImage(lessonId, input, opts) {
      const user = auth.requireUser();
      ctx.throwIfAborted(opts?.signal);
      board.prune();
      limits.enforce("api:whiteboard-image");
      board.resolve(user, lessonId, true);

      // The form, in the site's order: the id and the page are a broken request; the geometry, the size and the
      // bytes are a bad image (93-sync-whiteboard §3.2: `boardBadImage` covers size / bytes / geometry).
      const file = input?.file;
      const page = input?.page;
      if (!isWhiteboardItemId(input?.id) || typeof page !== "number" || !Number.isInteger(page) || page < 0 || page >= WHITEBOARD_PAGE_CEILING) {
        throw errors.invalidData();
      }
      if (!file || typeof file.uri !== "string" || file.uri.length === 0) throw errors.invalidData();
      const data = parseImageData({ x: input.x, y: input.y, w: input.w, h: input.h });
      if (!data) throw badImage();
      const size = file.size;
      if (typeof size !== "number" || !Number.isFinite(size) || size <= 0 || size > WHITEBOARD_MAX_IMAGE_BYTES) throw badImage();

      // The type and the frame size are read from the header, never taken from the request: PNG or JPEG of at most 60
      // megapixels (a size that cannot be read is a bad image). Unreadable bytes (no device hook, an unreadable URI) skip
      // the check, as the files layer does; the declared type must then be PNG / JPEG.
      const bytes = await ctx.files.readUploadBytes(file.uri);
      const inspected = bytes ? inspectWhiteboardImage(bytes) : null;
      if (inspected && !inspected.ok) throw inspected.reason === "tooManyPixels" ? tooManyPixels() : badImage();
      const mime = inspected ? inspected.mime : file.mimeType === "image/png" || file.mimeType === "image/jpeg" ? file.mimeType : null;
      if (!mime) throw badImage();
      ctx.throwIfAborted(opts?.signal);

      // The transfer: nothing is sent anywhere, so the bar moves in steps over one more slice of the simulated
      // latency (none in tests). SPEC-GAP: the spec defines `onProgress` 0 → 100 but no mock timing for it.
      const stepMs = Math.floor(Math.max(0, ctx.store.controls.latency.maxMs) / UPLOAD_PROGRESS_STEPS.length);
      for (const percent of UPLOAD_PROGRESS_STEPS) {
        reportProgress(opts?.onProgress, percent);
        if (stepMs > 0) await ctx.clock.sleep(stepMs);
        ctx.throwIfAborted(opts?.signal);
      }

      // Access, phase, locked, page, the id and the room again at the moment of the write (the board may have
      // closed or been locked during the transfer).
      const item = board.addImage(user, lessonId, { clientId: input.clientId, id: input.id, page, data, uri: file.uri, mime, bytes: size });
      reportProgress(opts?.onProgress, 100);
      return noted(user, lessonId, { item });
    },

    async readImage(lessonId, itemId, opts) {
      const user = auth.requireUser();
      ctx.throwIfAborted(opts?.signal);
      board.prune();
      limits.enforce("api:whiteboard-image-read");
      return noted(user, lessonId, await board.readImage(user, lessonId, itemId));
    },

    async submitRegion(lessonId, input, opts) {
      ctx.throwIfAborted(opts?.signal);
      const user = auth.requireStudent();
      board.prune();
      // The checks of the request go in the order of `studentWork.submitLessonItem`; every call counts, also the second
      // one with the number picked by hand.
      // Without the AI (off, or not allowed for him) it is taken all the same: the picture does not go to it, he names the number, the teacher looks.
      const aiCheck = ctx.submissions.aiCheckOf(user.id);
      if (aiCheck) assertQueueHasRoom();
      limits.enforce("api:lesson-checks");
      const frame = parseBoardRegion(input?.page, input?.box);
      if (!frame) throw errors.invalidData();
      const picked = typeof input.itemId === "string" ? input.itemId.trim() : "";

      const lesson = q.lesson(lessonId);
      const participant = lesson?.kind === "LESSON" ? q.participantOf(lesson.id, user.id) : undefined;
      if (!lesson || !participant) throw errors.notFound("itemNotFound", (dict) => dict.apiStudent.lessonSubmissions.itemNotFound);
      if (q.lessonStatus(lesson) !== "ACTIVE") {
        throw errors.make({ status: 409, code: "lessonNotActive", message: (dict) => dict.apiStudent.lessonSubmissions.lessonNotActive });
      }

      // Another pupil's named sheet he sees, but the neighbour's solution is not his to hand in.
      if (board.isForeignSheet(user, lesson.id, frame.page)) {
        throw errors.make({ status: 403, code: "boardForeignSheet", message: (dict) => dict.apiStudent.lessonSubmissions.boardForeignSheet });
      }

      const candidates = submittableItems(participant.id);
      const only = candidates[0];
      if (!picked && !only) {
        throw errors.make({ status: 409, code: "boardNothingToSubmit", message: (dict) => dict.apiStudent.lessonSubmissions.boardNothingToSubmit });
      }
      // Without the AI the student names the number himself: asked before the picture, or the board would be drawn twice.
      if (!picked && candidates.length > 1 && !aiCheck) return noted(user, lesson.id, { status: "needsChoice" as const, items: candidates });

      // The server draws the picture itself: a photo from elsewhere cannot be slipped in.
      const items = board.region(lesson.id, frame.page, frame.box, aiCheck);
      if (items === "empty") throw errors.make({ status: 400, code: "boardEmptyArea", message: (dict) => dict.apiStudent.lessonSubmissions.boardEmptyArea });
      await serverWork(ctx.timings.boardSnapshotMs);
      const photo = await board.snapshotRegion(lesson.id, frame.page, frame.box, aiCheck);
      if (!photo) {
        throw errors.make({ status: 503, code: "boardSnapshotFailed", message: (dict) => dict.apiStudent.lessonSubmissions.boardSnapshotFailed });
      }
      ctx.throwIfAborted(opts?.signal);

      let itemId = picked;
      if (!itemId && only) {
        if (candidates.length === 1) {
          itemId = only.id;
        } else {
          // Several: the model looks at the picture. No AI left today is no error — the student picks the number himself. So he does when somebody has
          // said «no» while the picture was drawn (the site's `beforeSend: requireAiConsent`): asked again before anything is sent, and before the share.
          const asked = ctx.submissions.aiCheckOf(user.id) && takeAiSlot(user);
          if (asked) await serverWork(ctx.timings.boardIdentifyMs);
          ctx.throwIfAborted(opts?.signal);
          const found = asked ? identifyBoardNumber(items, frame.box, candidates) : null;
          if (!found) return noted(user, lesson.id, { status: "needsChoice" as const, items: candidates });
          itemId = found;
        }
      }

      // From here it is an ordinary hand-in of one photo (96 R13).
      const accepted = ctx.submissions.acceptLessonItemSubmission({ user, lessonId: lesson.id, itemId, photos: [photo], aiCheck });
      return { status: "submitted", submission: ctx.submissions.toStudentDto(accepted.submission), number: accepted.number, identified: !picked };
    },

    async downloadPdf(lessonId) {
      const user = auth.requireUser();
      board.prune();
      limits.enforce("whiteboard-pdf");
      return board.downloadPdf(user, lessonId, (fileName) => ctx.documents.download("boardPdf", fileName));
    },

    subscribe(lessonId, clientId, listener, options) {
      // Synchronous and never throws. Without a session nothing connects: the stream reports `closed` (a later
      // microtask, like every delivery) and the next API call of the screen answers `401 sessionExpired`.
      // The same before the rules of the platform are accepted: `403 legalRequired` of that call.
      const signedIn = auth.session();
      if (!signedIn || ctx.legal.status(signedIn.user).gate !== "ok") {
        let active = true;
        const onState = options?.onState;
        void Promise.resolve().then(() => {
          if (!active || !onState) return;
          const closed: RealtimeConnectionState = { status: "closed" };
          try {
            onState(closed);
          } catch {
            // A listener's failure stays with the listener.
          }
        });
        return () => {
          active = false;
        };
      }
      board.prune();
      return board.subscribe(signedIn.user, lessonId, clientId, listener, options?.onState, signedIn.session.id);
    },
  };
}
