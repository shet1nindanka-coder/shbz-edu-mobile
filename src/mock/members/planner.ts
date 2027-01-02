/**
 * `TeacherPlannerApi` on the mock store — 05 — lessons, live board, homework drafts
 * (docs/spec/05-teacher-lessons-plans.md; 00 §2.10; 90-addendum-1 A.9; 90-addendum-2 A.2.2 – A.2.7;
 * 90-addendum-3 §9 item 4; 90-addendum-6 §5, §6.2, §6.4, §9).
 *
 * Order inside every method, like the site's route handlers: session and role → rate limit → ownership
 * (a missing or foreign lesson / draft / participant / item is a 404) → input validation → effect.
 * Three handlers of the site read the body BEFORE they look the row up, and so do these methods (the
 * errors of 05 §3.3, §3.8, §3.13 are listed in handler order): `scheduleLesson` (400 `invalidStartsAt` / `startsAtInPast`
 * before the 404), `setItemResult` (400 `invalidResult` before the 404) and `createHomeworkPlan`
 * (400 `topicAndDeadlineRequired` → the student checks).
 *
 * Students are shared (92 R1): any teacher sees every participant. Lessons and drafts are the caller's own
 * resources — `lessonLedBy` (primary or co-leader) for a TEACHER, everything for a DEVELOPER.
 *
 * AI plan generation is deferred work: `createLesson`, `createHomeworkPlan` and `regenerateParticipant`
 * schedule one `planGeneration` job per participant (5 / 6 / 7 s by the participant's index in name order);
 * the handler registered below turns a pending participant into a ready or a failed one.
 */
import type { TeacherPlannerApi } from "@/api/client";
import type { ApiError } from "@/api/errors";
import type {
  ComposeBoardTopic,
  CreatePlanOutcome,
  HomeworkNumberStatus,
  HomeworkPlanItem,
  HomeworkPlanListItem,
  HomeworkPlanParams,
  HomeworkPlanParticipant,
  IssueResult,
  Lesson,
  LessonBoardItem,
  LessonBoardParticipant,
  LessonItemResult,
  LessonKind,
  LessonLeader,
  LessonListItem,
  LessonManageAccess,
  LessonParticipant,
  LessonPlanParams,
  Locale,
  ParticipantPlanParams,
  PlanErrorCode,
  ScheduleLessonDto,
} from "@/api/types";
import { AI_QUEUES, ATTENDANCE_STATUSES, LESSON_ITEM_RESULTS, LIMITS, aiBudgetLimit } from "@/api/types";
import { teacherPlanDailyLimit } from "@/domain/ai-personal-limits";
import { estimateModelCostRub } from "@/domain/ai-pricing";
import { homeworkDraftAutoTitle, lessonAutoTitle } from "@/domain/auto-title";
import { calendarWeeks, drawnSpan } from "@/domain/calendar-weeks";
import { planHomeworkEdit } from "@/domain/homework-edit";
import { daysUntil, normalizeHomeworkParams } from "@/domain/homework-plan";
import { homeworkPlanList } from "@/domain/homework-plan-list";
import { isCountedAsSolved } from "@/domain/homework-solved";
import { pickMainTopicId } from "@/domain/homework-topics";
import { seatsExceedCall } from "@/domain/lesson-call";
import {
  collectAvailableNumbers,
  editSummary,
  isGapCandidate,
  keepUnseenNumbers,
  LESSON_TOPIC_HEAD,
  normalizePlanParams,
  normalizeSpeed,
  planLessonItemsUpdate,
  plannedItemEffect,
  trimToTopicHeads,
  type AvailableNumber,
  type LessonPlanContextTopics,
} from "@/domain/lesson-plan";
import { editedAfterPlan, lessonNumberMarks, withManualEdit } from "@/domain/lesson-board-notes";
import { joinCounts } from "@/domain/join-counts";
import { lessonScheduleNotice } from "@/domain/lesson-schedule-notice";
import { lessonLeaderIds } from "@/domain/lesson-leaders";
import { parseLessonListShow } from "@/domain/lesson-list";
import { isCheckSkipped, UNMARKED_SUBMISSION_MS } from "@/domain/lesson-live";
import { parseFutureStartsAt } from "@/domain/lesson-starts-at";
import { canRescheduleLesson, deriveLessonStatus, deriveScheduledLessonStatus, lessonOpensAt } from "@/domain/lesson-status";
import { compareHomeworkNumbers } from "@/domain/numbers";
import { leaderNamesExceptViewer, normalizeCapacity, OPEN_LESSON_DEFAULT_CAPACITY, resolveLeadState, seatsLeft } from "@/domain/open-lesson";
import { planErrorValue, planSelectionCounts } from "@/domain/plan-error";
import { planItemsOverLimit } from "@/domain/plan-items-limit";
import { isPlanRunning } from "@/domain/plan-state";
import { clippedText, isStorableDate } from "@/domain/storable";
import { countByDay, daySpan, parseScheduleAddress, type TimeSpan } from "@/domain/schedule-address";
import { matchesUserSearch, nextStudentListShow, parseStudentListParams, resolveStudentListScope } from "@/domain/student-list";
import { DEVICE_ZONE, nextZonedMidnight, zonedDayKey, zonedDayStart } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";
import { format } from "@/lib/i18n/format";

import type { MockContext } from "../context";
import type { ForcedError } from "../controls";
import { interpretSetEdit, namesEditAction, problemCountIn, topicsMeantIn } from "../rules/homework-edit";
import { lessonLiveSignature } from "../rules/lesson-signature";
import { compositeId, type MockJob, type MockPlanScript, type MockUser } from "../store/schema";

const PLAN_JOB = "planGeneration";
/** A repeated request inside this window while the plan is still pending is the same request (the site's `PLAN_IN_FLIGHT_MS`). */
const PLAN_IN_FLIGHT_MS = 3 * 60_000;
/** The site's `MAX_APPEND_PLAN_ITEMS` / `MAX_PARTICIPANT_PLAN_TOPICS` (lib/lesson-plan.ts). */
const MAX_APPEND_PLAN_ITEMS = 10;
const MAX_PARTICIPANT_PLAN_TOPICS = 20;
/** The schedule window of the site (`getScheduleLessons`): 45 days back (≤ 150 newest), upcoming ≤ 300. */
const SCHEDULE_PAST_WINDOW_MS = 45 * 24 * 60 * 60_000;
const SCHEDULE_MAX_PAST_LESSONS = 150;
const SCHEDULE_MAX_UPCOMING_LESSONS = 300;
/** Every lesson of one day of the developer's calendar (the site's `SCHEDULE_MAX_DAY_LESSONS`). */
const SCHEDULE_MAX_DAY_LESSONS = 1000;
const PLAN_BUDGET = "api:ai-plans:global";
/** Attendance marks of one participant by one leader within this window are one journal row (the site's route constant). */
const ATTENDANCE_MERGE_WINDOW_MS = 2 * 60_000;
const HANDOUT_METHOD = "planner.getHandoutUrl";

/** Minutes the mocked model gives a number that has no estimate in the bank. */
const DEFAULT_ITEM_MINUTES = 8;
/** Size of the extra part the mocked model proposes (the cap `max(2, ceil(lessonPlanMaxItems / 2))` still applies). */
const MOCK_EXTRA_ITEMS = 2;

/**
 * Texts "written by the model" (`planSummary`, item `comment`). They are stored data in the language of the
 * teacher who started the generation, not interface copy — hence constants here, not dictionary strings.
 */
const MODEL_TEXTS: Record<Locale, { lesson: PlanTexts; homework: PlanTexts; gapComment: string; append: string; edit: { summary: string; removed: string; added: string } }> = {
  ru: {
    lesson: {
      mixed: "Сначала возвращаемся к номерам, которые раньше не получились, затем идём по новым в порядке задачника.",
      gapsOnly: "Закрываем пробелы: только номера, которые раньше не получились.",
      newOnly: "Новые номера по порядку задачника: от коротких к более длинным.",
    },
    homework: {
      mixed: "Дома добиваем номера, которые не получились, и закрепляем новые по теме.",
      gapsOnly: "Дома возвращаемся к номерам темы, которые раньше не получились.",
      newOnly: "Новые номера темы по порядку — объём рассчитан на время до срока.",
    },
    gapComment: "Пробел: номер уже разбирали, но он не получился.",
    append: "Дописали номера к набору: сначала пробелы, затем новые по порядку задачника.",
    edit: { summary: "Набор поправлен по просьбе: {counts}.", removed: "убрано {n}", added: "добавлено {n}" },
  },
  en: {
    lesson: {
      mixed: "We first return to the problems that did not work out earlier, then move on to new ones in book order.",
      gapsOnly: "Closing gaps: only the problems that did not work out earlier.",
      newOnly: "New problems in book order: from short ones to longer ones.",
    },
    homework: {
      mixed: "At home we finish the problems that did not work out and reinforce new ones of the topic.",
      gapsOnly: "At home we return to the problems of the topic that did not work out earlier.",
      newOnly: "New problems of the topic in order — the volume fits the time until the deadline.",
    },
    gapComment: "Gap: the problem was already covered but did not work out.",
    append: "Added problems to the set: gaps first, then new ones in book order.",
    edit: { summary: "The set was changed on request: {counts}.", removed: "removed {n}", added: "added {n}" },
  },
};

/** «Набор поправлен по просьбе: убрано 1, добавлено 2.» — what was not done is not said (`joinCounts`, 98 O2). */
function editCounts(locale: Locale, removed: number, added: number): string {
  const texts = MODEL_TEXTS[locale].edit;
  return format(texts.summary, { counts: joinCounts([[removed, texts.removed], [added, texts.added]]) });
}

type PlanTexts = { mixed: string; gapsOnly: string; newOnly: string };

type PlannedItem = { homeworkNumberId: string; reason: "NEW" | "GAP"; minutes: number | null; comment: string | null };
/**
 * A finished generation. `replace` (default) swaps the untouched rows of the set for the new ones; `append` adds
 * after the set («Дописать»); `edit` removes `removeItemIds` and adds the new rows («Изменить по просьбе»).
 */
type PlanDraft = { main: PlannedItem[]; extra: PlannedItem[]; summary: string | null; mode?: "replace" | "append" | "edit"; removeItemIds?: string[] };

/** What one generation ends with: a set, or a stored plan error (`modelCalled` — the "model" answered or timed out). */
/** Stage 1 of the site's generation (the cheap shortlist call): how many candidates went in and came out. */
type ShortlistStage = { pool: number; picked: number };

type GenerationOutcome =
  | { kind: "plan"; plan: PlanDraft; candidates: number; shortlist?: ShortlistStage }
  | { kind: "error"; code: PlanErrorCode; modelCalled: boolean; candidates: number };

type PlanJobPayload = { locale?: unknown; actorId?: unknown };

const byCreatedDesc = (left: { createdAt: string; id: string }, right: { createdAt: string; id: string }) =>
  right.createdAt.localeCompare(left.createdAt) || left.id.localeCompare(right.id);

const byName = (left: { name: string }, right: { name: string }) => left.name.localeCompare(right.name, "ru");

/** The site's `normalizeAppendCount`: an integer 1..10 (a fraction floors, more is the cap), else null. */
function normalizeAppendCount(raw: unknown): number | null {
  const value = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : Number.NaN;
  if (!Number.isFinite(value) || value < 1) return null;
  return Math.min(MAX_APPEND_PLAN_ITEMS, Math.floor(value));
}

/**
 * The site's `normalizeParticipantPlanParams` (lib/lesson-plan.ts): the personal params of a participant from a
 * request body or the stored row. null = no params (not an object) — the lesson's params stay. An edit without
 * the request itself stays an ordinary pick.
 */
function normalizeParticipantParams(raw: unknown): ParticipantPlanParams | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const record = raw as { topicIds?: unknown; teacherNote?: unknown; addCount?: unknown; edit?: unknown };
  const topicIds = Array.isArray(record.topicIds)
    ? Array.from(
        new Set(
          record.topicIds
            .filter((value): value is string => typeof value === "string")
            .map((value) => value.trim())
            .filter(Boolean),
        ),
      ).slice(0, MAX_PARTICIPANT_PLAN_TOPICS)
    : [];
  const teacherNote = clippedText(record.teacherNote, LIMITS.maxTeacherNoteLength);
  if (record.edit === true && teacherNote) return { topicIds, teacherNote, edit: true };
  const addCount = normalizeAppendCount(record.addCount);
  return addCount === null ? { topicIds, teacherNote } : { topicIds, teacherNote, addCount };
}

/**
 * The stored params of a lesson or a homework draft with this participant's set marked as edited by hand now (the
 * site's `withManualEdit`); a row stored without params gets the minimal ones of a lesson.
 */
function paramsWithManualEdit(lesson: Lesson, participantId: string, at: string): LessonPlanParams | HomeworkPlanParams {
  const base: LessonPlanParams | HomeworkPlanParams = lesson.planParams ?? {
    title: lesson.title,
    durationMinutes: lesson.durationMinutes,
    topicIds: [],
    teacherNote: "",
  };
  const edits = withManualEdit(base, participantId, new Date(at)).manualEdits;
  const manualEdits: Record<string, string> = {};
  if (edits && typeof edits === "object") {
    for (const [id, value] of Object.entries(edits)) if (typeof value === "string") manualEdits[id] = value;
  }
  return { ...base, manualEdits };
}

/** Six-digit codes of numbers named in a request («убери 283005, добавь 283010») — the site's `extractNamedNumbers`, mocked. */
function namedNumberLabels(text: string): string[] {
  return Array.from(new Set(text.match(/(?<!\d)\d{6}(?!\d)/g) ?? []));
}

