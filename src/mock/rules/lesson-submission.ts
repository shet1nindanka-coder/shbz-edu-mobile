/**
 * Hand-ins of lesson items — `ctx.submissions`, the one acceptance of a solution (96 R13): the student's photos
 * (`studentWork.submitLessonItem`) and the framed part of the whiteboard (`board.submitRegion`) go through the same rules.
 * Port of the site's `lib/lesson-submission-accept.ts`, `lib/lesson-item-check.ts` and `lib/lesson-item-reopen.ts`
 * (95-sync-student §2.3, M5 – M8, M10 – M12, M17).
 *
 * The caller has checked the request (role, queue, hourly limit, the switch, the files); from the item on it is this
 * file: rights, "the lesson is open", closed / locked, storage, the presence, the AI slots and the two deferred steps
 * of the check (PENDING → CHECKING at +1 s, the verdict at +8 s, `rules/jobs.ts`).
 *
 * No AI left today (the student's share or the school's budget), the AI switched off or not allowed for this student is not an error: the
 * solution is accepted WITHOUT a check (`CHECK_SKIPPED`) and waits for the teacher, also after the lesson (owner, 22.12.2026; 100 §3).
 * The consent is read twice more, before the model and between its attempts: gone — accepted without a check as well.
 *
 * A new hand-in after «не решил» that the site could not judge itself — no AI, «не распознано», a failed check — takes
 * «не решил» off, so the number waits for the teacher again. The colour of the number stays red until the next mark.
 *
 * Privacy: `toStudentDto` is the only projection of a submission a student receives.
 */
import type { ApiError } from "@/api/errors";
import type { FileUpload, IsoDateTime, Lesson, LessonAssignmentItem, LessonItemSubmission, LessonParticipant, LessonSubmissionDto, Locale, SiteSettings, TopicHomeworkNumber } from "@/api/types";
import { aiBudgetLimit } from "@/api/types";
import { LOST_CHECK_AFTER_MS } from "@/domain/check-queue-state";
import {
  CHECK_SKIPPED,
  canSubmitLessonItem,
  decideAutoLessonResult,
  isCheckSkipped,
  isExtraPartUnlocked,
  lastLessonMark,
} from "@/domain/lesson-live";
import type { ReferenceAnswer } from "@/domain/reference-answer-leak";
import { classifySolutionCheckError } from "@/domain/solution-check-error-text";
import { toStudentFacingResult } from "@/domain/solution-check-student-view";
import { clippedText } from "@/domain/storable";

import type { MockControls } from "../controls";
import type { MockJob, MockUser, ScriptedResult } from "../store/schema";
import { MOCK_MODEL_NAME, failedCheckError, failureRefundsBudget, scriptLessonSubmission, settleScriptedResults } from "../verdict-script";
import type { MockAudit } from "./audit";
import type { MockAi } from "./consent";
import type { MockCore } from "./core";
import type { MockFiles } from "./files";
import { MOCK_TIMINGS, type MockJobs } from "./jobs";
import type { MockLessons } from "./lesson-finalize";
import type { MockProgress } from "./progress";
import type { MockQueries } from "./queries";
import type { MockLimiter } from "./rate-limit";
import type { RealtimeEventInput } from "./realtime";

const LESSON_BUDGET = "api:lesson-checks:global";

const JOBS = { begin: "lessonSubmission.begin", finish: "lessonSubmission.finish" } as const;

/**
 * A mark of the leader this soon after a hand-in is still about the previous attempt: the new photo has not reached
 * his board yet (the site's `MARK_REACTION_MS`).
 */
const MARK_REACTION_MS = 10_000;

/** Raw texts the site's worker stores for a failure of its own (03 §4.5); a student sees only their class. */
const RAW_ERRORS = {
  disabled: "Проверка классной работы отключена разработчиком.",
  noPhotos: "Нет фото решения.",
  /** A lesson submission always needs a verdict: an empty model answer is a failure, not an empty DONE. */
  noVerdict: "Модель не вернула вердикт по номеру.",
} as const;