export function createPlanner(ctx: MockContext): TeacherPlannerApi {
  const { store, errors, auth, q, limits } = ctx;

  // ───────────────────────────── availability, ownership ─────────────────────────────

  // SPEC-GAP: the site's `aiAvailable` also requires a configured model (`getAiCheckConfig`); the mock has no
  // such setting — the model counts as configured, so the two switches decide alone.
  const plannerAvailable = (kind: LessonKind): boolean => {
    const settings = ctx.settings();
    return settings.aiEnabled && (kind === "HOMEWORK" ? settings.homeworkPlanEnabled : settings.lessonPlanEnabled);
  };

  /** `lessonLedBy`: a TEACHER owns the lessons he leads or co-leads; a DEVELOPER owns every lesson. */
  const leads = (viewer: MockUser, lesson: Lesson): boolean => viewer.role === "DEVELOPER" || q.isLessonLedBy(lesson, viewer.id);

  const ownedLessons = (viewer: MockUser, kind: LessonKind): Lesson[] =>
    viewer.role === "DEVELOPER" ? store.lessons.filter((lesson) => lesson.kind === kind).sort(byCreatedDesc) : q.lessonsOfTeacher(viewer.id, kind);

  /** The participant of an owned lesson / draft, else `404 participantNotFound`. */
  const guardParticipant = (viewer: MockUser, lessonOrPlanId: string, participantId: string) => ctx.guard.participant(viewer, lessonOrPlanId, participantId);

  const studentName = (studentId: string): string => q.user(studentId)?.name ?? "";

  // ───────────────────────────── projections ─────────────────────────────

  /**
   * The colour of a number as it was BEFORE the lesson: one set after the lesson had opened is not «before» it — a
   * «не решил» may have been taken off by a resubmission while the number stayed red (95-sync-lessons §3.5 rule 8).
   */
  const colourBeforeLesson = (lesson: Lesson, row: { status: HomeworkNumberStatus | null; statusChangedAt: string | null } | undefined): HomeworkNumberStatus | null => {
    if (!row) return null;
    const setInLesson = lesson.startsAt !== null && row.statusChangedAt !== null && new Date(row.statusChangedAt).getTime() >= lessonOpensAt(lesson.startsAt).getTime();
    return setInLesson ? null : row.status;
  };

  /** The set of a participant as the lesson board shows it. Touches in-flight submissions: their timers start at the first read. */
  const boardItems = (
    lesson: Lesson,
    participant: LessonParticipant,
    until: Record<string, string> = q.activeHomeworkUntil(participant.studentId),
  ): LessonBoardItem[] => {
    const colours = new Map(q.statusesOfStudent(participant.studentId).map((row) => [row.homeworkNumberId, row] as const));
    const items: LessonBoardItem[] = [];
    for (const item of q.items(participant.id)) {
      const number = q.number(item.homeworkNumberId);
      if (!number) continue;
      const latest = q.latestSubmission(item.id);
      if (latest && (latest.status === "PENDING" || latest.status === "CHECKING")) ctx.jobs.touch(latest.id);
      items.push({
        id: item.id,
        homeworkNumberId: number.id,
        number: number.number,
        conditionLatex: number.conditionLatex,
        answerLatex: number.answerLatex,
        reason: item.reason,
        minutes: item.minutes,
        comment: item.comment,
        isExtra: item.isExtra,
        result: item.result,
        createdAt: item.createdAt,
        // A mark changes the colour of the number at once, so the time of the colour is the time of the mark
        // («не успел» does not touch the colour).
        markedAt: item.result && item.result !== "SKIPPED" ? (colours.get(number.id)?.statusChangedAt ?? null) : null,
        topicTitle: q.topic(number.topicId)?.title ?? "",
        studentStatus: colourBeforeLesson(lesson, colours.get(number.id)),
        inHomeworkUntil: until[number.id] ?? null,
        submission: latest
          ? {
              status: latest.status,
              verdict: latest.verdict,
              submittedAt: latest.submittedAt,
              checkedAt: latest.checkedAt,
              // Teacher-only marks; `errorKind` stays on the server.
              injectionSuspected: latest.injectionSuspected,
              injectionNote: latest.injectionNote,
              photoFileIds: q.submissionPhotos(latest.id).map((photo) => photo.fileId),
              recognizedAnswer: latest.recognizedAnswer,
              aiComment: latest.comment,
              confidence: latest.confidence,
              errorNote: latest.errorNote,
              checkSkipped: isCheckSkipped(latest),
            }
          : null,
      });
    }
    return items;
  };

  /** Without a consent a pick goes by the wish of the teacher alone: the forms say so over the field (100 R20, R23). */
  const aiByNoteOnly = (studentId: string): boolean => !ctx.ai.hasConsent(studentId);

  /** Starts the timer of a seeded pending generation the first time the participant is returned to a client. */
  const touchPending = (participant: LessonParticipant): void => {
    if (q.isPlanPending(participant)) ctx.jobs.touch(participant.id);
  };

  const boardParticipant = (lesson: Lesson, participant: LessonParticipant): LessonBoardParticipant => {
    touchPending(participant);
    const inHomeworkUntil = q.activeHomeworkUntil(participant.studentId);
    return {
      id: participant.id,
      studentId: participant.studentId,
      studentName: studentName(participant.studentId),
      speed: participant.speed,
      planSummary: participant.planSummary,
      planGeneratedAt: participant.planGeneratedAt,
      planError: participant.planError,
      createdAt: participant.createdAt,
      planRequestedAt: participant.updatedAt,
      joinedAt: participant.joinedAt,
      attendance: participant.attendance,
      items: boardItems(lesson, participant, inHomeworkUntil),
      editedAfterPlan: editedAfterPlan(lesson.planParams, participant),
      inHomeworkUntil,
      aiByNoteOnly: aiByNoteOnly(participant.studentId),
    };
  };

  /** Primary first, then co-leaders by join order, deduplicated (every role). */
  const leadersOf = (lesson: Lesson): LessonLeader[] =>
    q.leaderIds(lesson).flatMap((id) => {
      const leader = q.user(id);
      return leader ? [{ id: leader.id, name: leader.name }] : [];
    });

  /**
   * What the one lesson menu may offer the viewer (99 §6.3) — the same answer for the list, both schedules and the board. `leave`
   * follows `releaseLessonLead` itself: whoever leads an open lesson may refuse it before the start by schedule (99 R9).
   */
  const manageAccessOf = (viewer: MockUser, lesson: Lesson): LessonManageAccess => ({
    // Only the primary leader (or a DEVELOPER) deletes a lesson (93-sync-lessons §3.5 rule 9).
    canDelete: viewer.role === "DEVELOPER" || lesson.teacherId === viewer.id,
    leave:
      viewer.role === "TEACHER" && lesson.isOpen && q.isLessonLedBy(lesson, viewer.id)
        ? deriveScheduledLessonStatus(lesson, ctx.now()) === "PLANNED"
          ? "can"
          : "late"
        : null,
    primaryName: q.user(lesson.teacherId)?.name ?? null,
    hasNumbers: store.participants.by("lessonId", lesson.id).some((participant) => store.lessonItems.by("participantId", participant.id).length > 0),
  });

  /** Until when the PDF of the closed whiteboard is kept — with `manageAccessOf` the menu's other half, one rule for the three DTOs. */
  const boardPdfUntilOf = (lesson: Lesson): string | null => (q.lessonStatus(lesson) === "FINISHED" ? ctx.board.pdfUntil(lesson.id) : null);

  const toListItem = (viewer: MockUser, lesson: Lesson): LessonListItem => {
    const participants = q.participants(lesson.id);
    const counts = planSelectionCounts(participants);
    return {
      id: lesson.id,
      ...ctx.titles.naming(lesson),
      status: q.lessonStatus(lesson),
      durationMinutes: lesson.durationMinutes,
      createdAt: lesson.createdAt,
      startsAt: lesson.startsAt,
      soloStudentName: !lesson.isOpen && participants.length === 1 ? studentName(participants[0]!.studentId) : null,
      isOpen: lesson.isOpen,
      hasTeacher: lesson.teacherId !== null,
      leaders: leadersOf(lesson),
      participantsCount: participants.length,
      readyCount: counts.readyCount,
      failedCount: counts.failedCount,
      pendingCount: counts.pendingCount,
      manage: manageAccessOf(viewer, lesson),
      boardPdfUntil: boardPdfUntilOf(lesson),
    };
  };

  // ───────────────────────────── create: students, budget, queue ─────────────────────────────

  /** Students of a new lesson / draft: the requested ids that are students (unknown ids are dropped silently). */
  const resolveStudents = (studentIdsRaw: unknown): string[] => ctx.validate.ids(studentIdsRaw).filter((id) => q.student(id) !== undefined);

  /**
   * `reservePlanGenerations` (90-addendum-3 §3, 95-sync-lessons §3.5 rule 15): the queue first — the common one and the
   * teacher's own places in it — then his personal daily share, then the school-wide daily budget; all or nothing, a
   * refused amount is given back, so a smaller request may still fit. A developer has no personal share.
   */
  const reservePlanGenerations = (count: number, requester: MockUser): { code: "queueFull" | "budgetExhausted"; resetAt: number | null } | null => {
    if (count <= 0) return null;
    const queued = store.jobs.filter((job) => job.kind === PLAN_JOB);
    const ownQueued = queued.filter((job) => (job.payload as PlanJobPayload | undefined)?.actorId === requester.id).length;
    if (
      ctx.switches.current().planQueueFull ||
      queued.length + count > AI_QUEUES.planQueueMax ||
      (requester.role === "TEACHER" && ownQueued + count > AI_QUEUES.planQueueMaxPerTeacher)
    ) {
      ctx.audit.aiRefused("plans", "queueFull", auth.currentUser(), { count });
      return { code: "queueFull", resetAt: null };
    }
    if (limits.takeTeacherPlanSlots(requester.id, count) === "limit") {
      ctx.audit.aiRefused("plans", "budgetExhausted", auth.currentUser(), {
        count,
        limit: teacherPlanDailyLimit(aiBudgetLimit(PLAN_BUDGET, ctx.settings())),
        personal: true,
      });
      return { code: "budgetExhausted", resetAt: null };
    }
    const result = limits.consumeBudget(PLAN_BUDGET, count);
    if (result.allowed) return null;
    limits.releaseBudget(PLAN_BUDGET, count);
    limits.releaseTeacherPlanSlots(requester.id, count);
    ctx.audit.aiRefused("plans", "budgetExhausted", auth.currentUser(), { count, limit: aiBudgetLimit(PLAN_BUDGET, ctx.settings()) });
    return { code: "budgetExhausted", resetAt: result.resetAt };
  };

  /** Queues one generation per participant; the delay follows the participant's index in the lesson's name order. */
  const enqueuePlans = (lessonId: string, participantIds: readonly string[], requester: MockUser): void => {
    const nameOrder = q.participants(lessonId).map((participant) => participant.id);
    for (const participantId of participantIds) {
      // A re-queued participant gets a fresh generation: the seeded script described the first one only.
      ctx.jobs.cancel(participantId, PLAN_JOB);
      store.planScripts.delete(participantId);
      ctx.jobs.schedule(PLAN_JOB, participantId, ctx.timings.planGenerationMs(nameOrder.indexOf(participantId)), {
        locale: ctx.locale(),
        actorId: requester.id,
      });
    }
  };

  /** What happens to the participants right after a lesson / draft row was created (05 §3.1 step 10). */
  const startPlans = (lesson: Lesson, participantIds: readonly string[], requester: MockUser): Exclude<CreatePlanOutcome, "skipped"> => {
    const fail = (code: PlanErrorCode): void => {
      const now = ctx.nowIso();
      for (const participantId of participantIds) store.participants.update(participantId, { planError: planErrorValue(code), updatedAt: now });
    };
    if (!plannerAvailable(lesson.kind)) {
      fail("unavailable");
      return "unavailable";
    }
    const refused = reservePlanGenerations(participantIds.length, requester);
    if (refused) {
      // The row exists all the same: the refusal lands on every participant, the board offers "Retry".
      fail(refused.code);
      return refused.code;
    }
    enqueuePlans(lesson.id, participantIds, requester);
    return "queued";
  };

  const insertParticipant = (lessonId: string, studentId: string, patch: Partial<LessonParticipant>): LessonParticipant => {
    const now = ctx.nowIso();
    return store.participants.insert({
      id: store.nextId("lp"),
      lessonId,
      studentId,
      attendance: "UNKNOWN",
      speed: null,
      planParams: null,
      issuedAssignmentId: null,
      issuedAt: null,
      planSummary: null,
      planGeneratedAt: null,
      planError: null,
      joinedAt: null,
      queueOrder: null,
      helpedAt: null,
      callRemovedAt: null,
      createdAt: now,
      updatedAt: now,
      ...patch,
    });
  };

  /** Deletes a lesson / draft; submission photo files go through `ctx.files` so the device layer forgets them too. */
  const removeLesson = (lessonId: string): void => {
    const fileIds = new Set<string>();
    store.transaction(() => {
      for (const participant of store.participants.by("lessonId", lessonId)) {
        for (const item of store.lessonItems.by("participantId", participant.id)) {
          for (const submission of store.submissions.by("itemId", item.id)) {
            for (const photo of store.submissionPhotos.by("submissionId", submission.id)) {
              fileIds.add(photo.fileId);
              store.submissionPhotos.delete(photo.id);
            }
          }
        }
      }
      ctx.cascade.deleteLesson(lessonId);
    });
    for (const fileId of fileIds) ctx.files.removeIfUnreferenced(fileId);
  };

  // ───────────────────────────── the mocked plan generator (05 §4.3) ─────────────────────────────

  /**
   * Candidate facts of one student — the site's `getLessonPlanContext`, without ranking. What a set does to a number is
   * `plannedItemEffect`: an issued draft holds nothing (the homework itself does), and the untouched numbers of the set
   * this very pick replaces (`replacingParticipantId`) are free — or «Подобрать заново» would skip its own set.
   */
  const planContext = (studentId: string, replacingParticipantId: string | null): LessonPlanContextTopics => {
    const now = ctx.now();
    const excluded = new Set<string>();
    const attempted = new Set<string>();
    for (const participant of store.participants.by("studentId", studentId)) {
      const lesson = q.lesson(participant.lessonId);
      if (!lesson) continue;
      for (const item of store.lessonItems.by("participantId", participant.id)) {
        const effect = plannedItemEffect(
          {
            participantId: participant.id,
            result: item.result,
            submitted: store.submissions.by("itemId", item.id).length > 0,
            lessonKind: lesson.kind,
            issued: participant.issuedAssignmentId !== null,
            longAgo: lesson.startsAt !== null && now - new Date(lesson.startsAt).getTime() > UNMARKED_SUBMISSION_MS,
          },
          replacingParticipantId,
        );
        if (effect === "attempted") attempted.add(item.homeworkNumberId);
        else if (effect === "excluded") excluded.add(item.homeworkNumberId);
      }
    }
    // The same number in several sets: exclusion wins over the gap flag.
    for (const id of [...attempted]) if (excluded.has(id)) attempted.delete(id);

    const assigned = new Set<string>();
    for (const assignment of store.homeworks.by("studentId", studentId)) {
      const active = assignment.deadlineAt === null || new Date(assignment.deadlineAt).getTime() >= now;
      for (const link of store.homeworkNumbers.by("assignmentId", assignment.id)) {
        assigned.add(link.homeworkNumberId);
        if (active) excluded.add(link.homeworkNumberId);
      }
    }

    const statuses = new Map(q.statusesOfStudent(studentId).map((row) => [row.homeworkNumberId, row] as const));
    for (const row of statuses.values()) {
      if (row.status === "GREEN" || row.status === "YELLOW") excluded.add(row.homeworkNumberId);
    }

    return {
      topics: q.topicsOrdered().map((topic) => ({
        id: topic.id,
        title: topic.title,
        displayOrder: topic.displayOrder,
        numbers: q.numbersOfTopic(topic.id).map((number) => {
          const row = statuses.get(number.id);
          return {
            id: number.id,
            number: number.number,
            displayOrder: number.displayOrder,
            estimatedMinutes: number.estimatedMinutes,
            conditionLatex: number.conditionLatex,
            status: row?.status ?? null,
            note: row?.note ?? null,
            deadlineAt: row?.deadlineAt ? new Date(row.deadlineAt) : null,
            statusChangedAt: row?.statusChangedAt ? new Date(row.statusChangedAt) : null,
            assignedBefore: assigned.has(number.id),
            attemptedInLesson: attempted.has(number.id),
          };
        }),
      })),
      excludedNumberIds: [...excluded],
    };
  };

  /**
   * What a pick knows about the student (the site's `plannerStudent`, 100 §4.2): without a consent not a word — no speed, no marks, no history. The
   * marks are wiped from the candidates BEFORE anything is chosen by them, so the set shows no gap of his; what he has solved the site has
   * taken out by itself. Read when the job runs, not when it was asked for.
   */
  const knownAbout = (participant: LessonParticipant) => {
    const consented = ctx.ai.hasConsent(participant.studentId);
    return {
      consented,
      speed: consented ? normalizeSpeed(participant.speed ?? q.profile(participant.studentId)?.speed) : null,
      candidates: (list: AvailableNumber[]): AvailableNumber[] =>
        consented
          ? list
          : list.map((candidate) => ({ ...candidate, status: null, statusChangedAt: null, deadlineAt: null, assignedBefore: false, attemptedInLesson: false })),
    };
  };

  /** The outcome of an edit in words; `kept` — what was asked to go and stays: the student has worked on it. */
  const editOutcome = (locale: Locale, consented: boolean, removed: number, added: number, kept: readonly string[]): string | null => {
    const dict = getDictionary(locale);
    const numbers = kept.flatMap((id) => q.number(id)?.number ?? []);
    return editSummary(editCounts(locale, removed, added), { consented, kept: numbers }, { keptWorked: dict.planner.common.keptWorked, numberSign: dict.common.numberSign });
  };

  /** Minutes of one number for a student: the bank estimate (or 8) scaled by the speed 1..10 (5 = as is). */
  const minutesFor = (estimatedMinutes: number | null, speed: number | null): number => {
    const base = estimatedMinutes ?? DEFAULT_ITEM_MINUTES;
    return Math.min(240, Math.max(1, Math.round(base * (1.5 - 0.1 * (speed ?? 5)))));
  };

  /**
   * The mocked model: gaps first, then new numbers in book order, until the time budget is filled.
   * Deterministic — the same store gives the same set.
   */
  const composePlan = (
    candidates: AvailableNumber[],
    options: { budgetMinutes: number; maxMain: number; maxExtra: number; speed: number | null; texts: PlanTexts; gapComment: string | null },
  ): PlanDraft => {
    const now = ctx.nowDate();
    const gaps = candidates.filter((candidate) => isGapCandidate(candidate, now));
    const fresh = candidates.filter((candidate) => !isGapCandidate(candidate, now));
    const ordered = [...gaps, ...fresh];
    const toItem = (candidate: AvailableNumber): PlannedItem => {
      const gap = isGapCandidate(candidate, now);
      return {
        homeworkNumberId: candidate.id,
        reason: gap ? "GAP" : "NEW",
        minutes: minutesFor(candidate.estimatedMinutes, options.speed),
        comment: gap && options.gapComment ? clippedText(options.gapComment, LIMITS.aiItemCommentMaxLength) : null,
      };
    };

    const main: PlannedItem[] = [];
    let total = 0;
    for (const candidate of ordered) {
      if (main.length >= options.maxMain) break;
      const item = toItem(candidate);
      // At least one number, then as many as fit into the budget.
      if (main.length > 0 && total + (item.minutes ?? 0) > options.budgetMinutes) break;
      main.push(item);
      total += item.minutes ?? 0;
    }
    const extra = ordered.slice(main.length, main.length + options.maxExtra).map(toItem);

    const picked = [...main, ...extra];
    const hasGaps = picked.some((item) => item.reason === "GAP");
    const hasNew = picked.some((item) => item.reason === "NEW");
    const summary = hasGaps && hasNew ? options.texts.mixed : hasGaps ? options.texts.gapsOnly : options.texts.newOnly;
    return { main, extra, summary: clippedText(summary, LIMITS.aiPlanSummaryMaxLength) };
  };

  /** A seeded scripted outcome (`store.planScripts`) as a plan: exactly the listed numbers, in order. */
  const scriptedPlan = (script: Extract<MockPlanScript["outcome"], { kind: "items" }>, participant: LessonParticipant, gapComment: string | null): PlanDraft => {
    const { consented, speed } = knownAbout(participant);
    const statuses = q.statusMap(participant.studentId);
    const toItem = (homeworkNumberId: string): PlannedItem => {
      const gap = consented && statuses.get(homeworkNumberId) === "RED";
      return {
        homeworkNumberId,
        reason: gap ? "GAP" : "NEW",
        minutes: minutesFor(q.number(homeworkNumberId)?.estimatedMinutes ?? null, speed),
        comment: gap ? gapComment : null,
      };
    };
    return { main: script.mainNumberIds.map(toItem), extra: script.extraNumberIds.map(toItem), summary: script.summary };
  };

  /**
   * The candidate stages of the site (lib/lesson-plan-generate.ts, lib/homework-plan-generate.ts): when there
   * are more numbers than `shortlistSize`, the far numbers of each topic are trimmed (`headPerTopic` per topic,
   * gaps always stay); a pool still larger than `shortlistSize` goes through the shortlist call first, which
   * keeps at most `shortlistSize` candidates for the plan call. The mocked shortlist keeps the gaps first.
   */
  const stageCandidates = (
    available: AvailableNumber[],
    shortlistSize: number,
    headPerTopic: number,
  ): { candidates: AvailableNumber[]; shortlist?: ShortlistStage } => {
    const now = ctx.nowDate();
    const pool = available.length > shortlistSize ? trimToTopicHeads(available, headPerTopic, now) : available;
    if (pool.length <= shortlistSize) return { candidates: pool };
    const ordered = [...pool.filter((candidate) => isGapCandidate(candidate, now)), ...pool.filter((candidate) => !isGapCandidate(candidate, now))];
    const candidates = ordered.slice(0, shortlistSize);
    return { candidates, shortlist: { pool: pool.length, picked: candidates.length } };
  };

  const generateLessonPlan = (lesson: Lesson, participant: LessonParticipant, locale: Locale): GenerationOutcome => {
    // `planParams` may be null or lack fields (old rows): the readers are defensive, like the site's.
    const raw = (lesson.planParams ?? {}) as { title?: unknown; durationMinutes?: unknown; topicIds?: unknown; teacherNote?: unknown };
    // `mergeParticipantPlanParams`: the leader's comment for this student overrides the lesson's topics and comment.
    const personal = normalizeParticipantParams(participant.planParams);
    const merged = personal ? { ...raw, topicIds: personal.topicIds, teacherNote: personal.teacherNote } : raw;
    const params = normalizePlanParams({ ...merged, durationMinutes: raw.durationMinutes ?? lesson.durationMinutes });
    // Append and edit keep the set, so its numbers are taken; only a replacing pick may offer them again.
    const replacing = !personal?.edit && !personal?.addCount;
    const { speed, candidates: known } = knownAbout(participant);
    const available = known(collectAvailableNumbers(planContext(participant.studentId, replacing ? participant.id : null), { topicIds: lessonTopicIds(params) }));
    if (available.length === 0) return { kind: "error", code: "noCandidates", modelCalled: false, candidates: 0 };
    const { candidates, shortlist } = stageCandidates(available, ctx.settings().lessonPlanShortlistSize, LESSON_TOPIC_HEAD);
    const maxMain = ctx.settings().lessonPlanMaxItems;

    if (personal?.edit) return generateEdit(participant, personal.teacherNote, candidates, locale);
    if (personal?.addCount) {
      // Append: as many as asked, up to the cap of the set; nothing is removed.
      const room = Math.max(0, maxMain - q.items(participant.id).length);
      const plan = composePlan(candidates, {
        budgetMinutes: Number.POSITIVE_INFINITY,
        maxMain: Math.min(personal.addCount, room),
        maxExtra: 0,
        speed,
        texts: MODEL_TEXTS[locale].lesson,
        gapComment: MODEL_TEXTS[locale].gapComment,
      });
      if (plan.main.length === 0) return { kind: "error", code: "setFull", modelCalled: true, candidates: candidates.length };
      return { kind: "plan", plan: { ...plan, summary: MODEL_TEXTS[locale].append, mode: "append" }, candidates: candidates.length, shortlist };
    }

    // «4 задачи» in the comment is more important than the duration, as in a homework; it is about the main part.
    const asked = problemCountIn(params.teacherNote);
    const plan = composePlan(candidates, {
      budgetMinutes: asked ? Number.POSITIVE_INFINITY : params.durationMinutes,
      maxMain: Math.min(asked ?? maxMain, maxMain),
      maxExtra: Math.min(MOCK_EXTRA_ITEMS, Math.max(2, Math.ceil(maxMain / 2))),
      speed,
      texts: MODEL_TEXTS[locale].lesson,
      gapComment: MODEL_TEXTS[locale].gapComment,
    });
    return { kind: "plan", plan, candidates: candidates.length, shortlist };
  };

  /**
   * Topics of a lesson pick: explicit ones (old lessons), else the topics named in the comment (`topicsMeantIn`: «логарифмы,
   * 2 уровень» of the field's example), else every topic.
   */
  const lessonTopicIds = (params: { topicIds: string[]; teacherNote: string }): string[] => {
    const explicit = params.topicIds.filter((id) => q.topic(id) !== undefined);
    if (explicit.length > 0) return explicit;
    return params.teacherNote ? topicsMeantIn(params.teacherNote, q.topicsOrdered()).map((topic) => topic.id) : [];
  };

  /**
   * «Изменить по просьбе» of a lesson, mocked: what the request takes out and what it brings in is said by
   * `interpretSetEdit` — a code after «убери» never comes in, one after «добавь» never goes. Numbers go when they are
   * untouched (no submission, no result); every removed number without a named substitute is replaced by the next candidate,
   * unless the request is to leave less («всего 5 номеров»).
   * A request with codes and no verb («010205 слишком длинный»): the one of the set is replaced, one outside it comes in.
   * Nothing to change → `editNoChanges`.
   */
  const generateEdit = (participant: LessonParticipant, instruction: string, candidates: AvailableNumber[], locale: Locale): GenerationOutcome => {
    const { consented, speed } = knownAbout(participant);
    const items = q.items(participant.id);
    const inSet = new Set(items.map((item) => item.homeworkNumberId));
    const isUntouched = (item: (typeof items)[number]) => item.result === null && store.submissions.by("itemId", item.id).length === 0;
    const wish = interpretSetEdit(q, {
      instruction,
      current: [...inSet],
      studentId: participant.studentId,
      mainTopicId: pickMainTopicId([...inSet].flatMap((id) => q.number(id)?.topicId ?? [])),
      locked: new Set(items.filter((item) => !isUntouched(item)).map((item) => item.homeworkNumberId)),
    });
    const mentioned = namesEditAction(instruction) ? [] : namedNumberLabels(instruction).flatMap((label) => q.findNumberByLabel(label)?.id ?? []);
    const goes = new Set([...wish.remove, ...mentioned]);
    const asked = items.filter((item) => goes.has(item.homeworkNumberId));
    const removeItemIds = asked.filter(isUntouched).map((item) => item.id);
    const kept = asked.filter((item) => !isUntouched(item)).map((item) => item.homeworkNumberId);
    const named: PlannedItem[] = [...new Set([...wish.add, ...mentioned])]
      .filter((id) => !inSet.has(id))
      .map((id) => ({ homeworkNumberId: id, reason: "NEW", minutes: minutesFor(q.number(id)?.estimatedMinutes ?? null, speed), comment: null }));
    const comesInstead = wish.cut ? 0 : Math.max(0, removeItemIds.length - named.length);
    const fill = composePlan(
      candidates.filter((candidate) => !named.some((item) => item.homeworkNumberId === candidate.id)),
      { budgetMinutes: Number.POSITIVE_INFINITY, maxMain: comesInstead, maxExtra: 0, speed, texts: MODEL_TEXTS[locale].lesson, gapComment: MODEL_TEXTS[locale].gapComment },
    );
    const main = [...named, ...(comesInstead > 0 ? fill.main : [])];
    if (removeItemIds.length === 0 && main.length === 0) return { kind: "error", code: "editNoChanges", modelCalled: true, candidates: candidates.length };
    const summary = editOutcome(locale, consented, removeItemIds.length, main.length, kept);
    return { kind: "plan", plan: { main, extra: [], summary, mode: "edit", removeItemIds }, candidates: candidates.length };
  };

  /**
   * `resolveHomeworkTopicIds`, mocked without a model: explicit topics (old drafts) → topics named in the
   * comment (`topicsMeantIn`) → topics of the source lesson's sets → every topic.
   */
  const homeworkTopicIds = (params: { topicIds: string[]; teacherNote: string; sourceLessonId: string | null }): string[] => {
    const explicit = params.topicIds.filter((id) => q.topic(id) !== undefined);
    if (explicit.length > 0) return explicit;
    const topics = q.topicsOrdered();
    const named = params.teacherNote ? topicsMeantIn(params.teacherNote, topics) : [];
    if (named.length > 0) return named.map((topic) => topic.id);
    const source = q.lesson(params.sourceLessonId);
    if (source && source.kind === "LESSON") {
      const fromLesson = new Set<string>();
      for (const participant of q.participants(source.id)) {
        for (const item of q.items(participant.id)) {
          const topicId = q.number(item.homeworkNumberId)?.topicId;
          if (topicId) fromLesson.add(topicId);
        }
      }
      if (fromLesson.size > 0) return Array.from(fromLesson);
    }
    return topics.map((topic) => topic.id);
  };

  /**
   * «Изменить по просьбе» of a draft (the site's `editHomeworkDraft`): only what is asked goes and only what is asked
   * comes. Nothing is locked — the student has not seen the draft; a counted number is never added, the issue would
   * refuse it. Nothing changed → `editNoChanges`, the set stays.
   */
  const generateDraftEdit = (plan: Lesson, participant: LessonParticipant, instruction: string, locale: Locale): GenerationOutcome => {
    const items = q.items(participant.id);
    const wish = interpretSetEdit(q, {
      instruction,
      current: items.map((item) => item.homeworkNumberId),
      studentId: participant.studentId,
      mainTopicId: plan.topicId,
    });
    const statuses = q.statusMap(participant.studentId);
    const change = planHomeworkEdit({
      current: items.map((item) => ({ homeworkNumberId: item.homeworkNumberId, locked: false })),
      removeNumberIds: wish.remove,
      addNumberIds: wish.add,
      solvedNumberIds: new Set([...statuses].filter(([, status]) => isCountedAsSolved(status)).map(([id]) => id)),
      maxItems: ctx.settings().homeworkPlanMaxItems,
    });
    const candidates = items.length + wish.add.length;
    if (!change) return { kind: "error", code: "editNoChanges", modelCalled: true, candidates };
    const { consented, speed } = knownAbout(participant);
    const main = change.add.map(
      (homeworkNumberId): PlannedItem => ({
        homeworkNumberId,
        reason: consented && statuses.get(homeworkNumberId) === "RED" ? "GAP" : "NEW",
        minutes: minutesFor(q.number(homeworkNumberId)?.estimatedMinutes ?? null, speed),
        comment: null,
      }),
    );
    const removeItemIds = items.filter((item) => change.remove.includes(item.homeworkNumberId)).map((item) => item.id);
    const summary = editOutcome(locale, consented, removeItemIds.length, main.length, []);
    return { kind: "plan", plan: { main, extra: [], summary, mode: "edit", removeItemIds }, candidates };
  };

  const generateHomeworkPlan = (plan: Lesson, participant: LessonParticipant, locale: Locale): GenerationOutcome => {
    const raw = (plan.planParams ?? {}) as { topicId?: unknown; topicIds?: unknown };
    // A request from the draft's page («Изменить с ИИ», «Подобрать заново») is personal: it replaces the comment the draft
    // was created with, and the topic found by that comment — the new request may be about another one.
    const personal = normalizeParticipantParams(participant.planParams);
    const own = personal?.teacherNote
      ? { ...raw, topicId: "", topicIds: personal.topicIds, teacherNote: personal.teacherNote }
      : // Without a new request the pick stays with the topic the draft has got meanwhile.
        { ...raw, topicId: raw.topicId ?? plan.topicId };
    // The deadline is always the column `Lesson.deadlineAt`; the copy inside `planParams` was made at creation.
    const params = normalizeHomeworkParams({ ...own, deadlineAt: plan.deadlineAt ?? "" }, ctx.nowDate());
    if (!params) return { kind: "error", code: "homeworkParams", modelCalled: false, candidates: 0 };
    if (personal?.edit && q.items(participant.id).length > 0) return generateDraftEdit(plan, participant, personal.teacherNote, locale);

    const { speed, candidates: known } = knownAbout(participant);
    const available = known(collectAvailableNumbers(planContext(participant.studentId, participant.id), { topicIds: homeworkTopicIds(params) }));
    if (available.length === 0) return { kind: "error", code: "homeworkNoCandidates", modelCalled: false, candidates: 0 };
    // The site trims a homework pool with the shortlist size as the per-topic head.
    const shortlistSize = ctx.settings().homeworkPlanShortlistSize;
    const { candidates, shortlist } = stageCandidates(available, shortlistSize, shortlistSize);

    const asked = problemCountIn(params.teacherNote);
    const maxItems = ctx.settings().homeworkPlanMaxItems;
    const draft = composePlan(candidates, {
      // The volume is the daily minutes times the days until the next lesson (clamped to 1..60); «4 задачи» in the wish is
      // more important (`createForm.dailyMinutesHint`).
      budgetMinutes: asked ? Number.POSITIVE_INFINITY : params.dailyMinutes * daysUntil(params.deadlineAt, ctx.nowDate()),
      maxMain: Math.min(asked ?? maxItems, maxItems),
      maxExtra: 0,
      speed,
      texts: MODEL_TEXTS[locale].homework,
      // A homework item never carries a comment.
      gapComment: null,
    });
    return { kind: "plan", plan: draft, candidates: candidates.length, shortlist };
  };

  /**
   * The site's `refreshHomeworkDraftTopic`: the main topic of a draft is the topic of most of its numbers, whoever put
   * them there — the AI, an edit by request or the teacher's own hand — and an auto-title («ДЗ · Тема») follows it. A
   * title of the teacher is never touched. An emptied set changes nothing: the next pick goes by the old topic.
   */
  const refreshDraftTopic = (planId: string): void => {
    const plan = q.lesson(planId);
    if (!plan || plan.kind !== "HOMEWORK") return;
    const topicIds = q
      .participants(plan.id)
      .flatMap((participant) => q.items(participant.id))
      .flatMap((item) => {
        const topicId = q.number(item.homeworkNumberId)?.topicId;
        return topicId ? [topicId] : [];
      });
    const topicId = pickMainTopicId(topicIds);
    if (!topicId) return;
    const title = plan.autoTitle
      ? homeworkDraftAutoTitle(q.topic(topicId)?.title ?? null, ctx.dict().apiPlanner.homeworkPlans).slice(0, LIMITS.maxTitleLength)
      : plan.title;
    if (topicId === plan.topicId && title === plan.title) return;
    store.lessons.update(plan.id, { topicId, title, updatedAt: ctx.nowIso() });
  };

  /** Atomic write of a finished generation: untouched items are replaced, the rest stays (skipDuplicates). */
  const writePlan = (participant: LessonParticipant, plan: PlanDraft): void => {
    const now = ctx.nowIso();
    const taken = new Set<string>();
    const mode = plan.mode ?? "replace";
    for (const item of store.lessonItems.by("participantId", participant.id)) {
      // A number that was worked on at the lesson stays: handed in, or marked by a leader (the site's `workedWhere`).
      const worked = item.result !== null || store.submissions.by("itemId", item.id).length > 0;
      const remove = mode === "replace" ? !worked : mode === "edit" && (plan.removeItemIds ?? []).includes(item.id) && !worked;
      if (remove) ctx.cascade.deleteLessonItem(item.id);
      else taken.add(item.homeworkNumberId);
    }
    // The kept rows keep their places at the beginning of the set; the new ones stand after them.
    const base = store.lessonItems.by("participantId", participant.id).reduce((max, item) => Math.max(max, item.order + 1), 0);
    const rows = [
      ...plan.main.map((item, order) => ({ item, order: base + order, isExtra: false })),
      ...plan.extra.map((item, index) => ({ item, order: base + plan.main.length + index, isExtra: true })),
    ];
    for (const { item, order, isExtra } of rows) {
      if (taken.has(item.homeworkNumberId) || !store.numbers.has(item.homeworkNumberId)) continue;
      taken.add(item.homeworkNumberId);
      store.lessonItems.insert({
        id: store.nextId("li"),
        participantId: participant.id,
        homeworkNumberId: item.homeworkNumberId,
        order,
        reason: item.reason,
        forReview: false,
        minutes: item.minutes,
        comment: item.comment,
        isExtra,
        result: null,
        createdAt: now,
      });
    }
    store.participants.update(participant.id, { planSummary: plan.summary, planGeneratedAt: now, planError: null, updatedAt: now });
  };

  /**
   * The one-shot `nextPlanOutcome` control for this generation, or null. A code only the other generator
   * writes is translated (`noCandidates` ↔ `homeworkNoCandidates`) or — `homeworkParams` on a lesson — left
   * armed for the next draft generation.
   */
  const takeForcedOutcome = (kind: LessonKind): PlanErrorCode | null => {
    const armed = ctx.switches.current().nextPlanOutcome;
    if (!armed) return null;
    if (kind === "LESSON" && armed === "homeworkParams") return null;
    ctx.switches.takeNextPlanOutcome();
    if (kind === "LESSON" && armed === "homeworkNoCandidates") return "noCandidates";
    if (kind === "HOMEWORK" && armed === "noCandidates") return "homeworkNoCandidates";
    return armed;
  };

  /** Handler of a `planGeneration` job: PENDING → READY / FAILED of one participant (05 §4.2). */
  const runGeneration = (job: MockJob): void => {
    const participant = store.participants.get(job.refId);
    const lesson = store.lessons.get(participant?.lessonId);
    if (!participant || !lesson) return;
    const script = store.planScripts.get(participant.id);
    store.planScripts.delete(participant.id);
    // Only a pending participant is generated; a draft participant that was issued meanwhile is skipped entirely.
    if (!q.isPlanPending(participant) || (lesson.kind === "HOMEWORK" && participant.issuedAssignmentId !== null)) return;

    const payload = job.payload as PlanJobPayload;
    // The language of the request that queued the job; a seeded job falls back to the stored `outputLocale`.
    const locale: Locale = payload.locale === "en" || payload.locale === "ru" ? payload.locale : lesson.planParams?.outputLocale === "en" ? "en" : "ru";
    const requester = q.user(typeof payload.actorId === "string" ? payload.actorId : lesson.teacherId);
    const student = q.student(participant.studentId);
    const gapComment = lesson.kind === "HOMEWORK" ? null : MODEL_TEXTS[locale].gapComment;

    // The journal names an edit of a draft by itself, however it ended.
    const draftEdit = lesson.kind === "HOMEWORK" && participant.planParams?.edit === true && q.items(participant.id).length > 0;
    let outcome: GenerationOutcome;
    const forced = plannerAvailable(lesson.kind) ? takeForcedOutcome(lesson.kind) : null;
    if (!plannerAvailable(lesson.kind)) {
      outcome = { kind: "error", code: "unavailable", modelCalled: false, candidates: 0 };
    } else if (forced) {
      outcome = { kind: "error", code: forced, modelCalled: forced === "emptyPlan" || forced === "failed", candidates: 0 };
    } else if (!student) {
      outcome = { kind: "error", code: "studentMissing", modelCalled: false, candidates: 0 };
    } else if (script?.outcome.kind === "error") {
      const code = script.outcome.code;
      outcome = { kind: "error", code, modelCalled: code === "emptyPlan" || code === "failed", candidates: 0 };
    } else if (script?.outcome.kind === "items") {
      const plan = scriptedPlan(script.outcome, participant, gapComment);
      outcome = { kind: "plan", plan, candidates: plan.main.length + plan.extra.length };
    } else {
      outcome = lesson.kind === "HOMEWORK" ? generateHomeworkPlan(lesson, participant, locale) : generateLessonPlan(lesson, participant, locale);
    }

    if (outcome.kind === "plan") {
      writePlan(participant, outcome.plan);
      refreshDraftTopic(lesson.id);
    } else {
      const planError = planErrorValue(outcome.code);
      store.participants.update(participant.id, { planError, updatedAt: ctx.nowIso() });
      ctx.audit.planFailed(participant.id, planError, lesson.kind === "HOMEWORK" ? "homework" : "lesson", requester);
    }

    // The journal gets one AI row per model call: none when the generation stopped before the model.
    if (student && outcome.kind === "plan" && outcome.shortlist) {
      // Stage 1 runs on the cheap model; the site falls back to the main one when none is set.
      const action = lesson.kind === "HOMEWORK" ? ("homework_plan.shortlist" as const) : ("lesson_plan.shortlist" as const);
      const settings = ctx.settings();
      const shortlistModel = settings.aiShortlistModel.trim();
      const model = shortlistModel || settings.aiModel;
      const inputTokens = 1200 + 40 * outcome.shortlist.pool;
      const outputTokens = 20 + 4 * outcome.shortlist.picked;
      const cost = estimateModelCostRub(model, inputTokens, outputTokens);
      ctx.audit.write({
        category: "AI",
        action,
        outcome: "ok",
        actor: requester ?? null,
        targetType: "User",
        targetId: student.id,
        targetLabel: student.name,
        text: { key: action, params: { name: student.name } },
        model,
        inputTokens,
        outputTokens,
        costRub: cost === null ? null : cost.toFixed(4),
        durationMs: Math.round(job.delayMs / 3),
        error: null,
        meta: { lessonId: lesson.id, participantId: participant.id },
      });
    }
    if (student && (outcome.kind === "plan" || outcome.modelCalled)) {
      const action =
        lesson.kind === "HOMEWORK" ? (draftEdit ? ("homework_plan.edit" as const) : ("homework_plan.generate" as const)) : ("lesson_plan.generate" as const);
      const failed = outcome.kind === "error" && outcome.code === "failed";
      const model = ctx.settings().aiModel;
      const inputTokens = 3200 + 140 * outcome.candidates;
      const outputTokens = failed ? null : outcome.kind === "plan" ? 180 + 45 * (outcome.plan.main.length + outcome.plan.extra.length) : 40;
      const cost = estimateModelCostRub(model, inputTokens, outputTokens);
      ctx.audit.write({
        category: "AI",
        action,
        outcome: failed ? "failed" : "ok",
        actor: requester ?? null,
        targetType: "User",
        targetId: student.id,
        targetLabel: student.name,
        text: { key: action, params: { name: student.name } },
        model,
        inputTokens,
        outputTokens,
        costRub: cost === null ? null : cost.toFixed(4),
        durationMs: job.delayMs,
        error: failed ? "Request timed out" : null,
        meta: { lessonId: lesson.id, participantId: participant.id },
      });
    }
  };

  ctx.jobs.handle(PLAN_JOB, runGeneration);

  // ───────────────────────────── handout: forced errors of the synchronous builder ─────────────────────────────

  /**
   * `getHandoutUrl` is synchronous, so the client's wrapper (latency, `forceNextError`) does not see it. A
   * forced error armed for exactly this method is honoured here — it is also the only way to reach
   * `503 pdfRendererUnavailable` (a forced `serviceUnavailable` on `format: "pdf"`).
   */
  const takeForcedHandoutError = (): ForcedError | null => {
    const forced = ctx.switches.current().forceNextError;
    if (!forced || forced.times < 1 || forced.method !== HANDOUT_METHOD) return null;
    store.patchControls({ forceNextError: forced.times > 1 ? { ...forced, times: forced.times - 1 } : null });
    return forced.error;
  };

  const forcedHandoutError = (error: ForcedError, format: "pdf" | "html"): ApiError => {
    switch (error) {
      case "sessionExpired":
        return errors.sessionExpired();
      case "unauthorized":
        return errors.unauthorized();
      case "legalRequired":
        return errors.legalRequired();
      case "notFound":
        return errors.notFound("lessonNotFound");
      case "rateLimited":
        return errors.rateLimited(30);
      case "serviceUnavailable":
        return format === "pdf"
          ? errors.make({ status: 503, code: "pdfRendererUnavailable", message: (dict) => dict.apiPlanner.lessons.pdfRendererFallback })
          : errors.serviceUnavailable();
      case "pdfBusy":
        return errors.pdfBusy();
      case "network":
        return errors.network();
    }
  };

  // ───────────────────────────── the number picker of «Новое занятие» and «Новое ДЗ» ─────────────────────────────

  /**
   * The bank as the number picker shows it, with the marks of one student: his colours, the numbers of his lessons
   * (`lessonNumberMarks`; drafts never mark, a started lesson wins) and of his active homework. `null` — several students:
   * the bank without marks. Statements travel with the first topic only; the others are fetched on selection
   * (`content.getTopicConditions`).
   */
  const composeTopics = (studentId: string | null): ComposeBoardTopic[] => {
    const lessonItems: { homeworkNumberId: string; startsAt: Date | null }[] = [];
    for (const participant of studentId ? store.participants.by("studentId", studentId) : []) {
      const lesson = q.lesson(participant.lessonId);
      if (!lesson || lesson.kind !== "LESSON") continue;
      const startsAt = lesson.startsAt ? new Date(lesson.startsAt) : null;
      for (const item of store.lessonItems.by("participantId", participant.id)) lessonItems.push({ homeworkNumberId: item.homeworkNumberId, startsAt });
    }
    const statuses = studentId ? q.statusMap(studentId) : null;
    const marks = lessonNumberMarks(lessonItems, ctx.nowDate());
    const inHomeworkUntil = studentId ? q.activeHomeworkUntil(studentId) : {};
    return q.topicsOrdered().map((topic, index) => {
      const numbers = q.numbersOfTopic(topic.id);
      return {
        id: topic.id,
        title: topic.title,
        totalNumbers: numbers.length,
        conditionsLoaded: index === 0,
        numbers: numbers.map((number) => ({
          id: number.id,
          number: number.number,
          status: statuses?.get(number.id) ?? null,
          lessonMark: marks[number.id] ?? null,
          inHomeworkUntil: inHomeworkUntil[number.id] ?? null,
          conditionLatex: index === 0 ? number.conditionLatex : null,
        })),
      };
    });
  };

  // ───────────────────────────── schedule, open lessons ─────────────────────────────

  /** One row of the staff schedule (`getScheduleLessons` for a TEACHER / DEVELOPER viewer). */
  const scheduleRow = (viewer: MockUser, lesson: Lesson): ScheduleLessonDto => {
    const now = ctx.now();
    const status = deriveScheduledLessonStatus(lesson, now);
    const coTeacherIds = q.coTeacherIds(lesson.id);
    const primary = q.user(lesson.teacherId);
    // A lesson a developer set up for himself has no teacher to name.
    const teacherNames = [
      ...(primary && primary.role === "TEACHER" ? [primary.name] : []),
      ...coTeacherIds.map((id) => q.user(id)?.name ?? "").filter(Boolean),
    ];
    const leaders = q.lessonLeaders(lesson).map((leader) => ({ id: leader.id, name: leader.name }));
    const canOpenBoard = viewer.role === "DEVELOPER" || (viewer.role === "TEACHER" && (lesson.teacherId === viewer.id || coTeacherIds.includes(viewer.id)));
    return {
      id: lesson.id,
      ...ctx.titles.naming(lesson),
      startsAt: lesson.startsAt!,
      durationMinutes: lesson.durationMinutes,
      status,
      openForWork: deriveLessonStatus(lesson, now) === "ACTIVE",
      isOpen: lesson.isOpen,
      hasTeacher: lesson.teacherId !== null,
      teacherNames,
      capacity: lesson.capacity,
      taken: store.participants.by("lessonId", lesson.id).length,
      signup: null,
      enrolled: false,
      lead: viewer.role === "TEACHER" && lesson.isOpen ? resolveLeadState({ status, teacherId: lesson.teacherId, coTeacherIds, viewerId: viewer.id }) : null,
      canOpenBoard,
      otherTeacherNames: viewer.role === "TEACHER" ? leaderNamesExceptViewer(leaders, viewer.id) : teacherNames,
      // Staff see the students of a non-open lesson; an open lesson shows its seats instead.
      studentNames: lesson.isOpen ? [] : q.participants(lesson.id).map((participant) => studentName(participant.studentId)).filter(Boolean),
      topicTitles: [],
      // More seats than a call holds; an unlimited lesson, too.
      callSeatsShort: lesson.isOpen && seatsExceedCall(lesson.capacity ?? Number.POSITIVE_INFINITY, ctx.lessonCalls.isOnFor(q.leaderIds(lesson))),
      // The PDF of the closed board: for whoever may open the board itself (96 R27).
      boardPdfUntil: canOpenBoard ? boardPdfUntilOf(lesson) : null,
      manage: canOpenBoard ? manageAccessOf(viewer, lesson) : null,
    };
  };

  /** The fingerprint of what the board shows (`rules/lesson-signature.ts`): on the board itself and in the poll. */
  const lessonSignature = (lesson: Lesson): string =>
    lessonLiveSignature({
      finishedAt: lesson.finishedAt,
      participants: q.participants(lesson.id).map((participant) => ({
        id: participant.id,
        joinedAt: participant.joinedAt,
        attendance: participant.attendance,
        items: q.items(participant.id).map((item) => ({ id: item.id, result: item.result, submission: q.latestSubmission(item.id) ?? null })),
      })),
      joinRequestIds: lesson.isOpen
        ? q
            .joinRequests(lesson.id)
            .filter((request) => request.status === "PENDING")
            .map((request) => request.id)
        : [],
    });

  /** `startsAt` of a timed lesson, epoch ms. */
  const startOf = (lesson: Lesson): number => (lesson.startsAt ? new Date(lesson.startsAt).getTime() : Number.NaN);
  const byStart = (left: Lesson, right: Lesson): number => startOf(left) - startOf(right) || left.id.localeCompare(right.id);

  /**
   * The start a teacher sets — a new lesson or a move: an instant that is still ahead (`parseFutureStartsAt`), else the
   * refusal of the site. A move has no text of its own for a missing time.
   */
  const futureStartsAt = (raw: unknown, isMove = false): string => {
    const check = parseFutureStartsAt(raw, ctx.now());
    if (check.ok) return check.startsAt.toISOString();
    if (check.error === "past") return errors.fail({ status: 400, code: "startsAtInPast", message: (dict) => dict.apiPlanner.lessons.startsAtInPast });
    if (check.error === "required" && !isMove) {
      return errors.fail({ status: 400, code: "startsAtRequired", message: (dict) => dict.apiPlanner.lessons.startsAtRequired });
    }
    return errors.fail({ status: 400, code: "invalidStartsAt", message: (dict) => dict.apiPlanner.lessons.invalidStartsAt });
  };

  /** An open lesson (kind LESSON) by id, else `404 lessonNotFound` — every teacher sees every open lesson. */
  const openLessonRow = (lessonId: string): Lesson => {
    const lesson = q.lesson(lessonId);
    if (!lesson || !lesson.isOpen || lesson.kind !== "LESSON") throw errors.notFound("lessonNotFound");
    return lesson;
  };

  // ───────────────────────────── the member ─────────────────────────────

  return {
    async listLessons(query) {
      const user = auth.requireStaff();
      // Lazy closing of lessons that ended within the last 48 hours — before anything is read.
      ctx.lessons.finalizeDue(user.role === "DEVELOPER" ? {} : { teacherId: user.id });
      const show = parseLessonListShow({
        upcoming: typeof query?.upcoming === "number" ? String(query.upcoming) : undefined,
        past: typeof query?.past === "number" ? String(query.past) : undefined,
      });
      // Days are the viewer's (the device zone, 94 R1). Untimed and today's lessons in full; the rest in portions, past
      // ones only when they were asked for (owner 23.12.2026). The totals count before the cut. A lesson that runs over
      // midnight is still a current one: the home and the top of the list are where its leader looks for it.
      const dayStart = zonedDayStart(zonedDayKey(ctx.now(), DEVICE_ZONE), DEVICE_ZONE).getTime();
      const nextDayStart = nextZonedMidnight(ctx.now(), DEVICE_ZONE).getTime();
      const rows = ownedLessons(user, "LESSON");
      const timed = rows.filter((lesson) => lesson.startsAt !== null).sort(byStart);
      const untimed = rows.filter((lesson) => lesson.startsAt === null);
      const isOver = (lesson: Lesson): boolean => q.lessonStatus(lesson) === "FINISHED";
      const isPast = (lesson: Lesson): boolean => startOf(lesson) < dayStart && isOver(lesson);
      const current = [...timed.filter((lesson) => startOf(lesson) < nextDayStart && !isPast(lesson)), ...untimed.filter((lesson) => !isOver(lesson))];
      const upcoming = timed.filter((lesson) => startOf(lesson) >= nextDayStart);
      // Newest first; an untimed finished one (old records) stands last, by its creation (`ownedLessons` is newest first).
      const past = [...timed.filter(isPast).reverse(), ...untimed.filter(isOver)];
      return {
        serverNow: ctx.nowIso(),
        lessons: [...current, ...upcoming.slice(0, show.upcoming), ...past.slice(0, show.past)].map((lesson) => toListItem(user, lesson)),
        upcomingTotal: upcoming.length,
        pastTotal: past.length,
      };
    },

    async getLessonTargets(query) {
      const user = auth.requireStaff();
      const params = parseStudentListParams({
        scope: typeof query?.scope === "string" ? query.scope : undefined,
        q: typeof query?.q === "string" ? query.q : undefined,
        show: query?.show === undefined ? undefined : String(query.show),
      });
      const all = q.allStudents();
      const favorites = user.role === "TEACHER" ? q.favoriteIds(user.id) : new Set<string>();
      // DEVELOPER has no favorites: always every student.
      const scope = user.role === "TEACHER" ? resolveStudentListScope(params, favorites.size) : "all";
      const found = (scope === "favorites" ? all.filter((student) => favorites.has(student.id)) : all).filter((student) =>
        matchesUserSearch(student, params.query),
      );
      const page = found.slice(0, params.show);
      return {
        scope,
        counts: { favorites: favorites.size, all: all.length },
        total: found.length,
        students: page.map((student) => ({ id: student.id, name: student.name, login: q.namesakeLogin(student.id), favorite: favorites.has(student.id) })),
        nextShow: nextStudentListShow(params.show, found.length),
        callsEnabled: ctx.lessonCalls.isOnFor([user.id]),
      };
    },

    async getLessonNewForm(target) {
      const user = auth.requireStaff();
      const studentId = ctx.validate.id((target ?? {}).studentId);
      if (!studentId) throw errors.notFound("studentNotFound");
      const student = ctx.guard.student(user, studentId);
      return {
        member: { id: student.id, name: student.name, login: q.namesakeLogin(student.id), speed: q.profile(student.id)?.speed ?? null },
        aiByNoteOnly: aiByNoteOnly(student.id),
        aiAvailable: plannerAvailable("LESSON"),
        composeTopics: composeTopics(student.id),
      };
    },

    async getNumberBank() {
      auth.requireStaff();
      // The bank is shared: every topic with every number, no ownership scope.
      return {
        topics: q.topicsOrdered().map((topic) => ({
          topicId: topic.id,
          topicTitle: topic.title,
          numbers: q.numbersOfTopic(topic.id).map((number) => ({ id: number.id, number: number.number })),
        })),
      };
    },

    async createLesson(input) {
      const user = auth.requireStaff();
      limits.enforce("api:lesson-plan");
      const body = (input ?? {}) as Partial<typeof input>;

      const studentIds = resolveStudents(body.studentIds);
      if (studentIds.length === 0) {
        return errors.fail({ status: 400, code: "selectAtLeastOneStudent", message: (dict) => dict.apiPlanner.lessons.selectAtLeastOneStudent });
      }
      if (studentIds.length > LIMITS.maxStudentsPerLesson) {
        return errors.fail({
          status: 400,
          code: "tooManyStudents",
          message: (dict) => dict.apiPlanner.lessons.tooManyStudents,
          params: { max: LIMITS.maxStudentsPerLesson },
        });
      }

      // A lesson always has a start (owner 09.12.2026, 94 R11), and it is still ahead (owner 18.12.2026).
      const startsAt = futureStartsAt(body.startsAt);

      const skipPlan = body.skipPlan === true;
      // Manual composition: the chosen numbers go to every participant in the chosen order, repeats dropped. More than
      // the limit is refused before anything is written, never cut silently (owner 18.12.2026).
      const requestedNumberIds = skipPlan ? ctx.validate.ids(body.numberIds) : [];
      if (planItemsOverLimit({ main: requestedNumberIds.length, extra: 0 })) {
        return errors.fail({
          status: 400,
          code: "tooManyNumbers",
          message: (dict) => dict.apiPlanner.lessons.tooManyNumbers,
          params: { max: LIMITS.maxItemsPerPart },
        });
      }
      const manualNumberIds = requestedNumberIds.filter((id) => store.numbers.has(id));

      const params = normalizePlanParams({ title: body.title, durationMinutes: body.durationMinutes, topicIds: body.topicIds, teacherNote: body.teacherNote });
      // The auto-title «Математика, суббота 18:00» is plain stored data in the creator's language and zone.
      const autoTitle = !params.title;
      const title = params.title || lessonAutoTitle({ subject: "MATH", startsAt: new Date(startsAt) }, ctx.dict().lessonTitle, ctx.locale());
      const speeds = new Map<string, number | null>();
      if (body.speeds && typeof body.speeds === "object") {
        for (const [studentId, speed] of Object.entries(body.speeds)) speeds.set(studentId, normalizeSpeed(speed));
      }

      const { lesson, participantIds } = store.transaction(() => {
        const now = ctx.nowIso();
        const row = store.lessons.insert({
          id: store.nextId("les"),
          title,
          autoTitle,
          subject: "MATH",
          teacherId: user.id,
          isOpen: false,
          capacity: null,
          topicId: null,
          status: "PLANNED",
          kind: "LESSON",
          deadlineAt: null,
          durationMinutes: params.durationMinutes,
          // `outputLocale` is the language of the creating request — never read from the body.
          planParams: { title, durationMinutes: params.durationMinutes, topicIds: params.topicIds, teacherNote: params.teacherNote, outputLocale: ctx.locale() },
          startsAt,
          startedAt: null,
          finishedAt: null,
          goneAttendance: [],
          createdAt: now,
          updatedAt: now,
        });
        const ids: string[] = [];
        for (const studentId of studentIds) {
          // A manual set is "ready" at once: no plan will ever arrive for it.
          const participant = insertParticipant(row.id, studentId, { speed: speeds.get(studentId) ?? null, planGeneratedAt: skipPlan ? now : null });
          ids.push(participant.id);
          manualNumberIds.forEach((homeworkNumberId, order) => {
            store.lessonItems.insert({
              id: store.nextId("li"),
              participantId: participant.id,
              homeworkNumberId,
              order,
              reason: "NEW",
              forReview: false,
              minutes: null,
              comment: null,
              isExtra: false,
              result: null,
              createdAt: now,
            });
          });
        }
        return { lesson: row, participantIds: ids };
      });

      const names = studentIds.map((studentId) => studentName(studentId)).filter(Boolean);
      // The site's `auditLessonEvent`: the snapshot title and start, the students' names; `manual` = composed by hand.
      ctx.audit.write({
        category: "DATA",
        action: "lesson.create",
        actor: user,
        targetType: "Lesson",
        targetId: lesson.id,
        targetLabel: title,
        text: { key: "lesson.created", params: { title, startsAt, name: "", names: names.join(", ") } },
        meta: { lessonId: lesson.id, studentId: studentIds.length === 1 ? (studentIds[0] ?? null) : null, studentIds, manual: skipPlan },
      });

      // Every lesson is timed: a student already waiting on the Lesson tab sees it without a reload, and it
      // appears in the calendars at once.
      for (const studentId of studentIds) ctx.emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: user.id, studentId });
      ctx.announceScheduleChange(lesson.id);
      // «Назначено занятие» in the bell, as for an issued homework (a lesson whose time is already over gets none).
      const notice = lessonScheduleNotice(
        { kind: "LESSON", isOpen: false, durationMinutes: lesson.durationMinutes, previousStartsAt: null, startsAt: new Date(startsAt) },
        ctx.now(),
      );
      if (notice) ctx.notify.lessonScheduled(studentIds, lesson, notice);

      return { lessonId: lesson.id, plan: skipPlan ? "skipped" : startPlans(lesson, participantIds, user) };
    },

    async getLessonBoard(lessonId) {
      const user = auth.requireStaff();
      ctx.guard.lesson(user, lessonId, "LESSON");
      ctx.lessons.finalizeDue({ lessonId, ...(user.role === "DEVELOPER" ? {} : { teacherId: user.id }) });
      // Read again: finalisation may have changed the stored status and the results.
      const lesson = ctx.guard.lesson(user, lessonId, "LESSON");
      const settings = ctx.settings();
      const teachers = store.users.by("role", "TEACHER").sort(byName);
      return {
        serverNow: ctx.nowIso(),
        id: lesson.id,
        ...ctx.titles.naming(lesson),
        kind: "LESSON",
        status: q.lessonStatus(lesson),
        startsAt: lesson.startsAt,
        createdAt: lesson.createdAt,
        finishedAt: lesson.finishedAt,
        durationMinutes: lesson.durationMinutes,
        isOpen: lesson.isOpen,
        capacity: lesson.capacity,
        hasTeacher: lesson.teacherId !== null,
        joinRequests: lesson.isOpen
          ? q
              .joinRequests(lesson.id)
              .filter((request) => request.status === "PENDING")
              .sort((left, right) => left.createdAt.localeCompare(right.createdAt))
              .map((request) => ({ id: request.id, studentId: request.studentId, studentName: studentName(request.studentId), createdAt: request.createdAt }))
          : [],
        leaders: leadersOf(lesson),
        manage: manageAccessOf(user, lesson),
        leaderControl:
          user.role === "DEVELOPER"
            ? {
                leaders: q.leaderIds(lesson).map((id) => ({ id, name: q.user(id)?.name ?? "", isTeacher: q.user(id)?.role === "TEACHER" })),
                teachers: teachers.map((teacher) => ({ id: teacher.id, name: teacher.name })),
              }
            : null,
        participants: q.participants(lesson.id).map((participant) => boardParticipant(lesson, participant)),
        aiAvailable: plannerAvailable("LESSON"),
        idleWarnMinutes: settings.lessonIdleWarnMinutes,
        idleAlertMinutes: settings.lessonIdleAlertMinutes,
        signature: lessonSignature(lesson),
        boardPdfUntil: boardPdfUntilOf(lesson),
        call: ctx.lessonCalls.view(user, lesson),
      };
    },

    async getLessonStatus(lessonId) {
      const user = auth.requireStaff();
      // SPEC-GAP: the site route has no kind filter; on mobile a draft is `{planId}` with its own status
      // endpoint, so a draft id is a 404 here like on the board.
      const lesson = ctx.guard.lesson(user, lessonId, "LESSON");
      const participants = q.participants(lesson.id).map((participant) => {
        touchPending(participant);
        return {
          participantId: participant.id,
          studentId: participant.studentId,
          name: studentName(participant.studentId),
          planGeneratedAt: participant.planGeneratedAt,
          planError: participant.planError,
          itemsCount: store.lessonItems.by("participantId", participant.id).length,
        };
      });
      const ready = participants.filter((participant) => participant.planGeneratedAt !== null).length;
      const failed = participants.filter((participant) => participant.planGeneratedAt === null && participant.planError !== null).length;
      return { total: participants.length, ready, failed, pending: participants.length - ready - failed, participants };
    },

    async getLessonLive(lessonId) {
      const user = auth.requireStaff();
      limits.enforce("api:lesson-live");
      const lesson = ctx.guard.lesson(user, lessonId, "LESSON");
      return { signature: lessonSignature(lesson), serverNow: ctx.nowIso() };
    },

    async scheduleLesson(lessonId, startsAtInput) {
      const user = auth.requireStaff();
      limits.enforce("api:lesson-schedule");
      // The body is read before the lesson is looked up, as the site's handler does (05 §3.3).
      const startsAt = futureStartsAt(startsAtInput, true);
      const lesson = ctx.guard.lesson(user, lessonId, "LESSON");
      if (lesson.finishedAt) {
        return errors.fail({ status: 409, code: "alreadyFinished", message: (dict) => dict.apiPlanner.lesson.alreadyFinished });
      }
      // A lesson does not move after its start (owner 09.12.2026); an untimed old one gets a time until it is finished.
      if (!canRescheduleLesson(lesson, ctx.now())) {
        return errors.fail({ status: 409, code: "alreadyStarted", message: (dict) => dict.apiPlanner.lesson.alreadyStarted });
      }

      // An auto-title follows the new time («Математика, суббота 18:00»); a teacher's own title stays.
      const title = lesson.autoTitle
        ? lessonAutoTitle({ subject: lesson.subject, startsAt: new Date(startsAt) }, ctx.dict().lessonTitle, ctx.locale())
        : lesson.title;
      const participants = store.participants.by("lessonId", lesson.id);
      const updated = store.lessons.update(lesson.id, { startsAt, title, updatedAt: ctx.nowIso() });
      // The board and the call of the lesson are checked against the new time (96 §5).
      ctx.board.forget(lesson.id, "moved");
      ctx.lessonCalls.sync(lesson.id);
      ctx.announceScheduleChange(lesson.id);

      ctx.emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId });
      for (const participant of participants) {
        ctx.emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId, studentId: participant.studentId });
      }
      ctx.audit.write({
        category: "DATA",
        action: "lesson.schedule",
        actor: user,
        targetType: "Lesson",
        targetId: lesson.id,
        targetLabel: title,
        text: { key: "lesson.scheduled", params: { startsAt } },
      });
      // «Назначено занятие» (it had no time) or «Занятие перенесено»; nothing for the same time, for a time
      // already over, or for an open lesson getting its first time (nobody could sign up before).
      const notice = lessonScheduleNotice(
        {
          kind: "LESSON",
          isOpen: lesson.isOpen,
          durationMinutes: lesson.durationMinutes,
          previousStartsAt: lesson.startsAt ? new Date(lesson.startsAt) : null,
          startsAt: new Date(startsAt),
        },
        ctx.now(),
      );
      if (notice) ctx.notify.lessonScheduled(participants.map((participant) => participant.studentId), updated, notice);

      return { status: q.lessonStatus(updated) };
    },

    async finishLesson(lessonId) {
      const user = auth.requireStaff();
      limits.enforce("api:lesson-finish");
      const lesson = ctx.guard.lesson(user, lessonId, "LESSON");
      // Only a lesson that has begun by schedule, and until it closes: in the five minutes before the start it would be a
      // cancellation — «не успел» and «не был» for everyone.
      if (q.lessonStatus(lesson) !== "ACTIVE" || deriveScheduledLessonStatus(lesson, ctx.now()) === "PLANNED") {
        return errors.fail({ status: 409, code: "lessonNotActive", message: (dict) => dict.apiPlanner.lessonFinish.notActive });
      }

      // Only `finishedAt`: the stored status FINISHED is the "results are closed" mark set by the finalisation.
      const now = ctx.nowIso();
      store.lessons.update(lesson.id, { finishedAt: now, updatedAt: now });
      const finalized = ctx.lessons.finalize(lesson.id);
      ctx.lessonCalls.close(lesson.id);

      ctx.emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId });
      // Each student's open «Занятие» tab drops its submit buttons at once, not after a reload.
      for (const participant of store.participants.by("lessonId", lesson.id)) {
        ctx.emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId, studentId: participant.studentId });
      }
      ctx.audit.write({
        category: "DATA",
        action: "lesson.finish",
        actor: user,
        targetType: "Lesson",
        targetId: lesson.id,
        targetLabel: lesson.title,
        text: { key: "lesson.finished_early" },
      });

      return { finalized: { notSolved: finalized.notSolved, skipped: finalized.skipped } };
    },

    async deleteLesson(lessonId) {
      const user = auth.requireStaff();
      limits.enforce("api:lesson-delete");
      // SPEC-GAP: the site route also deletes a draft passed as a lesson id; the mobile contract answers 404
      // for the wrong kind (05 §7 item 13).
      const lesson = ctx.guard.lesson(user, lessonId, "LESSON");
      // Only the primary leader or a developer deletes; a co-leader may only step down (owner 09.12.2026).
      if (user.role !== "DEVELOPER" && lesson.teacherId !== user.id) {
        return errors.fail({ status: 403, code: "deleteOnlyPrimary", message: (dict) => dict.apiPlanner.lesson.deleteOnlyPrimary });
      }
      const studentIds = store.participants.by("lessonId", lesson.id).map((participant) => participant.studentId);
      // Read before the delete: the cascade takes the co-leader rows with it.
      const leaderIds = q.leaderIds(lesson);
      const cancelledBeforeStart = lesson.startsAt !== null && deriveScheduledLessonStatus(lesson, ctx.now()) === "PLANNED";
      // Results already mirrored onto the number statuses stay; the cascade also closes the lesson's whiteboard and call.
      removeLesson(lesson.id);

      // Removing takes sign-ups, sets, results and attendance.
      ctx.audit.write({
        category: "DATA",
        action: "lesson.delete",
        actor: user,
        targetType: "Lesson",
        targetId: lesson.id,
        targetLabel: lesson.title,
        text: { key: "lesson.deleted", params: { count: studentIds.length } },
        meta: { isOpen: lesson.isOpen, startsAt: lesson.startsAt, participants: studentIds.length },
      });
      ctx.announceScheduleChange(lesson.id);
      // Whoever has the lesson open learns that it is gone (96 R39). One event per leader: the co-leader rows went with
      // the lesson, so the stream could not tell any more whose lesson it was.
      for (const teacherId of leaderIds) ctx.emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId });
      for (const studentId of studentIds) ctx.emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId, studentId });
      // A student who waits for the lesson hears about the cancellation in the bell — an assigned lesson too.
      if (cancelledBeforeStart && lesson.startsAt) {
        // An auto-titled lesson carries `autoTitle` + `subject`, so the reader's language renders the title.
        ctx.notify.lessonCancelled(studentIds, { ...lesson, startsAt: lesson.startsAt });
      }
    },

    async saveLessonItems(lessonOrPlanId, participantId, main, extra, known) {
      const user = auth.requireStaff();
      limits.enforce("api:lesson-items");
      const { lesson, participant } = guardParticipant(user, lessonOrPlanId, participantId);
      // A cancelled homework has taken its stamp along: the set is a draft again and may be changed (98 R20).
      if (participant.issuedAssignmentId !== null) {
        return errors.fail({ status: 409, code: "homeworkAlreadyIssued", message: (dict) => dict.apiPlanner.lessonItems.homeworkAlreadyIssued });
      }
      if (!Array.isArray(main)) {
        return errors.fail({ status: 400, code: "numbersRequired", message: (dict) => dict.apiPlanner.lessonItems.numbersRequired });
      }

      // Trim, drop blanks, de-duplicate; main wins over extra. Nothing is cut (owner 18.12.2026).
      const mainUnique = ctx.validate.ids(main);
      const wanted = { mainIds: mainUnique, extraIds: ctx.validate.ids(extra).filter((id) => !mainUnique.includes(id)) };
      const existing = q.items(participant.id);
      // Numbers another leader has added since the sender read the set stay; without `known` the lists replace the set.
      const next = Array.isArray(known) ? keepUnseenNumbers(wanted, existing, ctx.validate.ids(known)) : wanted;
      // A set that is already over the limit (made before the rule, or by an AI edit) may be shortened.
      const overLimit = planItemsOverLimit(
        { main: next.mainIds.length, extra: next.extraIds.length },
        { main: existing.filter((item) => !item.isExtra).length, extra: existing.filter((item) => item.isExtra).length },
      );
      if (overLimit) {
        return errors.fail({
          status: 400,
          code: overLimit === "main" ? "tooManyMain" : "tooManyExtra",
          message: (dict) => (overLimit === "main" ? dict.apiPlanner.lessonItems.tooManyMain : dict.apiPlanner.lessonItems.tooManyExtra),
          params: { max: LIMITS.maxItemsPerPart },
        });
      }
      const mainIds = next.mainIds.filter((id) => store.numbers.has(id));
      const extraIds = next.extraIds.filter((id) => store.numbers.has(id));

      const change = planLessonItemsUpdate(
        existing.map((item) => ({
          id: item.id,
          homeworkNumberId: item.homeworkNumberId,
          // A marked number is history too: without its row the colour in the progress would have no lesson behind it.
          // «Не успел» never touched the colour, so it does not hold the number.
          hasSubmission: store.submissions.by("itemId", item.id).length > 0 || (item.result !== null && item.result !== "SKIPPED"),
        })),
        mainIds,
        extraIds,
      );
      if (change.blockedItemIds.length > 0) {
        const numbers = existing.filter((item) => change.blockedItemIds.includes(item.id)).map((item) => q.number(item.homeworkNumberId)?.number ?? "");
        return errors.fail({
          status: 409,
          code: "blockedNumbers",
          message: (dict) => dict.apiPlanner.lessonItems.blockedNumbers,
          params: { numbers: numbers.join(", ") },
          details: { numbers },
        });
      }

      const setChanged = change.toCreate.length + change.toDelete.length > 0;
      const savedCount = mainIds.length + extraIds.length;
      // A kept row keeps its id — and with it the reason, minutes, comment, result and submissions.
      store.transaction(() => {
        const now = ctx.nowIso();
        // A set made by hand is a set: a plan error of this participant no longer stands (the board stops offering
        // «Повторить»), and a participant without a plan counts as ready.
        if (participant.planError !== null && savedCount > 0) {
          store.participants.update(participant.id, { planError: null, planGeneratedAt: participant.planGeneratedAt ?? now, updatedAt: now });
        }
        // A lesson and a draft remember when this participant's set was last edited by hand: the board then says the AI
        // summary no longer describes it («Набор изменён вручную»).
        if (setChanged) store.lessons.update(lesson.id, { planParams: paramsWithManualEdit(lesson, participant.id, now) });
        for (const itemId of change.toDelete) ctx.cascade.deleteLessonItem(itemId);
        for (const entry of change.toUpdate) store.lessonItems.update(entry.id, { order: entry.order, isExtra: entry.isExtra });
        for (const entry of change.toCreate) {
          store.lessonItems.insert({
            id: store.nextId("li"),
            participantId: participant.id,
            homeworkNumberId: entry.homeworkNumberId,
            order: entry.order,
            reason: "NEW",
            forReview: false,
            minutes: null,
            comment: null,
            isExtra: entry.isExtra,
            result: null,
            createdAt: now,
          });
        }
        // The numbers name a draft, picked by hand too: «ДЗ · Логарифмы».
        refreshDraftTopic(lesson.id);
      });

      // The plan summary and the student's progress are not touched.
      return boardItems(lesson, participant);
    },

    async regenerateParticipant(lessonOrPlanId, participantId, params) {
      const user = auth.requireStaff();
      limits.enforce("api:lesson-plan-participant");
      const { lesson, participant } = guardParticipant(user, lessonOrPlanId, participantId);
      if (participant.issuedAssignmentId !== null) {
        return errors.fail({ status: 409, code: "homeworkAlreadyIssued", message: (dict) => dict.apiPlanner.lessonItems.homeworkAlreadyIssued });
      }
      // A pick requested just now is still running: a second one would be a double spend and a "last answer
      // wins" set — the repeat counts as the same request and queues nothing.
      if (q.isPlanPending(participant) && ctx.now() - new Date(participant.updatedAt).getTime() < PLAN_IN_FLIGHT_MS) {
        return { planRequestedAt: participant.updatedAt, alreadyRunning: true };
      }
      if (!plannerAvailable(lesson.kind)) {
        return errors.fail({ status: 503, code: "plannerUnavailable", message: (dict) => dict.apiPlanner.lessons.plannerUnavailable });
      }

      // Personal params of the participant. No body (or not an object) — the stored params stay («Повторить»).
      const isHomework = lesson.kind === "HOMEWORK";
      const parsed = normalizeParticipantParams(params);
      // To append is a lesson's only: a draft is given more by an edit («добавь ещё две»).
      const personal: ParticipantPlanParams | null =
        parsed && isHomework && !parsed.edit ? { topicIds: parsed.topicIds, teacherNote: parsed.teacherNote } : parsed;
      const itemsCount = store.lessonItems.by("participantId", participant.id).length;
      // An edit that cannot run is refused: as an ordinary pick it would replace the untouched numbers of the set.
      if (params && typeof params === "object" && (params as { edit?: unknown }).edit === true) {
        if (!parsed?.edit) {
          return errors.fail({ status: 400, code: "editInstructionRequired", message: (dict) => dict.apiPlanner.lessonItems.editInstructionRequired });
        }
        if (itemsCount === 0) {
          return errors.fail({ status: 400, code: "editNeedsItems", message: (dict) => dict.apiPlanner.lessonItems.editNeedsItems });
        }
      }
      if (personal?.addCount && itemsCount >= ctx.settings().lessonPlanMaxItems) {
        return errors.fail({ status: 409, code: "setFull", message: (dict) => dict.planner.planErrors.setFull });
      }

      // The slot is reserved before the state is reset: on a refusal the previous set and error stay as they are.
      const refused = reservePlanGenerations(1, user);
      if (refused?.code === "queueFull") {
        return errors.fail({ status: 503, code: "queueFull", message: (dict) => dict.planner.planErrors.queueFull });
      }
      if (refused) {
        // No `retryAfterSeconds`: the site sends no Retry-After for the planner's daily budget.
        return errors.fail({
          status: 429,
          code: "budgetExhausted",
          message: (dict) => dict.planner.planErrors.budgetExhausted,
          ...(refused.resetAt !== null ? { details: { resetAt: new Date(refused.resetAt).toISOString() } } : {}),
        });
      }

      // Items and summary stay until the new plan arrives; personal params survive a retry.
      const planRequestedAt = ctx.nowIso();
      store.participants.update(participant.id, { planGeneratedAt: null, planError: null, ...(personal ? { planParams: personal } : {}), updatedAt: planRequestedAt });
      enqueuePlans(lesson.id, [participant.id], user);
      return { planRequestedAt };
    },

    async setItemResult(lessonId, participantId, itemId, result) {
      const user = auth.requireStaff();
      limits.enforce("api:lesson-item-result");
      // The body is read before the item is looked up, as the site's handler does (05 §3.8).
      // `undefined` = the key is missing from the body.
      if (result !== null && !ctx.validate.oneOf<LessonItemResult>(result, LESSON_ITEM_RESULTS)) {
        return errors.fail({ status: 400, code: "invalidResult", message: (dict) => dict.apiPlanner.lessonResult.invalidResult });
      }
      const found = ctx.guard.lessonItem(user, lessonId, participantId, itemId);

      const { lesson, participant, item } = found;
      // No result before the lesson starts (owner 09.12.2026); clearing one stays allowed at any time.
      if (result !== null && deriveLessonStatus(lesson, ctx.now()) === "PLANNED") {
        return errors.fail({ status: 409, code: "lessonNotStarted", message: (dict) => dict.apiPlanner.lessonResult.notStarted });
      }
      // A real result is taken off (or becomes «не успел»): the number returns to the colour it had before this
      // lesson first touched it — `previousStatus` of the first history event of the item (96 R16, 95-sync-lessons K1).
      // A «не решил» that a resubmission has taken off already counts as the previous result too: the colour is still red.
      const clears = result === null || result === "SKIPPED";
      const previousResult: LessonItemResult | null = item.result ?? (clears && ctx.submissions.wasMarkedNotSolved(item.id) ? "NOT_SOLVED" : null);
      const takesOff = clears && previousResult !== null && previousResult !== "SKIPPED";
      const firstLessonEvent = takesOff
        ? store.progressEvents
            .by("studentNumber", `${participant.studentId}|${item.homeworkNumberId}`)
            .filter((event) => event.context.itemId === item.id)
            .sort((left, right) => left.createdAt.localeCompare(right.createdAt))[0]
        : undefined;
      // One transaction: the result and the mirrored number status with its history entry.
      store.transaction(() => {
        store.lessonItems.update(item.id, { result });
        ctx.progress.write({
          source: "lesson_teacher",
          result,
          previousResult,
          statusBeforeLesson: firstLessonEvent?.previousStatus ?? null,
          studentId: participant.studentId,
          homeworkNumberId: item.homeworkNumberId,
          actor: user,
          references: { lessonId: lesson.id, itemId: item.id },
        });
      });

      ctx.emit({ kind: "student-progress-changed", studentId: participant.studentId, topicId: q.number(item.homeworkNumberId)?.topicId });
      // The student's Lesson tab refreshes on lesson activity, not on a progress change.
      ctx.emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId, studentId: participant.studentId });

      // The colour as the board shows it — the one from before the lesson; `savedAt` is the server's clock after the write:
      // a board read earlier has not seen this mark yet (`applyPendingMarks`).
      const row = q.statusesOfStudent(participant.studentId).find((status) => status.homeworkNumberId === item.homeworkNumberId);
      return { result, studentStatus: colourBeforeLesson(lesson, row), savedAt: ctx.nowIso() };
    },

    getHandoutUrl(lessonId, opts) {
      // The mock has no request behind the URL, so the checks of `GET …/handout` run here and reject
      // synchronously with the `ApiError` that request would answer with.
      const user = auth.requireStaff();
      const format: "pdf" | "html" = opts?.format === "html" ? "html" : "pdf";
      const forced = takeForcedHandoutError();
      if (forced) throw forcedHandoutError(forced, format);
      limits.enforce("lesson-pdf");

      const lesson = q.lesson(lessonId);
      const owned = lesson !== undefined && leads(user, lesson);
      if (!lesson || !owned) throw errors.notFound("lessonNotFound");
      const answers = opts?.answers === true;
      if (lesson.kind !== "LESSON" && !answers) {
        return errors.fail({ status: 404, code: "noHomeworkHandout", message: (dict) => dict.apiPlanner.lessons.noHomeworkHandout });
      }
      const studentId = ctx.validate.id(opts?.studentId);
      const participants = q
        .participants(lesson.id)
        .filter((participant) => !studentId || participant.studentId === studentId);
      // Nobody left after the filter: nothing to print.
      if (participants.length === 0) throw errors.notFound("lessonNotFound");

      return ctx.documents.url(format === "html" ? "lessonPrint" : "lessonHandout", { lessonId: lesson.id, format, studentId: studentId ?? undefined, answers: answers ? "1" : undefined });
    },

    async listHomeworkPlans(query) {
      const user = auth.requireStaff();
      const show = homeworkPlanList.parse({ drafts: query?.drafts?.toString(), issued: query?.issued ? String(query.issued) : undefined });
      const toItem = (plan: Lesson): HomeworkPlanListItem => {
        const participants = store.participants.by("lessonId", plan.id);
        const solo = participants.length === 1 ? participants[0]! : null;
        return {
          id: plan.id,
          title: plan.title,
          deadlineAt: plan.deadlineAt,
          createdAt: plan.createdAt,
          topicTitle: q.topic(plan.topicId)?.title ?? null,
          participantsCount: participants.length,
          studentNames: q.participants(plan.id).map((participant) => studentName(participant.studentId)),
          ...planSelectionCounts(participants),
          issuedCount: participants.filter((participant) => participant.issuedAssignmentId !== null).length,
          // The size of the set stands in the row of one student only: the sets of several differ.
          soloStudentName: solo ? studentName(solo.studentId) : null,
          soloItemsCount: solo ? store.lessonItems.by("participantId", solo.id).length : null,
        };
      };
      // Issued — every student of the draft has the homework; a draft without students is not issued.
      const isIssued = (plan: Lesson): boolean => {
        const participants = store.participants.by("lessonId", plan.id);
        return participants.length > 0 && participants.every((participant) => participant.issuedAssignmentId !== null);
      };
      const plans = ownedLessons(user, "HOMEWORK");
      const drafts = plans.filter((plan) => !isIssued(plan));
      const issued = plans.filter(isIssued);
      return {
        serverNow: ctx.nowIso(),
        drafts: drafts.slice(0, show.drafts).map(toItem),
        // Folded: the rows are not read, the button of the fold knows their number.
        issued: issued.slice(0, show.issued).map(toItem),
        draftsTotal: drafts.length,
        issuedTotal: issued.length,
      };
    },

    async getHomeworkPlanNewForm(src) {
      const user = auth.requireStaff();
      const source = (src ?? {}) as { lessonId?: unknown; studentId?: unknown };
      const lessonId = ctx.validate.id(source.lessonId);
      const studentId = ctx.validate.id(source.studentId);
      const texts = ctx.dict().planner.homeworkPlans.new;
      const member = (student: MockUser) => ({ id: student.id, name: student.name, login: q.namesakeLogin(student.id), aiByNoteOnly: aiByNoteOnly(student.id) });
      const aiAvailable = plannerAvailable("HOMEWORK");

      if (lessonId) {
        const lesson = ctx.guard.lesson(user, lessonId, "LESSON");
        let members = q.participants(lesson.id).flatMap((participant) => {
          const student = q.student(participant.studentId);
          return student ? [member(student)] : [];
        });
        // Entry from a student card: homework from the lesson for that student only.
        if (studentId) {
          members = members.filter((member) => member.id === studentId);
          if (members.length === 0) throw errors.notFound("studentNotFound");
        }
        return {
          kicker: format(texts.afterLesson, { title: ctx.titles.lesson(lesson) }),
          members,
          sourceLessonId: lesson.id,
          topics: composeTopics(members.length === 1 ? members[0]!.id : null),
          aiAvailable,
        };
      }
      // SPEC-GAP: without either parameter the site page is a plain 404; the first entity of the
      // contract's error list stands in for it.
      if (!studentId) throw errors.notFound("lessonNotFound");
      const student = ctx.guard.student(user, studentId);
      return { kicker: null, members: [member(student)], sourceLessonId: null, topics: composeTopics(student.id), aiAvailable };
    },

    async createHomeworkPlan(input) {
      const user = auth.requireStaff();
      limits.enforce("api:homework-plan");
      const body = (input ?? {}) as Partial<typeof input>;

      // The body first — a deadline in the future (the date of the next lesson) — then the students.
      // Topics are not chosen: the generation resolves them from `teacherNote` (legacy `topicId(s)` are kept).
      const params = normalizeHomeworkParams(body, ctx.nowDate());
      if (!params) {
        return errors.fail({ status: 400, code: "topicAndDeadlineRequired", message: (dict) => dict.apiPlanner.homeworkPlans.topicAndDeadlineRequired });
      }
      const topicIds = params.topicIds.filter((id) => q.topic(id) !== undefined);
      // Explicit topics come from old clients only; a missing one is refused, not dropped — the pick would
      // otherwise run on the remaining topics while the teacher waits for all of them.
      if (topicIds.length !== params.topicIds.length) throw errors.notFound("topicNotFound");
      const mainTopic = q.topic(topicIds[0] ?? null);
      const studentIds = resolveStudents(body.studentIds);
      if (studentIds.length === 0) {
        return errors.fail({ status: 400, code: "selectAtLeastOneStudent", message: (dict) => dict.apiPlanner.lessons.selectAtLeastOneStudent });
      }
      if (studentIds.length > LIMITS.maxStudentsPerLesson) {
        return errors.fail({
          status: 400,
          code: "tooManyStudents",
          message: (dict) => dict.apiPlanner.homeworkPlans.tooManyStudents,
          params: { max: LIMITS.maxStudentsPerLesson },
        });
      }

      // An array — a set picked by hand, in the order the student will see it; without one the AI selects.
      const manual = Array.isArray(body.numberIds);
      const numberIds = (manual ? ctx.validate.ids(body.numberIds) : [])
        .flatMap((id) => q.number(id) ?? [])
        .sort((left, right) => compareHomeworkNumbers(left.number, right.number))
        .map((number) => number.id);
      if (manual && numberIds.length === 0) {
        return errors.fail({ status: 400, code: "pickNumbers", message: (dict) => dict.apiPlanner.homeworkPlans.pickNumbers });
      }
      // Refused, never cut: the teacher would not notice the numbers that are missing.
      if (planItemsOverLimit({ main: numberIds.length, extra: 0 })) {
        return errors.fail({
          status: 400,
          code: "tooManyMain",
          message: (dict) => dict.apiPlanner.lessonItems.tooManyMain,
          params: { max: LIMITS.maxItemsPerPart },
        });
      }

      const deadlineAt = params.deadlineAt.toISOString();
      // «ДЗ · Тема»; the generation sets the main topic later and the title follows it.
      const autoTitle = !params.title;
      const title = params.title || homeworkDraftAutoTitle(mainTopic?.title ?? null, ctx.dict().apiPlanner.homeworkPlans).slice(0, LIMITS.maxTitleLength);
      // The source lesson is kept only when the caller leads it; otherwise silently dropped.
      const source = q.lesson(params.sourceLessonId);
      const sourceLessonId = source && source.kind === "LESSON" && leads(user, source) ? source.id : null;

      const { plan, participantIds } = store.transaction(() => {
        const now = ctx.nowIso();
        const row = store.lessons.insert({
          id: store.nextId("hp"),
          title,
          autoTitle,
          subject: mainTopic?.subject ?? "MATH",
          teacherId: user.id,
          isOpen: false,
          capacity: null,
          topicId: mainTopic?.id ?? null,
          status: "PLANNED",
          kind: "HOMEWORK",
          deadlineAt,
          durationMinutes: LIMITS.lessonDurationMinutes.default,
          planParams: {
            // Only the teacher's own title: an issued homework gets it, never the automatic one of the draft.
            title: params.title,
            topicId: mainTopic?.id ?? null,
            topicIds,
            deadlineAt,
            teacherNote: params.teacherNote,
            sourceLessonId,
            dailyMinutes: params.dailyMinutes,
            outputLocale: ctx.locale(),
          },
          startsAt: null,
          startedAt: null,
          finishedAt: null,
          goneAttendance: [],
          createdAt: now,
          updatedAt: now,
        });
        // No speed overrides in a draft: the generator reads the profile. A set picked by hand is ready at once.
        const ids = studentIds.map((studentId) => insertParticipant(row.id, studentId, manual ? { planGeneratedAt: now } : {}).id);
        for (const participantId of ids) {
          for (const [order, homeworkNumberId] of numberIds.entries()) {
            store.lessonItems.insert({
              id: store.nextId("li"),
              participantId,
              homeworkNumberId,
              order,
              reason: "NEW",
              forReview: false,
              minutes: null,
              comment: null,
              isExtra: false,
              result: null,
              createdAt: now,
            });
          }
        }
        refreshDraftTopic(row.id);
        return { plan: row, participantIds: ids };
      });

      return { planId: plan.id, plan: manual ? "skipped" : startPlans(plan, participantIds, user) };
    },

    async getHomeworkPlanBoard(planId) {
      const user = auth.requireStaff();
      const plan = ctx.guard.lesson(user, planId, "HOMEWORK");
      // Null before the first generation (and after the main topic was deleted).
      const topic = q.topic(plan.topicId);
      const sourceId = plan.planParams && "sourceLessonId" in plan.planParams ? plan.planParams.sourceLessonId : null;
      const source = q.lesson(sourceId);
      const sourceVisible = source !== undefined && source.kind === "LESSON" && leads(user, source);
      // The topics of the draft, the main one first: they stand first in the number picker.
      const topicIds: string[] = topic ? [topic.id] : [];

      const participants: HomeworkPlanParticipant[] = q
        .participants(plan.id)
        .map((participant) => {
          if (participant.issuedAssignmentId === null) touchPending(participant);
          const items: HomeworkPlanItem[] = boardItems(plan, participant)
            .filter((item) => !item.isExtra)
            .sort((left, right) => compareHomeworkNumbers(left.number, right.number))
            .map((item) => {
              const topicId = q.number(item.homeworkNumberId)?.topicId;
              if (topicId && !topicIds.includes(topicId)) topicIds.push(topicId);
              return {
                id: item.id,
                homeworkNumberId: item.homeworkNumberId,
                number: item.number,
                conditionLatex: item.conditionLatex,
                reason: item.reason,
                studentStatus: item.studentStatus,
              };
            });
          const statuses: Record<string, HomeworkNumberStatus> = {};
          for (const [homeworkNumberId, status] of q.statusMap(participant.studentId)) if (status) statuses[homeworkNumberId] = status;
          return {
            id: participant.id,
            studentId: participant.studentId,
            studentName: studentName(participant.studentId),
            studentLogin: q.namesakeLogin(participant.studentId),
            planSummary: participant.planSummary,
            planGeneratedAt: participant.planGeneratedAt,
            planError: participant.planError,
            planRequestedAt: participant.updatedAt,
            editedAfterPlan: editedAfterPlan(plan.planParams, participant),
            issuedAssignmentId: participant.issuedAssignmentId,
            issuedAt: participant.issuedAt,
            createdAt: participant.createdAt,
            items,
            statuses,
            inHomeworkUntil: q.activeHomeworkUntil(participant.studentId),
            aiByNoteOnly: aiByNoteOnly(participant.studentId),
          };
        });

      return {
        serverNow: ctx.nowIso(),
        id: plan.id,
        title: plan.title,
        topicId: topic?.id ?? null,
        topicIds,
        deadlineAt: plan.deadlineAt,
        sourceLesson: source && sourceVisible ? { id: source.id, title: ctx.titles.lesson(source) } : null,
        aiAvailable: plannerAvailable("HOMEWORK"),
        participants,
      };
    },

    async setHomeworkPlanDeadline(planId, deadlineInput) {
      const user = auth.requireStaff();
      limits.enforce("api:homework-plan#issue-delete");
      // The body is read before the draft is looked up, as the site's handler does.
      const deadline = typeof deadlineInput === "string" ? new Date(deadlineInput) : null;
      if (!deadline || !isStorableDate(deadline) || deadline.getTime() <= ctx.now()) {
        return errors.fail({ status: 400, code: "topicAndDeadlineRequired", message: (dict) => dict.apiPlanner.homeworkPlans.topicAndDeadlineRequired });
      }
      const plan = ctx.guard.lesson(user, planId, "HOMEWORK");
      const deadlineAt = deadline.toISOString();
      // `planParams.deadlineAt` stays as it was: the pick and the issue read the column. Homework already issued from the
      // draft keeps its own deadline — it is the students' now.
      store.lessons.update(plan.id, { deadlineAt, updatedAt: ctx.nowIso() });
      return { deadlineAt };
    },

    async getHomeworkPlanStatus(planId) {
      const user = auth.requireStaff();
      const plan = ctx.guard.lesson(user, planId, "HOMEWORK");
      const participants = q.participants(plan.id).map((participant) => {
        if (participant.issuedAssignmentId === null) touchPending(participant);
        return {
          participantId: participant.id,
          studentId: participant.studentId,
          name: studentName(participant.studentId),
          planGeneratedAt: participant.planGeneratedAt,
          planError: participant.planError,
          issuedAssignmentId: participant.issuedAssignmentId,
          issuedAt: participant.issuedAt,
          itemsCount: store.lessonItems.by("participantId", participant.id).length,
        };
      });
      const ready = participants.filter((participant) => participant.planGeneratedAt !== null).length;
      const failed = participants.filter((participant) => participant.planGeneratedAt === null && participant.planError !== null).length;
      const issued = participants.filter((participant) => participant.issuedAssignmentId !== null).length;
      return { total: participants.length, ready, failed, issued, pending: participants.length - ready - failed, participants };
    },

    async issueHomeworkPlan(planId, participantIds) {
      const user = auth.requireStaff();
      limits.enforce("api:homework-plan#issue-delete");
      const plan = ctx.guard.lesson(user, planId, "HOMEWORK");
      const texts = ctx.dict().apiPlanner.homeworkPlanIssue;
      const { topicId, deadlineAt } = plan;
      if (!deadlineAt) {
        return errors.fail({ status: 400, code: "missingTopicOrDeadline", message: texts.missingTopicOrDeadline });
      }
      if (new Date(deadlineAt).getTime() <= ctx.now()) {
        return errors.fail({ status: 400, code: "deadlinePassed", message: texts.deadlinePassed });
      }

      // An empty / missing list = every participant; per participant the outcome is independent.
      const requested = ctx.validate.ids(participantIds);
      const targets = q.participants(plan.id).filter((participant) => requested.length === 0 || requested.includes(participant.id));
      // «ДЗ · Тема» is the draft's own name: the homework gets none and is shown as «ДЗ N · Тема».
      const title = plan.autoTitle ? null : plan.planParams?.title || plan.title;

      const issued: IssueResult["issued"] = [];
      const failed: IssueResult["failed"] = [];
      for (const participant of targets) {
        const who = { participantId: participant.id, studentId: participant.studentId, name: studentName(participant.studentId) };
        // Idempotent: an issued participant (by the STORED stamp) is skipped silently.
        if (participant.issuedAssignmentId !== null) continue;
        // «Подобрать заново» has been pressed: the numbers that lie there are about to change, and he would get the wrong set (101 R24).
        if (isPlanRunning({ ...participant, requestedAt: participant.updatedAt }, ctx.now())) {
          failed.push({ ...who, code: "planRunning", message: texts.planRunning });
          continue;
        }
        const homeworkNumberIds = q.items(participant.id).map((item) => item.homeworkNumberId);
        if (homeworkNumberIds.length === 0) {
          failed.push({ ...who, code: "emptySet", message: texts.emptySet });
          continue;
        }
        try {
          const result = ctx.homework.issue({
            studentId: participant.studentId,
            issuedBy: user,
            topicId: topicId ?? undefined,
            homeworkNumberIds,
            deadlineAt,
            title,
            planParticipantId: participant.id,
          });
          if (result.ok) {
            issued.push({ ...who, assignmentId: result.assignmentId });
          } else if (result.code !== "alreadyIssued") {
            // The limit of 100 numbers is out of reach of a draft (≤ 40 + 40); the contract names no code for it here.
            const code = result.code === "tooManyHomeworkNumbers" ? "invalidData" : result.code;
            failed.push({ ...who, code, message: result.message, ...(result.conflictNumbers ? { conflictNumbers: result.conflictNumbers } : {}) });
          }
        } catch {
          failed.push({ ...who, code: "internalError", message: texts.internalError });
        }
      }

      return { issued, failed };
    },

    async deleteHomeworkPlan(planId) {
      const user = auth.requireStaff();
      limits.enforce("api:homework-plan#issue-delete");
      const plan = ctx.guard.lesson(user, planId, "HOMEWORK");
      // Homework already issued from the draft stays with the students.
      removeLesson(plan.id);
    },

    // ───────────────────────────── schedule, open lessons, leaders ─────────────────────────────

    async getSchedule(opts) {
      // A developer reads the calendar of the whole platform through `getPlatformSchedule` (96 R26).
      const user = auth.requireTeacher();
      ctx.throwIfAborted(opts?.signal);
      const now = ctx.now();
      // Open lessons are seen by everybody; an individual lesson by its leaders.
      const visible = store.lessons.filter((lesson) => lesson.kind === "LESSON" && lesson.startsAt !== null && (lesson.isOpen || q.isLessonLedBy(lesson, user.id)));
      // Past and upcoming are taken apart: one limit over the whole list would be eaten by the past on a busy platform.
      const past = visible
        .filter((lesson) => startOf(lesson) >= now - SCHEDULE_PAST_WINDOW_MS && startOf(lesson) < now)
        .sort((left, right) => startOf(right) - startOf(left) || right.id.localeCompare(left.id))
        .slice(0, SCHEDULE_MAX_PAST_LESSONS)
        .reverse();
      const upcoming = visible
        .filter((lesson) => startOf(lesson) >= now)
        .sort(byStart)
        .slice(0, SCHEDULE_MAX_UPCOMING_LESSONS);
      return { serverNow: ctx.nowIso(), lessons: [...past, ...upcoming].map((lesson) => scheduleRow(user, lesson)) };
    },

    async getPlatformSchedule(query, opts) {
      const user = auth.requireDeveloper();
      ctx.throwIfAborted(opts?.signal);
      const now = ctx.now();
      // Rubbish in the query means today; days and months are the viewer's (the device zone, 94 R1).
      const raw = (query ?? {}) as Partial<typeof query>;
      const address = parseScheduleAddress(
        {
          day: typeof raw.day === "string" ? raw.day : undefined,
          month: typeof raw.month === "string" ? raw.month : undefined,
          show: typeof raw.show === "number" ? String(raw.show) : undefined,
        },
        zonedDayKey(now, DEVICE_ZONE),
      );
      const day = daySpan(address.dayKey, DEVICE_ZONE);
      const inSpan = (span: TimeSpan) => (lesson: Lesson) => startOf(lesson) >= span.from.getTime() && startOf(lesson) < span.to.getTime();
      const inDay = inSpan(day);
      // [MOBILE] The whole drawn grid, not the month alone: 2 January stands pale in the last week of December, and its lesson has a dot there (102 · 4.9).
      const drawn = drawnSpan(calendarWeeks(address.month));
      const inGrid = inSpan({ from: daySpan(drawn.from, DEVICE_ZONE).from, to: daySpan(drawn.to, DEVICE_ZONE).to });
      const lessons = store.lessons.filter((lesson) => lesson.kind === "LESSON" && lesson.startsAt !== null).sort(byStart);
      // Running and coming ones; the running stand first by themselves — they started earlier.
      const ahead = lessons.filter((lesson) => !inDay(lesson) && deriveScheduledLessonStatus(lesson, now) !== "FINISHED");
      return {
        serverNow: ctx.nowIso(),
        day: address.dayKey,
        month: `${address.month.year}-${String(address.month.monthIndex + 1).padStart(2, "0")}`,
        counts: countByDay(
          lessons.filter(inGrid).map((lesson) => ({ startsAt: new Date(startOf(lesson)), count: 1 })),
          DEVICE_ZONE,
        ),
        lessons: lessons
          .filter(inDay)
          .slice(0, SCHEDULE_MAX_DAY_LESSONS)
          .map((lesson) => scheduleRow(user, lesson)),
        upcoming: { lessons: ahead.slice(0, address.show).map((lesson) => scheduleRow(user, lesson)), total: ahead.length },
      };
    },

    async createOpenLesson(input) {
      const user = auth.requireStaff();
      limits.enforce("api:open-lesson-create");
      const body = (input ?? {}) as Partial<typeof input>;
      // Nobody signs up for a lesson in the past: it is almost always a typo in the date. A time that is no time at all —
      // a year outside 2000–2100 included — is «no time» here.
      const start = parseFutureStartsAt(body.startsAt, ctx.now());
      if (!start.ok) {
        return start.error === "past"
          ? errors.fail({ status: 400, code: "startsAtInPast", message: (dict) => dict.apiPlanner.openLessons.startsAtInPast })
          : errors.fail({ status: 400, code: "startsAtRequired", message: (dict) => dict.apiPlanner.openLessons.startsAtRequired });
      }
      const startsAt = start.startsAt.toISOString();
      const params = normalizePlanParams({ title: body.title, durationMinutes: body.durationMinutes, teacherNote: body.teacherNote });
      const capacity = normalizeCapacity(body.capacity) ?? OPEN_LESSON_DEFAULT_CAPACITY;
      const autoTitle = !params.title;
      const title = params.title || lessonAutoTitle({ subject: "MATH", startsAt: new Date(startsAt) }, ctx.dict().lessonTitle, ctx.locale());

      // A teacher leads what he creates; the developer creates a leaderless lesson or names a teacher at once.
      let teacherId: string | null = user.role === "TEACHER" ? user.id : null;
      const requested = user.role === "DEVELOPER" ? ctx.validate.id(body.teacherId) : null;
      if (requested) {
        if (!q.teacher(requested)) throw errors.notFound("teacherNotFound", (dict) => dict.apiPlanner.openLessons.teacherNotFound);
        teacherId = requested;
      }

      const now = ctx.nowIso();
      const lesson = store.lessons.insert({
        id: store.nextId("les"),
        title,
        autoTitle,
        subject: "MATH",
        teacherId,
        isOpen: true,
        capacity,
        topicId: null,
        status: "PLANNED",
        kind: "LESSON",
        deadlineAt: null,
        durationMinutes: params.durationMinutes,
        // No topics: students come at different levels, each gets own numbers from the leader.
        planParams: { title, durationMinutes: params.durationMinutes, topicIds: [], teacherNote: params.teacherNote, outputLocale: ctx.locale() },
        startsAt,
        startedAt: null,
        finishedAt: null,
        goneAttendance: [],
        createdAt: now,
        updatedAt: now,
      });
      ctx.announceScheduleChange(lesson.id);
      ctx.audit.write({
        category: "DATA",
        action: "lesson.open_create",
        actor: user,
        targetType: "Lesson",
        targetId: lesson.id,
        targetLabel: title,
        text: { key: "lesson.open_created", params: { startsAt, capacity } },
      });
      return { lessonId: lesson.id, title };
    },

    async takeLessonLead(lessonId) {
      // A developer does not lead lessons: he creates them and opens any board.
      const user = auth.requireTeacher();
      limits.enforce("api:open-lesson-lead");
      const lesson = openLessonRow(lessonId);
      const coTeacherIds = q.coTeacherIds(lesson.id);
      const state = resolveLeadState({ status: deriveScheduledLessonStatus(lesson, ctx.now()), teacherId: lesson.teacherId, coTeacherIds, viewerId: user.id });
      if (state === "taken" || state === "none") {
        return errors.fail({ status: 409, code: "leadClosed", message: (dict) => dict.apiPlanner.openLessons.leadClosed });
      }
      // Already a leader: nothing to do (a double tap).
      if (state === "release" || state === "own") return;
      // The calls run one after another, like the site's row lock: the first of two takes the lesson, the second
      // joins as a co-leader.
      store.transaction(() => {
        const now = ctx.nowIso();
        if (lesson.teacherId === null) {
          // No primary (also when he was deleted and co-leaders stayed).
          store.lessons.update(lesson.id, { teacherId: user.id, updatedAt: now });
          return;
        }
        if (lessonLeaderIds({ teacherId: lesson.teacherId, coTeacherIds }).length >= LIMITS.maxLessonLeaders) {
          errors.fail({ status: 409, code: "leadersFull", message: (dict) => dict.apiPlanner.openLessons.leadersFull });
        }
        store.coTeachers.insert({ id: compositeId(lesson.id, user.id), lessonId: lesson.id, teacherId: user.id, createdAt: now });
      });
      ctx.board.recheck(lesson.id);
      ctx.announceScheduleChange(lesson.id);
      ctx.audit.write({ category: "DATA", action: "lesson.lead_take", actor: user, targetType: "Lesson", targetId: lesson.id, targetLabel: lesson.title, text: { key: "lesson.lead_taken" } });
    },

    async releaseLessonLead(lessonId) {
      const user = auth.requireTeacher();
      limits.enforce("api:open-lesson-lead");
      const lesson = openLessonRow(lessonId);
      const coTeacherIds = q.coTeacherIds(lesson.id);
      const isPrimary = lesson.teacherId === user.id;
      if (!isPrimary && !coTeacherIds.includes(user.id)) throw errors.notFound("lessonNotFound");
      if (deriveScheduledLessonStatus(lesson, ctx.now()) !== "PLANNED") {
        return errors.fail({ status: 409, code: "releaseClosed", message: (dict) => dict.apiPlanner.openLessons.releaseClosed });
      }
      store.transaction(() => {
        const now = ctx.nowIso();
        store.coTeachers.deleteWhere((row) => row.lessonId === lesson.id && row.teacherId === user.id);
        if (!isPrimary) return;
        // The primary left: the co-leader who joined first becomes the primary; nobody left — no leader.
        const heir = coTeacherIds.filter((id) => id !== user.id)[0] ?? null;
        store.lessons.update(lesson.id, { teacherId: heir, updatedAt: now });
        if (heir) store.coTeachers.deleteWhere((row) => row.lessonId === lesson.id && row.teacherId === heir);
      });
      ctx.board.recheck(lesson.id);
      ctx.announceScheduleChange(lesson.id);
      ctx.audit.write({ category: "DATA", action: "lesson.lead_release", actor: user, targetType: "Lesson", targetId: lesson.id, targetLabel: lesson.title, text: { key: "lesson.lead_released" } });
    },

    async setLessonLeaders(lessonId, teacherIdsInput) {
      const user = auth.requireDeveloper();
      limits.enforce("api:lesson-teacher");
      if (!Array.isArray(teacherIdsInput) || !teacherIdsInput.every((id) => typeof id === "string")) throw errors.invalidData();
      const leaderIds = Array.from(new Set(teacherIdsInput.map((id) => id.trim()).filter(Boolean)));
      if (leaderIds.length > LIMITS.maxLessonLeaders) {
        return errors.fail({ status: 400, code: "tooManyLeaders", message: (dict) => dict.apiPlanner.openLessons.tooManyLeaders });
      }
      // Any lesson or draft, at any time: lessons left without a leader are handed over this way.
      const lesson = q.lesson(lessonId);
      if (!lesson) throw errors.notFound("lessonNotFound");
      const previous = q.leaderIds(lesson);
      // Only a teacher can be assigned. But a lesson the developer created for himself is led by him: he stays among the
      // leaders when a teacher is added, until he is taken off.
      const teachers = leaderIds.map((id) => {
        const leader = q.user(id);
        return leader && (leader.role === "TEACHER" || (leader.role === "DEVELOPER" && previous.includes(id))) ? leader : undefined;
      });
      if (teachers.some((teacher) => teacher === undefined)) {
        return errors.fail({ status: 400, code: "teacherNotFound", message: (dict) => dict.apiPlanner.openLessons.teacherNotFound });
      }
      const [primaryId = null, ...coIds] = leaderIds;
      store.transaction(() => {
        const now = ctx.nowIso();
        if (lesson.teacherId !== primaryId) store.lessons.update(lesson.id, { teacherId: primaryId, updatedAt: now });
        store.coTeachers.deleteWhere((row) => row.lessonId === lesson.id && !coIds.includes(row.teacherId));
        // `createdAt` orders the co-leaders: the order of the list is kept.
        const base = ctx.now();
        coIds.forEach((teacherId, index) => {
          const existing = store.coTeachers.findUnique("lessonTeacher", compositeId(lesson.id, teacherId));
          const createdAt = new Date(base + index).toISOString();
          if (existing) store.coTeachers.update(existing.id, { createdAt });
          else store.coTeachers.insert({ id: compositeId(lesson.id, teacherId), lessonId: lesson.id, teacherId, createdAt });
        });
      });
      ctx.board.recheck(lesson.id);
      ctx.announceScheduleChange(lesson.id);
      const changed = leaderIds.length !== previous.length || leaderIds.some((id, index) => id !== previous[index]);
      if (changed) {
        ctx.audit.write({
          category: "DATA",
          action: leaderIds.length ? "lesson.lead_assign" : "lesson.lead_clear",
          actor: user,
          targetType: "Lesson",
          targetId: lesson.id,
          targetLabel: lesson.title,
          text: leaderIds.length
            ? { key: "lesson.lead_assigned", params: { name: teachers.map((teacher) => teacher?.name ?? "").join(", ") } }
            : { key: "lesson.lead_cleared" },
        });
      }
      return { teacherIds: leaderIds, teacherId: leaderIds[0] ?? null };
    },

    async decideJoinRequest(lessonId, requestId, decision) {
      const user = auth.requireStaff();
      limits.enforce("api:lesson-join-decisions");
      if (decision !== "approve" && decision !== "decline") throw errors.invalidData();
      // A foreign lesson reads as a missing one for a teacher.
      const lesson = q.lesson(lessonId);
      if (!lesson || !lesson.isOpen || lesson.kind !== "LESSON" || !leads(user, lesson)) throw errors.notFound("lessonNotFound");
      const request = store.joinRequests.get(requestId);
      if (!request || request.lessonId !== lesson.id) throw errors.notFound("joinRequestNotFound");
      if (request.status !== "PENDING") {
        return errors.fail({ status: 409, code: "joinRequestDecided", message: (dict) => dict.apiPlanner.joinRequest.decided });
      }
      // One step under the lesson "lock": the seat count and the new participant cannot race another decision.
      store.transaction(() => {
        const now = ctx.nowIso();
        if (decision === "approve") {
          // Letting in works while the lesson is open for work (the 20 minutes after the end included).
          if (deriveLessonStatus(lesson, ctx.now()) !== "ACTIVE") {
            errors.fail({ status: 409, code: "lessonEnded", message: (dict) => dict.apiPlanner.joinRequest.finished });
          }
          if (!q.participantOf(lesson.id, request.studentId)) {
            if (seatsLeft(lesson.capacity, store.participants.by("lessonId", lesson.id).length) === 0) {
              errors.fail({ status: 409, code: "noSeatsLeft", message: (dict) => dict.apiPlanner.joinRequest.full });
            }
            // «Ready» at once, like a sign-up: the leader gives the numbers on the board.
            insertParticipant(lesson.id, request.studentId, { planGeneratedAt: now });
          }
        }
        store.joinRequests.update(request.id, { status: decision === "approve" ? "APPROVED" : "DECLINED", decidedAt: now });
      });
      // The whiteboard is open already: who was let in has his sheet there at once.
      if (decision === "approve") ctx.board.giveSheets(lesson.id);
      ctx.announceScheduleChange(lesson.id);
      ctx.emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId, studentId: request.studentId });
      // The bell: the «Занятие» tab refreshes by itself only while the student sits on it. Never fails the decision.
      ctx.notify.lessonJoinDecided(request.studentId, lesson, decision);
      const student = studentName(request.studentId);
      ctx.audit.write({
        category: "DATA",
        action: "open_lesson.join_decide",
        actor: user,
        targetType: "Lesson",
        targetId: lesson.id,
        targetLabel: lesson.title,
        text: {
          key: decision === "approve" ? "open_lesson.join_approved" : "open_lesson.join_declined",
          params: { title: lesson.title, startsAt: lesson.startsAt, name: student },
        },
        meta: { lessonId: lesson.id, studentId: request.studentId, requestId: request.id, decision },
      });
    },

    async setAttendance(lessonId, participantId, attendance) {
      const user = auth.requireStaff();
      limits.enforce("api:lesson-attendance");

      if (!ctx.validate.oneOf(attendance, ATTENDANCE_STATUSES)) {
        return errors.fail({ status: 400, code: "invalidMark", message: (dict) => dict.apiPlanner.attendance.invalidMark });
      }

      // A draft and a lesson the caller does not lead read as "not found".
      const participant = q.participant(participantId);
      const lesson = participant ? q.lesson(participant.lessonId) : undefined;
      if (!participant || !lesson || lesson.id !== lessonId || lesson.kind !== "LESSON" || !leads(user, lesson)) {
        throw errors.notFound("participantNotFound", (dict) => dict.apiPlanner.attendance.participantNotFound);
      }

      // Only the mark changes: `joinedAt`, results and progress are untouched; any lesson status is allowed.
      store.participants.update(participant.id, { attendance, updatedAt: ctx.nowIso() });
      ctx.lessonCalls.refresh(lesson.id);
      ctx.emit({ kind: "lesson-activity", lessonId: lesson.id, teacherId: lesson.teacherId, studentId: participant.studentId });
      // The chip cycles (был → опоздал → не был …): a series of taps is one journal row.
      ctx.audit.write({
        category: "DATA",
        action: "lesson.attendance",
        actor: user,
        targetType: "LessonParticipant",
        targetId: participant.id,
        targetLabel: lesson.title,
        text: { key: "lesson.attendance", params: { name: studentName(participant.studentId), status: attendance } },
        meta: { lessonId: lesson.id, studentId: participant.studentId, attendance },
        merge: { windowMs: ATTENDANCE_MERGE_WINDOW_MS },
      });
      return { attendance };
    },
  };
}