export interface MockLessonSubmissions {
  /**
   * May the AI check what this student hands in on a lesson (`ctx.ai.mode(id, "lesson") === "on"`)? The callers ask it before the queue: without
   * the AI nothing waits in it, and give the answer to the acceptance.
   */
  aiCheckOf(studentId: string): boolean;
  /**
   * Accepts a solution of one number, in the site's order: the item is the student's own (`404 itemNotFound`) → the
   * lesson is open (`409 lessonNotActive`) → lost checks are dropped → `409 alreadyAccepted` → `409 extraPartLocked` →
   * `beforeStore` → `409 alreadyRunning` → the row with its photos and the presence → the AI slots.
   */
  acceptLessonItemSubmission(input: {
    user: MockUser;
    /** The lesson the caller's address names; an item of another lesson is `404 itemNotFound`. */
    lessonId?: string;
    itemId: string;
    /** Checked files (name, type, size); their rows are created here. */
    photos: readonly FileUpload[];
    /**
     * `aiCheckOf` as the request began (the site's `aiCheck`): the photos were made ready by it — a picture of the board that was drawn whole, for the
     * teacher, never goes to the AI, though it was allowed meanwhile. It is asked again here, and both have to say yes.
     */
    aiCheck: boolean;
    /**
     * The caller's content check; runs where the site stores the files: after the item's rules, before «one active
     * submission». It throws to refuse.
     */
    beforeStore?: () => void;
  }): { submission: LessonItemSubmission; number: string; /** False: no AI for him (off, not allowed, its limit is over), the solution waits for the teacher. */ checked: boolean };
  /**
   * Takes «не решил» off a number that was handed in again and could not be judged. Not when the leader marked it after
   * this hand-in (he has seen the new photo), and — unless `unchecked`: nobody has looked at it at all — not after the
   * lesson, whose results are being closed. Returns whether the result was cleared. The caller announces it.
   */
  reopenResubmittedItem(input: { itemId: string; submittedAt: IsoDateTime; unchecked?: boolean }): boolean;
  /** Whether a leader marked the number (or took a mark off) after this moment: his word is the last. */
  wasMarkedAfterSubmission(input: { itemId: string; submittedAt: IsoDateTime }): boolean;
  /** Whether the last mark of the number at the lesson was «не решил» (a resubmission may have taken it off since). */
  wasMarkedNotSolved(itemId: string): boolean;
  /**
   * Every way to FAILED (before the model, no verdict, a lost check, the developer's «Разморозить»): the active slot is
   * free, the deferred steps are cancelled, and the item is reopened. The two AI slots go back when the model was not
   * called: a submission still PENDING, or an error of a pre-model class. A submission that is terminal already is left
   * alone. A reopened number is announced (`lesson-activity`).
   */
  failSubmission(submissionId: string, error: string): void;
  /**
   * [MOBILE addition to 96 §7] Fails the checks nobody works on any more: older than 2 minutes and without a deferred
   * step (`LOST_CHECK_AFTER_MS`). Of one student, or of the whole lesson (what the closing of the results does).
   */
  dropLostChecks(scope: { lessonId: string; studentId?: string }): void;
  /** The one projection a student receives: words instead of diagnostics, no reference answers, the error as its class. */
  toStudentDto(submission: LessonItemSubmission): LessonSubmissionDto;
}

/**
 * What the rules of the live lesson read about an item: its result and the newest submission whose check has ENDED (a
 * newer one that is still being checked does not close the extra part for those seconds).
 */
export function liveItemState(q: Pick<MockQueries, "submissions">, item: LessonAssignmentItem) {
  const latestDone = q
    .submissions(item.id)
    .filter((submission) => submission.status === "DONE")
    .pop();
  return {
    isExtra: item.isExtra,
    result: item.result,
    latestVerdict: latestDone?.verdict ?? null,
    checkSkipped: latestDone !== undefined && isCheckSkipped(latestDone),
  };
}

type SubmissionScope = { item: LessonAssignmentItem; participant: LessonParticipant; lesson: Lesson; number: TopicHomeworkNumber };

const isInFlight = (submission: LessonItemSubmission): boolean => submission.status === "PENDING" || submission.status === "CHECKING";

const localeOfJob = (job: MockJob): Locale => (job.payload.locale === "en" ? "en" : "ru");

export function createSubmissions(
  core: MockCore,
  deps: {
    q: MockQueries;
    limits: MockLimiter;
    files: MockFiles;
    audit: MockAudit;
    progress: MockProgress;
    jobs: MockJobs;
    lessons: MockLessons;
    ai: MockAi;
    settings: () => Readonly<SiteSettings>;
    takeNextCheckOutcome: () => MockControls["nextCheckOutcome"];
    emit: (event: RealtimeEventInput) => void;
  },
): MockLessonSubmissions {
  const { store, errors } = core;
  const { q, limits, files, audit, progress, jobs, lessons, ai, settings, emit } = deps;

  /** The rows a submission's item belongs to; undefined when one of them is gone. */
  const scopeOf = (itemId: string): SubmissionScope | undefined => {
    const item = q.item(itemId);
    const participant = q.participant(item?.participantId);
    const lesson = q.lesson(participant?.lessonId);
    const number = q.number(item?.homeworkNumberId);
    return item && participant && lesson && number ? { item, participant, lesson, number } : undefined;
  };

  const announce = ({ lesson, participant }: SubmissionScope): void =>
    emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId, studentId: participant.studentId });

  const actorOf = (studentId: string): Pick<MockUser, "id" | "name" | "role"> | null => {
    const user = q.user(studentId);
    return user ? { id: user.id, name: user.name, role: user.role } : null;
  };

  const targetLabel = (number: TopicHomeworkNumber): string => `№ ${number.number} · ${q.topic(number.topicId)?.title ?? ""}`;

  // ───────────────────────────── «не решил» and a new hand-in ─────────────────────────────

  /** History events of one item, newest first (events of one instant: the later written first). */
  const itemEvents = ({ item, participant }: SubmissionScope) =>
    store.progressEvents
      .by("studentNumber", `${participant.studentId}|${item.homeworkNumberId}`)
      .filter((event) => event.context.itemId === item.id)
      .map((event, index) => ({ event, index }))
      .sort((left, right) => right.event.createdAt.localeCompare(left.event.createdAt) || right.index - left.index)
      .map(({ event }) => event);

  const wasMarkedAfterSubmission: MockLessonSubmissions["wasMarkedAfterSubmission"] = ({ itemId, submittedAt }) => {
    const scope = scopeOf(itemId);
    return scope !== undefined && itemEvents(scope).some((event) => event.source === "lesson_teacher" && event.createdAt > submittedAt);
  };

  const wasMarkedNotSolved: MockLessonSubmissions["wasMarkedNotSolved"] = (itemId) => {
    const scope = scopeOf(itemId);
    return scope !== undefined && lastLessonMark(itemEvents(scope)) === "NOT_SOLVED";
  };

  const reopenResubmittedItem: MockLessonSubmissions["reopenResubmittedItem"] = ({ itemId, submittedAt, unchecked = false }) => {
    const scope = scopeOf(itemId);
    if (!scope || scope.item.result !== "NOT_SOLVED") return false;
    if (!unchecked && (scope.lesson.status === "FINISHED" || q.lessonStatus(scope.lesson) === "FINISHED")) return false;
    if (wasMarkedAfterSubmission({ itemId, submittedAt })) return false;
    store.lessonItems.update(itemId, { result: null });
    return true;
  };

  // ───────────────────────────── the check ─────────────────────────────

  /** FAILED (see `failSubmission`); returns whether the number was reopened, undefined when there was nothing to fail. */
  const fail = (submissionId: string, error: string): { reopened: boolean } | undefined => {
    const submission = store.submissions.get(submissionId);
    if (!submission || !isInFlight(submission)) return undefined;
    const beforeModel = submission.status === "PENDING" || failureRefundsBudget(classifySolutionCheckError(error));
    return store.transaction(() => {
      store.submissions.update(submission.id, { status: "FAILED", activeSlot: null, error: clippedText(error, 500), checkedAt: core.nowIso() });
      jobs.cancel(submission.id);
      store.rowScripts.delete(submission.id);
      if (beforeModel) {
        limits.releaseBudget(LESSON_BUDGET);
        const studentId = scopeOf(submission.itemId)?.participant.studentId;
        if (studentId) limits.releaseStudentAiSlot("lesson", studentId);
      }
      return { reopened: reopenResubmittedItem(submission) };
    });
  };

  const failSubmission: MockLessonSubmissions["failSubmission"] = (submissionId, error) => {
    const itemId = store.submissions.get(submissionId)?.itemId;
    const outcome = fail(submissionId, error);
    const scope = outcome?.reopened && itemId ? scopeOf(itemId) : undefined;
    if (scope) announce(scope);
  };

  /** A failure of the model stage: the journal gets its row, and the board hears about the end of the check. */
  const failAtModel = (submission: LessonItemSubmission, scope: SubmissionScope, error: string): void => {
    fail(submission.id, error);
    audit.write({
      category: "AI",
      action: "lesson_item.check",
      outcome: "failed",
      actor: actorOf(scope.participant.studentId),
      targetType: "LessonAssignmentItem",
      targetId: scope.item.id,
      targetLabel: targetLabel(scope.number),
      text: { key: "lesson_item.check.failed" },
      model: submission.modelUsed ?? MOCK_MODEL_NAME,
      durationMs: Math.max(0, core.now() - Date.parse(submission.submittedAt)),
      error,
      meta: { submissionId: submission.id, lessonId: scope.lesson.id, aiCalls: 1, modelCallStarted: true },
    });
    announce(scope);
  };

  /**
   * Accepted without a check (the site's `acceptWithoutCheck`): the AI is off or not allowed, or its limit is over. «Не решил» of the leader is
   * taken off: the number waits for him again.
   */
  const acceptWithoutCheck = (submissionId: string): LessonItemSubmission =>
    store.transaction(() => {
      const row = store.submissions.update(submissionId, {
        status: "DONE",
        activeSlot: null,
        verdict: "UNCERTAIN",
        error: CHECK_SKIPPED,
        modelUsed: null,
        checkedAt: core.nowIso(),
      });
      jobs.cancel(submissionId);
      store.rowScripts.delete(submissionId);
      reopenResubmittedItem({ itemId: row.itemId, submittedAt: row.submittedAt, unchecked: true });
      return row;
    });

  /** The consent has gone while the solution waited or was being read: it stays accepted, the teacher will look at it. */
  const skipWithoutConsent = (submission: LessonItemSubmission, scope: SubmissionScope): void => {
    // Nobody has called the model yet: both daily slots go back.
    if (submission.status === "PENDING") {
      limits.releaseBudget(LESSON_BUDGET);
      limits.releaseStudentAiSlot("lesson", scope.participant.studentId);
    }
    acceptWithoutCheck(submission.id);
    announce(scope);
  };

  /** PENDING → CHECKING — the worker picks the task up; a check that cannot run fails here, before the model. */
  const begin = (submissionId: string): void => {
    const submission = store.submissions.get(submissionId);
    if (!submission || submission.status !== "PENDING" || submission.activeSlot !== 1) return;
    if (!settings().aiEnabled || !settings().lessonCheckEnabled) return failSubmission(submission.id, RAW_ERRORS.disabled);
    if (q.submissionPhotos(submission.id).length === 0) return failSubmission(submission.id, RAW_ERRORS.noPhotos);
    const scope = scopeOf(submission.itemId);
    if (scope && !ai.hasConsent(scope.participant.studentId)) return skipWithoutConsent(submission, scope);
    store.submissions.update(submission.id, { status: "CHECKING", modelUsed: MOCK_MODEL_NAME });
  };

  /** CHECKING → DONE / FAILED, then the auto result and its mirror in the progress (03 §4.7). */
  const finish = (submissionId: string, locale: Locale): void => {
    begin(submissionId);
    const submission = store.submissions.get(submissionId);
    if (!submission || submission.status !== "CHECKING" || submission.activeSlot !== 1) return;
    const scope = scopeOf(submission.itemId);
    if (!scope) return;
    const { item, participant, lesson, number } = scope;
    if (!ai.hasConsent(participant.studentId)) return skipWithoutConsent(submission, scope);
    const others = q.submissions(item.id).filter((row) => row.id !== submission.id);

    // Precedence: the armed one-shot control, the script of a seeded in-flight row, rule V-L.
    const control = deps.takeNextCheckOutcome();
    const script = store.rowScripts.get(submission.id)?.outcome;
    const failedClass = control?.kind === "failed" ? control.errorClass : !control && script?.kind === "failed" ? script.errorClass : null;
    if (failedClass) {
      const error = failedCheckError(failedClass, "lesson");
      return failureRefundsBudget(failedClass) ? failSubmission(submission.id, error) : failAtModel(submission, scope, error);
    }
    let scripted: ScriptedResult | undefined;
    if (control?.kind === "doneEmpty") {
      scripted = undefined;
    } else if (!control && script?.kind === "results") {
      scripted = script.results[0];
    } else {
      const position = Math.max(0, q.items(participant.id).findIndex((row) => row.id === item.id));
      // An accepted hand-in without a check was never judged: it is not an attempt of the rule.
      const doneAttempts = others.filter((row) => row.status === "DONE" && !isCheckSkipped(row)).length;
      scripted = scriptLessonSubmission(number.number, position, doneAttempts, locale, control?.kind === "verdicts" ? control.verdicts[0] : undefined);
    }
    const result = scripted ? settleScriptedResults([scripted], settings().aiMinConfidence)[0] : undefined;
    if (!result) return failSubmission(submission.id, RAW_ERRORS.noVerdict);

    const prefill = decideAutoLessonResult({
      verdict: result.verdict,
      currentResult: item.result,
      // «Не решил» that a resubmission took off still counts: a correct solution after it is «с ошибками».
      hadIncorrectBefore: others.some((row) => row.verdict === "INCORRECT") || (item.result === null && wasMarkedNotSolved(item.id)),
      // The leader marked the number while the check ran: his result stands, the verdict is only stored. A mark that was
      // taken off again is no decision but a slip.
      markedMeanwhile:
        item.result !== null &&
        wasMarkedAfterSubmission({ itemId: item.id, submittedAt: new Date(Date.parse(submission.submittedAt) + MARK_REACTION_MS).toISOString() }),
    });

    store.submissions.update(submission.id, {
      status: "DONE",
      activeSlot: null,
      checkedAt: core.nowIso(),
      verdict: result.verdict,
      recognizedAnswer: result.recognizedAnswer,
      comment: result.comment,
      confidence: result.confidence,
      errorKind: result.errorKind,
      errorNote: result.errorNote,
      injectionSuspected: result.injectionSuspected,
      injectionNote: result.injectionNote,
    });
    store.rowScripts.delete(submission.id);
    if (prefill) store.lessonItems.update(item.id, { result: prefill });

    // Unlike a homework check, a lesson result is mirrored without downgrade protection. The verdict is
    // applied even if the lesson has ended in the meantime.
    const written = progress.write({
      source: "lesson_check",
      result: prefill,
      verdict: result.verdict,
      studentId: participant.studentId,
      homeworkNumberId: number.id,
      references: { lessonId: lesson.id, itemId: item.id, submissionId: submission.id },
    });
    // The AI could not read a resubmission after «не решил»: the number waits for the leader again.
    if (result.verdict === "UNCERTAIN") reopenResubmittedItem(submission);

    announce(scope);
    if (written.decision.write) emit({ kind: "student-progress-changed", studentId: participant.studentId, topicId: number.topicId });

    audit.write({
      category: "AI",
      action: "lesson_item.check",
      // The actor of an automatic check is the student who handed the solution in: he started the spending.
      actor: actorOf(participant.studentId),
      targetType: "LessonAssignmentItem",
      targetId: item.id,
      targetLabel: targetLabel(number),
      text: {
        key: "lesson_item.check",
        params: { number: number.number, verdict: result.verdict === "CORRECT" ? "correct" : result.verdict === "INCORRECT" ? "incorrect" : "uncertain" },
      },
      model: submission.modelUsed ?? MOCK_MODEL_NAME,
      durationMs: Math.max(0, core.now() - Date.parse(submission.submittedAt)),
      meta: { submissionId: submission.id, lessonId: lesson.id, aiCalls: 1, photos: q.submissionPhotos(submission.id).length },
    });
  };

  jobs.handle(JOBS.begin, (job) => begin(job.refId));
  jobs.handle(JOBS.finish, (job) => finish(job.refId, localeOfJob(job)));

  const dropLostChecks: MockLessonSubmissions["dropLostChecks"] = ({ lessonId, studentId }) => {
    const threshold = new Date(core.now() - LOST_CHECK_AFTER_MS).toISOString();
    const participants = store.participants.by("lessonId", lessonId).filter((participant) => studentId === undefined || participant.studentId === studentId);
    for (const participant of participants) {
      for (const item of store.lessonItems.by("participantId", participant.id)) {
        for (const submission of store.submissions.by("itemId", item.id)) {
          if (!isInFlight(submission) || submission.submittedAt >= threshold || jobs.pending(submission.id).length > 0) continue;
          failSubmission(submission.id, failedCheckError("interrupted", "lesson"));
        }
      }
    }
  };

  // ───────────────────────────── acceptance ─────────────────────────────

  const refuse = (code: "lessonNotActive" | "extraPartLocked" | "alreadyRunning"): ApiError =>
    errors.make({ status: 409, code, message: (dict) => dict.apiStudent.lessonSubmissions[code] });

  /** One AI call for the check: the student's share first, then the school's budget, both or none. */
  const takeAiSlots = (user: MockUser): boolean => {
    if (limits.takeStudentAiSlot("lesson", user.id) === "limit") return false;
    if (limits.consumeBudget(LESSON_BUDGET).allowed) return true;
    limits.releaseStudentAiSlot("lesson", user.id);
    // Only the school's budget is news for the developer: a personal share that is over is not.
    audit.aiRefused("lessonChecks", "budgetExhausted", user, { limit: aiBudgetLimit(LESSON_BUDGET, settings()) });
    return false;
  };

  const aiCheckOf = (studentId: string): boolean => ai.mode(studentId, "lesson") === "on";

  const acceptLessonItemSubmission: MockLessonSubmissions["acceptLessonItemSubmission"] = ({ user, lessonId, itemId, photos, aiCheck, beforeStore }) => {
    // The item must belong to THIS student's participation in a LESSON; a foreign set is indistinguishable from a
    // missing one.
    const scope = scopeOf(itemId);
    if (!scope || scope.participant.studentId !== user.id || scope.lesson.kind !== "LESSON" || (lessonId !== undefined && scope.lesson.id !== lessonId)) {
      throw errors.notFound("itemNotFound", (dict) => dict.apiStudent.lessonSubmissions.itemNotFound);
    }
    const { participant, lesson, number } = scope;
    if (q.lessonStatus(lesson) !== "ACTIVE") throw refuse("lessonNotActive");

    // Frees dead submissions, otherwise the "one active submission per item" rule answers 409 forever.
    dropLostChecks({ lessonId: lesson.id, studentId: user.id });

    const items = q.items(participant.id).map((item) => ({ item, state: liveItemState(q, item) }));
    const current = items.find((entry) => entry.item.id === itemId);
    if (current && !canSubmitLessonItem(current.state)) {
      throw errors.make({
        status: 409,
        code: "alreadyAccepted",
        message: (dict) => dict.apiStudent.lessonSubmissions.alreadyAccepted,
        params: { number: number.number },
      });
    }
    if (scope.item.isExtra && !isExtraPartUnlocked(items.map((entry) => entry.state))) throw refuse("extraPartLocked");
    beforeStore?.();
    // One active submission per item; other items may be checked in parallel.
    if (store.submissions.findUnique("activeSlot", `${itemId}|1`)) throw refuse("alreadyRunning");

    const joinsNow = participant.joinedAt === null;
    const accepted = store.transaction(() => {
      const row = store.submissions.insert({
        id: store.nextId("sub"),
        itemId,
        status: "PENDING",
        activeSlot: 1,
        verdict: null,
        recognizedAnswer: null,
        comment: null,
        confidence: null,
        errorKind: null,
        errorNote: null,
        injectionSuspected: false,
        injectionNote: null,
        modelUsed: null,
        error: null,
        submittedAt: core.nowIso(),
        checkedAt: null,
      });
      photos.forEach((photo, order) => {
        const file = files.createFromUpload(photo, user.id);
        store.submissionPhotos.insert({ id: store.nextId("subp"), submissionId: row.id, fileId: file.id, order });
      });
      // A hand-in says «я в классе» too, in case the tab's own request did not arrive.
      lessons.markPresence(user.id, lesson.id);
      if (store.participants.get(participant.id)?.attendance === "UNKNOWN") store.participants.update(participant.id, { attendance: "PRESENT" });
      return row;
    });

    // The slots are taken last, when the solution is stored: without them it is accepted all the same. Without the AI they are not touched.
    const checked = aiCheck && aiCheckOf(user.id) && takeAiSlots(user);
    let submission = accepted;
    if (checked) {
      // The queue task carries the request language: the model writes its comment in it.
      const payload = { locale: core.locale() };
      jobs.schedule(JOBS.begin, accepted.id, MOCK_TIMINGS.checkBeginMs, payload);
      jobs.schedule(JOBS.finish, accepted.id, MOCK_TIMINGS.checkFinishMs, payload);
    } else {
      submission = acceptWithoutCheck(accepted.id);
    }
    // The first presence mark has announced this very activity already (one event, delivered after this call).
    if (!joinsNow) announce(scope);

    return { submission, number: number.number, checked };
  };

  return {
    aiCheckOf,
    acceptLessonItemSubmission,
    reopenResubmittedItem,
    wasMarkedAfterSubmission,
    wasMarkedNotSolved,
    failSubmission,
    dropLostChecks,
    toStudentDto(submission) {
      const item = q.item(submission.itemId);
      const number = q.number(item?.homeworkNumberId);
      // The reference answer was in the same request to the model: its text is compared with it before the student reads
      // it. The answer of a number that is credited is no secret any more.
      const references: ReferenceAnswer[] = number
        ? [{ number: number.number, answerLatex: number.answerLatex, solved: item?.result === "SOLVED" || item?.result === "PARTIAL" }]
        : [];
      const checkSkipped = isCheckSkipped(submission);
      const facing =
        submission.status === "DONE" && submission.verdict
          ? toStudentFacingResult(
              {
                number: number?.number ?? "",
                verdict: submission.verdict,
                recognizedAnswer: submission.recognizedAnswer,
                comment: submission.comment,
                injectionSuspected: submission.injectionSuspected,
                checkSkipped,
              },
              core.locale(),
              references,
            )
          : null;
      return {
        id: submission.id,
        itemId: submission.itemId,
        status: submission.status,
        verdict: facing?.verdict ?? null,
        comment: facing?.comment ?? null,
        errorCode: submission.status === "FAILED" ? classifySolutionCheckError(submission.error) : null,
        submittedAt: submission.submittedAt,
        checkedAt: submission.checkedAt,
        checkSkipped,
      };
    },
  };
}
