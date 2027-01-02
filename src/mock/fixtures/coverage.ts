/**
 * The executable coverage checklist (docs/spec/09-data-i18n-math.md §2.13 extended by 90-addendum-6 §10,
 * decision D8): every state the screens must be able to show, and how the mock reaches it —
 * - `fixture`: stored rows show it on a freshly seeded store (`check` proves it);
 * - `script`: a fixed sequence of user actions on named fixtures produces it (`steps`);
 * - `control`: a mock control forces it (`control`).
 *
 * `tests/mock-fixtures.test.ts` seeds a store with a fixed clock and asserts the `check` of every fixture
 * row. Adding a required state = adding a row and, if the predicate fails, a fixture.
 */
import type { HomeworkAssignment, Lesson, LessonParticipant } from "@/api/types";
import { PLAN_ERROR_CODES, PLAN_ERROR_PREFIX } from "@/api/types";
import { shortenRecognizedAnswer } from "@/domain/latex-inline";
import { lessonCallPhase, lessonCallsEnabled, seatsExceedCall } from "@/domain/lesson-call";
import { UNMARKED_SUBMISSION_MS, computeIdleLevel, isCheckSkipped, isExtraPartUnlocked, isLessonItemClosed, lastLessonMark } from "@/domain/lesson-live";
import { ERRORS_JOURNAL } from "@/domain/developer-alerts";
import { journalWhere, parseJournalFilters } from "@/domain/journal-query";
import { deriveLessonStatus } from "@/domain/lesson-status";
import { DAY_MS, calendarDaysBetweenMsk, isSameMskDay } from "@/domain/moscow-time";
import { numberLevel } from "@/domain/number-level";
import { resolveParentCallReminder, summarizeDueParentCalls } from "@/domain/parent-call-state";
import { isPasswordFromName } from "@/domain/password-policy";
import { aiMode } from "@/domain/consent";
import { classifySolutionCheckError } from "@/domain/solution-check-error-text";
import { toStudentFacingResults } from "@/domain/solution-check-student-view";
import { countLiveLessons } from "@/domain/developer-stats";
import { guessNameGender } from "@/domain/person-name";
import { NEXT_LESSON_WINDOW_MS } from "@/domain/student-row-details";
import { computeStudentStreak } from "@/domain/student-streak";
import { isUpcomingFocusLesson } from "@/domain/teacher-focus";
import { itemBounds, whiteboardPdfExpiresAt, whiteboardPhase, whiteboardWindow } from "@/domain/whiteboard";
import { ownSheets } from "@/domain/whiteboard-owners";
import { fitsSheet } from "@/domain/whiteboard-sheet";
import { getDictionary } from "@/i18n/get-dictionary";

import { MOCK_CLIENT_IP, PINNED_LOGIN, PINNED_PASSWORD_USER_ID, PINNED_REALTIME_USER_ID, type MockControls } from "../controls";
import { answersOf, consentTableRow } from "../rules/consent";
import { legalStatusOf } from "../rules/legal";
import { activityTimesOf } from "../rules/student-activity";
import type { MockStore } from "../store/store";
import { DEMO_PASSWORDS, TOPIC, USER, numberId } from "./ids";
import { PLAN_ERROR_LEGACY_EMPTY } from "./lessons";

export type MockStateKind = "fixture" | "script" | "control";

export type MockCoverageRow = {
  /** Stable name of the state, e.g. `"homework.overdue"`. */
  key: string;
  kind: MockStateKind;
  /** Spec sections that require the state. */
  requiredBy: string[];
  /** Fixture rows involved. */
  fixtureIds: string[];
  /** kind "script": user actions in order. */
  steps?: string[];
  /** kind "control": the control that forces the state (`"exhaust"` = the limiter action, `"settings"` = developer settings). */
  control?: keyof MockControls | "exhaust" | "settings";
  /** kind "fixture": true when a freshly seeded store shows the state at `now` (the seed moment in the test). */
  check?: (store: MockStore, now: number) => boolean;
};

// ───────────────────────────── helpers ─────────────────────────────

/** The row of the table of 100 §4.1 and the student who is in it. */
const CONSENT_ROWS: readonly [row: number, userId: string][] = [
  [1, USER.kirill],
  [2, USER.maria],
  [3, USER.nikita],
  [4, USER.ilya],
  [5, USER.artem],
  [6, USER.sasha],
  [7, USER.sofia],
  [8, USER.egor],
  [9, USER.zakhar],
  [10, USER.orphan],
];

const SOON_MS = 72 * 60 * 60 * 1000;

function statusOf(store: MockStore, studentId: string, label: string) {
  return store.statuses.findUnique("studentNumber", `${studentId}|${numberId(label)}`);
}

function isCompleted(store: MockStore, assignment: HomeworkAssignment): boolean {
  const links = store.homeworkNumbers.by("assignmentId", assignment.id);
  return (
    links.length > 0 &&
    links.every((link) => {
      const status = store.statuses.findUnique("studentNumber", `${assignment.studentId}|${link.homeworkNumberId}`)?.status;
      return status === "GREEN" || status === "YELLOW";
    })
  );
}

function homework(store: MockStore, id: string): HomeworkAssignment {
  const row = store.homeworks.get(id);
  if (!row) throw new Error(`Coverage: fixture homework "${id}" is missing.`);
  return row;
}

function lesson(store: MockStore, id: string): Lesson {
  const row = store.lessons.get(id);
  if (!row) throw new Error(`Coverage: fixture lesson "${id}" is missing.`);
  return row;
}

function participant(store: MockStore, lessonId: string, studentId: string): LessonParticipant {
  const row = store.participants.findUnique("lessonStudent", `${lessonId}|${studentId}`);
  if (!row) throw new Error(`Coverage: participant of "${studentId}" in "${lessonId}" is missing.`);
  return row;
}

const isOverdue = (store: MockStore, id: string, now: number) => {
  const row = homework(store, id);
  return row.deadlineAt !== null && new Date(row.deadlineAt).getTime() < now && !isCompleted(store, row);
};

const checksOf = (store: MockStore, assignmentId: string) =>
  store.homeworkChecks.by("assignmentId", assignmentId).sort((left, right) => right.createdAt.localeCompare(left.createdAt));

/** Items of a participant with their submissions (oldest first), in set order. */
function itemsOf(store: MockStore, participantId: string) {
  return store.lessonItems
    .by("participantId", participantId)
    .sort((left, right) => left.order - right.order)
    .map((item) => {
      const submissions = store.submissions.by("itemId", item.id).sort((left, right) => left.submittedAt.localeCompare(right.submittedAt));
      const done = submissions.filter((submission) => submission.status === "DONE");
      return { item, submissions, latest: submissions[submissions.length - 1], latestVerdict: done[done.length - 1]?.verdict ?? null };
    });
}

function lastActivity(store: MockStore, row: LessonParticipant): number | null {
  const times = itemsOf(store, row.id).flatMap((entry) => entry.submissions.map((submission) => new Date(submission.submittedAt).getTime()));
  if (row.joinedAt) times.push(new Date(row.joinedAt).getTime());
  return times.length > 0 ? Math.max(...times) : null;
}

const planCode = (row: LessonParticipant) => (row.planError?.startsWith(PLAN_ERROR_PREFIX) ? row.planError.slice(PLAN_ERROR_PREFIX.length) : null);

const isPending = (row: LessonParticipant) => row.planGeneratedAt === null && row.planError === null;

const streakOf = (store: MockStore, studentId: string, now: number) =>
  computeStudentStreak(
    store.statuses.by("studentId", studentId).map((row) => ({ status: row.status, statusChangedAt: row.statusChangedAt, updatedAt: row.updatedAt })),
    now,
    "ru",
  );

function reminderOf(store: MockStore, studentId: string, now: number) {
  const student = store.users.get(studentId)!;
  const reached = store.parentCalls
    .by("studentId", studentId)
    .filter((call) => call.outcome === "REACHED")
    .sort((left, right) => right.calledAt.localeCompare(left.calledAt))[0];
  return resolveParentCallReminder({
    lastReachedAt: reached ? new Date(reached.calledAt) : null,
    studentCreatedAt: new Date(student.createdAt),
    now: new Date(now),
  });
}

const fileOfTopic = (store: MockStore, topicId: string, kind: "theoryFileId" | "homeworkFileId" | "answersFileId") =>
  store.files.get(store.topics.get(topicId)?.[kind]);

const ms = (value: string | null | undefined) => (value ? Date.parse(value) : Number.NaN);

const daysBefore = (now: number, days: number) => now - days * DAY_MS;

/** When the statistics saw a student last (`rules/student-activity.ts`, without the marks that have no history). */
function lastActiveAt(store: MockStore, studentId: string, now: number): number | null {
  const times = activityTimesOf(store, studentId, Number.NEGATIVE_INFINITY, now + 1);
  return times.length > 0 ? Math.max(...times) : null;
}

/** A lesson the statistics count as held: it has participants and is over. */
const isHeld = (store: MockStore, row: Lesson, now: number) =>
  row.kind === "LESSON" && store.participants.by("lessonId", row.id).length > 0 && deriveLessonStatus(row, now) === "FINISHED";

/** Numbers of a student marked within `days` (by `statusChangedAt`), and the red ones among them. */
function recentMarks(store: MockStore, studentId: string, now: number, days: number) {
  const marked = store.statuses
    .by("studentId", studentId)
    .filter((row) => row.status !== null && row.statusChangedAt !== null && ms(row.statusChangedAt) > daysBefore(now, days) && ms(row.statusChangedAt) <= now);
  return { marked: marked.length, red: marked.filter((row) => row.status === "RED").length };
}

/** The latest check of a homework as the student reads it (`toStudentFacingResults` with the reference answers). */
function studentViewOf(store: MockStore, assignmentId: string) {
  const check = checksOf(store, assignmentId)[0];
  const numberOf = (id: string) => store.numbers.get(id)!;
  const results = check ? store.homeworkCheckResults.by("checkId", check.id) : [];
  return toStudentFacingResults(
    results.map((row) => ({ ...row, number: numberOf(row.homeworkNumberId).number })),
    "ru",
    store.homeworkNumbers.by("assignmentId", assignmentId).map((link) => ({ number: numberOf(link.homeworkNumberId).number, answerLatex: numberOf(link.homeworkNumberId).answerLatex })),
  );
}

const numberTopics = (store: MockStore, numberIds: readonly string[]) => new Set(numberIds.map((id) => store.numbers.get(id)?.topicId));

const studentNotifications = (store: MockStore, userId: string, type: string) => store.notifications.by("userId", userId).filter((row) => row.type === type);

// ───────────────────────────── the table ─────────────────────────────

export const MOCK_COVERAGE: MockCoverageRow[] = [
  // ── 09 §2.13 ─────────────────────────────────────────────────────────────────────────────────────────
  {
    key: "homework.overdue",
    kind: "fixture",
    requiredBy: ["09 §2.13", "02", "04", "06"],
    fixtureIds: ["hw_ilya_overdue", "hw_kirill_overdue1", "hw_kirill_overdue2"],
    check: (store, now) => ["hw_ilya_overdue", "hw_kirill_overdue1", "hw_kirill_overdue2"].every((id) => isOverdue(store, id, now)),
  },
  {
    key: "homework.completedPastDeadlineIsNotOverdue",
    kind: "fixture",
    requiredBy: ["09 §2.13"],
    fixtureIds: ["hw_ilya_done"],
    check: (store, now) => {
      const row = homework(store, "hw_ilya_done");
      return row.deadlineAt !== null && new Date(row.deadlineAt).getTime() < now && isCompleted(store, row) && !isOverdue(store, row.id, now);
    },
  },
  {
    key: "homework.deadline.todaySoonFarNone",
    kind: "fixture",
    requiredBy: ["09 §2.13", "02 §4.11"],
    fixtureIds: ["hw_ilya_today", "hw_ilya_soon", "hw_ilya_far", "hw_maria_legacy"],
    check: (store, now) => {
      const today = homework(store, "hw_ilya_today").deadlineAt;
      const soon = homework(store, "hw_ilya_soon").deadlineAt;
      const far = homework(store, "hw_ilya_far").deadlineAt;
      return (
        today !== null &&
        isSameMskDay(today, now) &&
        soon !== null &&
        new Date(soon).getTime() > now &&
        new Date(soon).getTime() - now <= SOON_MS &&
        far !== null &&
        new Date(far).getTime() - now > 14 * DAY_MS &&
        homework(store, "hw_maria_legacy").deadlineAt === null
      );
    },
  },
  {
    key: "check.running",
    kind: "fixture",
    requiredBy: ["09 §2.13", "03 §4.3"],
    fixtureIds: ["hw_artem_running"],
    check: (store) => {
      const check = store.homeworkChecks.findUnique("activeSlot", "hw_artem_running|1");
      return (
        check !== undefined &&
        check.status === "CHECKING" &&
        store.rowScripts.has(check.id) &&
        store.jobs.by("refId", check.id).some((job) => job.kind === "homeworkCheck.finish" && job.state === "waiting") &&
        store.homeworkPhotos.by("assignmentId", "hw_artem_running").length === 2
      );
    },
  },
  {
    key: "check.doneVerdicts.doneEmpty.failedClasses",
    kind: "fixture",
    requiredBy: ["09 §2.13", "03 §4.5"],
    fixtureIds: ["hw_ilya_overdue", "hw_ilya_later", "hw_ilya_failed", "hw_ilya_done", "les_live"],
    check: (store) => {
      const overdue = checksOf(store, "hw_ilya_overdue")[0];
      const later = checksOf(store, "hw_ilya_later")[0];
      const classes = new Set<string>(
        [...checksOf(store, "hw_ilya_failed"), ...checksOf(store, "hw_ilya_done")]
          .filter((check) => check.status === "FAILED")
          .map((check) => classifySolutionCheckError(check.error)),
      );
      for (const submission of store.submissions.filter((row) => row.status === "FAILED")) classes.add(classifySolutionCheckError(submission.error));
      return (
        overdue?.status === "DONE" &&
        store.homeworkCheckResults.by("checkId", overdue.id).some((result) => result.verdict === "INCORRECT") &&
        later?.status === "DONE" &&
        store.homeworkCheckResults.by("checkId", later.id).length === 0 &&
        ["quota", "unavailable", "interrupted", "timeout"].every((code) => classes.has(code))
      );
    },
  },
  {
    key: "check.uncertain.copy.injection",
    kind: "fixture",
    requiredBy: ["09 §2.13", "04 §6.8"],
    fixtureIds: ["hw_ilya_uncertain"],
    check: (store) => {
      const check = checksOf(store, "hw_ilya_uncertain")[0];
      const results = check ? store.homeworkCheckResults.by("checkId", check.id) : [];
      return (
        check?.status === "DONE" &&
        results.some((result) => result.verdict === "UNCERTAIN" && result.injectionSuspected && result.injectionNote !== null && result.comment !== null) &&
        results.some((result) => result.verdict === "CORRECT" && result.copySuspected && result.copyReason !== null)
      );
    },
  },
  {
    key: "photos.limitReached.attachedWithoutCheck",
    kind: "fixture",
    requiredBy: ["09 §2.13", "03"],
    fixtureIds: ["hw_polina_limit", "hw_ilya_open"],
    check: (store) =>
      store.homeworkPhotos.by("assignmentId", "hw_polina_limit").length === store.settings.maxPhotosPerAssignment &&
      store.homeworkPhotos.by("assignmentId", "hw_ilya_open").length === 3 &&
      store.homeworkChecks.by("assignmentId", "hw_ilya_open").length === 0,
  },
  {
    key: "status.note",
    kind: "fixture",
    requiredBy: ["09 §2.13", "02"],
    fixtureIds: ["usr_ilya", "num_113"],
    check: (store) => statusOf(store, USER.ilya, "113")?.note === "Перепутал знак при раскрытии скобок",
  },
  {
    key: "lesson.live.everyItemState",
    kind: "fixture",
    requiredBy: ["09 §2.13", "03", "05 §6", "95-sync-student §3.7 F2"],
    fixtureIds: ["les_live"],
    check: (store, now) => {
      const live = lesson(store, "les_live");
      if (live.status !== "PLANNED" || deriveLessonStatus(live, now) !== "ACTIVE" || !live.startsAt) return false;
      const startedAt = new Date(live.startsAt).getTime();
      const idle = (row: LessonParticipant) =>
        computeIdleLevel(
          { lastActivityAt: lastActivity(store, row), lessonStartedAt: startedAt, warnMinutes: store.settings.lessonIdleWarnMinutes, alertMinutes: store.settings.lessonIdleAlertMinutes },
          now,
        ).level;
      const states = (row: LessonParticipant) => itemsOf(store, row.id).map((entry) => ({ isExtra: entry.item.isExtra, result: entry.item.result, latestVerdict: entry.latestVerdict }));

      const artem = participant(store, live.id, USER.artem);
      const polina = participant(store, live.id, USER.polina);
      const kirill = participant(store, live.id, USER.kirill);
      const artemItems = itemsOf(store, artem.id);
      const polinaMain = itemsOf(store, polina.id).filter((entry) => !entry.item.isExtra);

      return (
        // Артём: main part closed → extra unlocked; extra #1 is being checked, extra #2 is open.
        isExtraPartUnlocked(states(artem)) &&
        artemItems.some((entry) => entry.item.isExtra && entry.latest?.status === "CHECKING") &&
        artemItems.some((entry) => entry.item.isExtra && entry.submissions.length === 0) &&
        artemItems.some((entry) => entry.item.result === "PARTIAL") &&
        // Полина: every state of an item; extra part locked; idle "warn".
        !isExtraPartUnlocked(states(polina)) &&
        polinaMain.some((entry) => entry.item.result === "SOLVED") &&
        polinaMain.some((entry) => entry.item.result === "PARTIAL") &&
        polinaMain.some((entry) => entry.item.result === "NOT_SOLVED" && !isLessonItemClosed({ isExtra: false, result: entry.item.result, latestVerdict: entry.latestVerdict })) &&
        polinaMain.some((entry) => entry.item.result === null && entry.latest?.status === "DONE" && entry.latest.verdict === "UNCERTAIN") &&
        polinaMain.some((entry) => entry.latest?.status === "FAILED") &&
        polinaMain.some((entry) => entry.latest?.status === "PENDING") &&
        // Accepted without an AI check: open for another hand-in, waits for the teacher.
        polinaMain.some((entry) => entry.item.result === null && entry.latest !== undefined && isCheckSkipped(entry.latest)) &&
        idle(polina) === "warn" &&
        // Кирилл: has not opened the lesson; idle "alert".
        kirill.joinedAt === null &&
        kirill.attendance === "UNKNOWN" &&
        itemsOf(store, kirill.id).every((entry) => entry.submissions.length === 0) &&
        idle(kirill) === "alert"
      );
    },
  },
  {
    key: "lesson.planned.unscheduled.finished.finishedEarly.needsFinalize",
    kind: "fixture",
    requiredBy: ["09 §2.13", "05 §6", "90-addendum-4 §6"],
    fixtureIds: ["les_tomorrow_group", "les_unscheduled", "les_g1", "les_g2", "les_g3", "les_g4", "les_early", "les_g_unfinalized"],
    check: (store, now) => {
      const early = lesson(store, "les_early");
      const unfinalized = lesson(store, "les_g_unfinalized");
      const polina = itemsOf(store, participant(store, unfinalized.id, USER.polina).id);
      const kirill = participant(store, unfinalized.id, USER.kirill);
      return (
        deriveLessonStatus(lesson(store, "les_tomorrow_group"), now) === "PLANNED" &&
        lesson(store, "les_unscheduled").startsAt === null &&
        ["les_g1", "les_g2", "les_g3", "les_g4"].every((id) => lesson(store, id).status === "FINISHED") &&
        early.finishedAt !== null &&
        early.startsAt !== null &&
        new Date(early.finishedAt).getTime() < new Date(early.startsAt).getTime() + early.durationMinutes * 60_000 &&
        // Stored PLANNED, derived FINISHED, inside the 48-hour window.
        unfinalized.status === "PLANNED" &&
        deriveLessonStatus(unfinalized, now) === "FINISHED" &&
        polina.some((entry) => entry.item.result === null && entry.latest?.verdict === "INCORRECT") &&
        polina.some((entry) => entry.item.result === null && entry.submissions.length === 0) &&
        kirill.joinedAt === null &&
        kirill.attendance === "UNKNOWN"
      );
    },
  },
  {
    key: "plan.generating.ready.failed.stale.manual",
    kind: "fixture",
    requiredBy: ["09 §2.13", "05 §6"],
    fixtureIds: ["les_ilya_tomorrow", "hp_generating", "les_tomorrow_group", "les_unscheduled", "les_stale", "hp_stale", "les_manual"],
    check: (store, now) => {
      const stale = (lessonId: string) =>
        store.participants.by("lessonId", lessonId).every((row) => isPending(row) && now - new Date(row.createdAt).getTime() > 15 * 60_000 && store.jobs.by("refId", row.id).length === 0);
      const generating = (lessonId: string) =>
        store.participants.by("lessonId", lessonId).every((row) => isPending(row) && store.jobs.by("refId", row.id).some((job) => job.kind === "planGeneration") && store.planScripts.has(row.id));
      const unscheduled = store.participants.by("lessonId", "les_unscheduled");
      const manual = participant(store, "les_manual", USER.ilya);
      return (
        generating("les_ilya_tomorrow") &&
        generating("hp_generating") &&
        store.participants.by("lessonId", "les_tomorrow_group").every((row) => row.planGeneratedAt !== null && row.planError === null && store.lessonItems.by("participantId", row.id).length > 0) &&
        unscheduled.some((row) => planCode(row) === "failed") &&
        unscheduled.some((row) => row.planError === PLAN_ERROR_LEGACY_EMPTY) &&
        stale("les_stale") &&
        stale("hp_stale") &&
        manual.planGeneratedAt !== null &&
        manual.planSummary === null &&
        store.lessonItems.by("participantId", manual.id).length === 4
      );
    },
  },
  {
    key: "draft.issued.partly.deadlinePassed",
    kind: "fixture",
    requiredBy: ["09 §2.13", "90-addendum-6 §6.2"],
    fixtureIds: ["hp_issued", "hp_past"],
    check: (store, now) => {
      const artem = participant(store, "hp_issued", USER.artem);
      const polina = participant(store, "hp_issued", USER.polina);
      const past = lesson(store, "hp_past");
      return (
        store.homeworks.has(artem.issuedAssignmentId) &&
        artem.issuedAt !== null &&
        // Her homework was cancelled: a draft again (98 R20). No stamp points at nothing.
        polina.issuedAssignmentId === null &&
        polina.issuedAt === null &&
        store.participants.all().every((row) => row.issuedAssignmentId === null || store.homeworks.has(row.issuedAssignmentId)) &&
        past.kind === "HOMEWORK" &&
        past.deadlineAt !== null &&
        new Date(past.deadlineAt).getTime() < now
      );
    },
  },
  {
    key: "attendance.allValues",
    kind: "fixture",
    requiredBy: ["09 §2.13", "06 §6"],
    fixtureIds: ["les_g1", "les_g2", "les_g3", "les_g4", "les_g_unfinalized", "les_live"],
    check: (store) => {
      const values = new Set<string>(
        ["les_g1", "les_g2", "les_g3", "les_g4", "les_g_unfinalized", "les_live"].flatMap((id) => store.participants.by("lessonId", id).map((row) => row.attendance)),
      );
      return ["PRESENT", "LATE", "ABSENT", "EXCUSED", "UNKNOWN"].every((value) => values.has(value));
    },
  },
  {
    key: "parentCalls.everyState",
    kind: "fixture",
    requiredBy: ["09 §2.10", "06 §6"],
    fixtureIds: ["usr_artem", "usr_kirill", "usr_polina", "usr_ilya", "usr_maria", "usr_dasha", "usr_timur"],
    check: (store, now) => {
      const artem = reminderOf(store, USER.artem, now);
      const kirill = reminderOf(store, USER.kirill, now);
      const polina = reminderOf(store, USER.polina, now);
      const ilya = reminderOf(store, USER.ilya, now);
      const maria = reminderOf(store, USER.maria, now);
      const lastAttempt = store.parentCalls.by("studentId", USER.kirill).sort((left, right) => right.calledAt.localeCompare(left.calledAt))[0];
      return (
        artem.state === "due" &&
        !artem.hasReachedCall &&
        artem.daysSinceAnchor === 35 &&
        kirill.state === "overdue" &&
        kirill.daysSinceAnchor === 50 &&
        lastAttempt?.outcome === "NO_ANSWER" &&
        calendarDaysBetweenMsk(lastAttempt.calledAt, now) === 3 &&
        polina.state === "ok" &&
        polina.daysUntilDue === 20 &&
        store.parentCalls.by("studentId", USER.polina).length === 23 &&
        ilya.state === "ok" &&
        ilya.daysUntilDue === 1 &&
        maria.state === "due" &&
        maria.daysSinceAnchor === 30 &&
        reminderOf(store, USER.dasha, now).daysUntilDue === 25 &&
        reminderOf(store, USER.timur, now).daysUntilDue === 30
      );
    },
  },
  {
    key: "notifications.types.unread.cap.legacy.broadcast",
    kind: "fixture",
    requiredBy: ["09 §2.11", "01 §6.9"],
    fixtureIds: ["usr_ilya", "usr_maria", "usr_anna", "usr_dev", "usr_timur", "usr_olga"],
    check: (store) => {
      const of = (userId: string) => store.notifications.by("userId", userId);
      const types = new Set(store.notifications.all().map((row) => row.type));
      const ilya = of(USER.ilya);
      return (
        ["homework-assigned", "homework-checked", "broadcast", "parent_call_due", "dev_errors", "dev_ai_budget_warn", "dev_ai_budget_out", "dev_stale_checks", "dev_storage"].every((type) => types.has(type)) &&
        // 11 of 09 §2.11 + the four read lesson / gone-homework notices of the 93 sync + the two read ones of the 95 sync
        // (an assigned lesson that was cancelled, the PDF of a board).
        ilya.length === 17 &&
        ilya.filter((row) => row.readAt === null).length === 5 &&
        ilya.some((row) => row.type === "broadcast" && row.params === null && row.href === null) &&
        ilya.some((row) => row.type === "homework-checked" && row.params === null) &&
        // 22 of 09 §2.11 + the declined join request of the 93 sync.
        of(USER.maria).length === 23 &&
        of(USER.maria).every((row) => row.readAt !== null) &&
        of(USER.anna).every((row) => row.type === "homework-submitted") &&
        of(USER.olga).length === 0 &&
        of(USER.dev).filter((row) => row.readAt === null).length === 4 &&
        of(USER.dev).length === 8 &&
        of(USER.timur).length === 0 &&
        of(USER.olga).length === 0
      );
    },
  },
  {
    key: "streak.active.broken.zero",
    kind: "fixture",
    requiredBy: ["09 §2.13", "01 §4.4"],
    fixtureIds: ["usr_ilya", "usr_maria", "usr_timur"],
    check: (store, now) => {
      const ilya = streakOf(store, USER.ilya, now);
      const maria = streakOf(store, USER.maria, now);
      const timur = streakOf(store, USER.timur, now);
      return (
        ilya.currentStreak === 5 &&
        ilya.bestStreak === 9 &&
        ilya.solvedToday === 1 &&
        maria.currentStreak === 0 &&
        maria.bestStreak === 4 &&
        maria.solvedToday === 0 &&
        timur.currentStreak === 0 &&
        timur.bestStreak === 0 &&
        timur.solvedThisWeek === 0
      );
    },
  },
  {
    key: "emptyStates",
    kind: "fixture",
    requiredBy: ["09 §2.13"],
    fixtureIds: ["usr_timur", "usr_olga", "top_empty", "top_systems"],
    check: (store) =>
      store.homeworks.by("studentId", USER.timur).length === 0 &&
      store.statuses.by("studentId", USER.timur).length === 0 &&
      store.participants.by("studentId", USER.timur).length === 0 &&
      store.favorites.by("teacherId", USER.olga).length === 0 &&
      store.lessons.by("teacherId", USER.olga).length === 0 &&
      store.coTeachers.by("teacherId", USER.olga).length === 0 &&
      store.numbers.by("topicId", TOPIC.empty).length === 0 &&
      store.topics.get(TOPIC.empty)?.description === "" &&
      store.topics.get(TOPIC.systems)?.theoryFileId === null &&
      store.topics.get(TOPIC.systems)?.homeworkFileId === null,
  },
  {
    key: "numbers.edgeCases",
    kind: "fixture",
    requiredBy: ["09 §2.13", "02 §4.11"],
    fixtureIds: ["num_124", "num_127", "num_220", "top_log", "top_word"],
    check: (store) => {
      const n = (label: string) => store.numbers.get(numberId(label));
      return (
        n("124")?.conditionLatex === null &&
        n("124")?.answerLatex === null &&
        n("127")?.conditionLatex !== null &&
        n("127")?.answerLatex === null &&
        n("220")?.conditionLatex?.includes("\\frac{1}{x$") === true &&
        store.numbers.by("topicId", TOPIC.log).length === 12 &&
        store.numbers.by("topicId", TOPIC.log).every((row) => /^0\d{5}$/.test(row.number)) &&
        store.numbers.by("topicId", TOPIC.word).length === 40 &&
        store.numbers.by("topicId", TOPIC.word).filter((row) => row.conditionLatex === null).length === 5 &&
        store.numbers.size === 87 &&
        store.topics.size === 8
      );
    },
  },
  {
    key: "files.kinds",
    kind: "fixture",
    requiredBy: ["09 §2.4", "02 §4.11"],
    fixtureIds: ["top_linear", "top_quadratic", "top_derivative", "top_log", "top_word"],
    check: (store) =>
      fileOfTopic(store, TOPIC.linear, "theoryFileId")?.mimeType === "application/pdf" &&
      (fileOfTopic(store, TOPIC.quadratic, "theoryFileId")?.size ?? 0) > 1024 * 1024 &&
      fileOfTopic(store, TOPIC.quadratic, "homeworkFileId")?.originalName.endsWith(".docx") === true &&
      fileOfTopic(store, TOPIC.derivative, "theoryFileId")?.mimeType === "image/png" &&
      store.topics.get(TOPIC.derivative)?.homeworkFileId === null &&
      fileOfTopic(store, TOPIC.word, "theoryFileId")?.mimeType === "image/jpeg" &&
      fileOfTopic(store, TOPIC.log, "answersFileId") !== undefined &&
      store.topics.filter((topic) => topic.theoryFileId !== null).length === 5,
  },
  {
    key: "favorites.sharedStudents.noProfile",
    kind: "fixture",
    requiredBy: ["09 §2.13", "91-sync-teacher-students §3.4"],
    fixtureIds: ["usr_igor", "usr_sofia", "usr_egor", "hw_sofia_1", "les_igor_1", "usr_orphan", "usr_timur"],
    check: (store) =>
      // Софья, Егор and Вера (93 sync: created by Игорь three days ago).
      store.favorites.by("teacherId", USER.igor).length === 3 &&
      store.favorites.by("teacherId", USER.anna).length === 7 &&
      store.favorites.by("studentId", USER.orphan).length === 0 &&
      store.homeworks.get("hw_sofia_1")?.studentId === USER.sofia &&
      store.lessons.get("les_igor_1")?.teacherId === USER.igor &&
      store.profiles.findUnique("userId", USER.orphan) === undefined &&
      store.profiles.findUnique("userId", USER.timur) === undefined,
  },
  {
    key: "progressHistory.pagination.sourcesAndDecisions",
    kind: "fixture",
    requiredBy: ["09 §2.6", "04 §6.8"],
    fixtureIds: ["usr_ilya", "num_118"],
    check: (store) => {
      const events = store.progressEvents.by("studentNumber", `${USER.ilya}|${numberId("118")}`);
      const has = (source: string, decision: string) => events.some((event) => event.source === source && event.decision === decision);
      const linkedLessons = events.filter((event) => event.context.lessonId && store.lessons.has(event.context.lessonId)).length;
      const linkedHomeworks = events.filter((event) => event.context.assignmentId && store.homeworks.has(event.context.assignmentId)).length;
      return (
        events.length === 25 &&
        has("teacher", "changed") &&
        has("teacher", "reaffirmed") &&
        has("homework_check", "changed") &&
        has("homework_check", "unchanged") &&
        has("homework_check", "downgrade_blocked") &&
        has("homework_check", "newer_status") &&
        has("homework_check", "uncertain") &&
        has("lesson_check", "changed") &&
        has("lesson_check", "lesson_result_preserved") &&
        has("lesson_teacher", "changed") &&
        has("lesson_teacher", "no_status") &&
        events.some((event) => event.source === "lesson_end" && event.decision === "changed" && event.actorId === null) &&
        linkedLessons >= 2 &&
        linkedHomeworks >= 2 &&
        events.some((event) => event.context.lessonId && !store.lessons.has(event.context.lessonId))
      );
    },
  },

  // ── 90-addendum-6 §10 ────────────────────────────────────────────────────────────────────────────────
  {
    key: "homework.issue.solvedConflict.one",
    kind: "script",
    requiredBy: ["04 §3.4", "90-addendum-6 §6.1"],
    fixtureIds: ["usr_ilya", "top_linear"],
    steps: ["sign in as teacher@example.com", "student Илья → Assign homework", "linear → select 112, 120", "submit → 409 solvedConflict with «112»; selection kept; store unchanged"],
  },
  {
    key: "homework.issue.solvedConflict.many",
    kind: "script",
    requiredBy: ["04 §3.4", "90-addendum-6 §6.1"],
    fixtureIds: ["usr_ilya", "top_linear", "top_log"],
    steps: ["linear → 112, 113, 121, 120 → 409 with «112, 113, 121»", "log → 010204, 010203, 010208 → 409 with «010203, 010204» (numeric order, zeros kept)"],
  },
  {
    key: "homework.issue.reissue",
    kind: "script",
    requiredBy: ["04 §3.4", "90-addendum-6 §6.1"],
    fixtureIds: ["usr_ilya", "hw_ilya_overdue"],
    steps: ["linear → 118, 120 (RED and unmarked, both already in hw_ilya_overdue)", "submit → 201: a second assignment «ДЗ 4», notification homework-assigned, event student-deadlines-changed"],
  },
  {
    key: "draft.issue.mixed",
    kind: "fixture",
    requiredBy: ["05 §3.15", "90-addendum-6 §6.2"],
    fixtureIds: ["hp_conflict"],
    steps: [
      "open hp_conflict → «Выдать всем (2)»",
      "200: issued [Кирилл], failed [Артём: solvedConflict «127, 130»; Полина: emptySet]",
      "repeat → only failures",
      "remove 127 and 130 from Артём's set (or clear their statuses) → issue → issued [Артём]",
    ],
    check: (store) => {
      const labelsOf = (studentId: string) =>
        store.lessonItems.by("participantId", participant(store, "hp_conflict", studentId).id).map((item) => store.numbers.get(item.homeworkNumberId)?.number ?? "");
      const solved = (studentId: string, label: string) => ["GREEN", "YELLOW"].includes(statusOf(store, studentId, label)?.status ?? "");
      return (
        // Артём solved 127 and 130 after the draft was generated; 120 has no row, 124 is RED.
        labelsOf(USER.artem).sort().join() === "120,124,127,130" &&
        solved(USER.artem, "127") &&
        solved(USER.artem, "130") &&
        statusOf(store, USER.artem, "120") === undefined &&
        statusOf(store, USER.artem, "124")?.status === "RED" &&
        // Кирилл can be issued: 112 RED, 113 and 118 without a row.
        labelsOf(USER.kirill).sort().join() === "112,113,118" &&
        statusOf(store, USER.kirill, "112")?.status === "RED" &&
        statusOf(store, USER.kirill, "113") === undefined &&
        statusOf(store, USER.kirill, "118") === undefined &&
        // Полина: ready, but the set was emptied.
        labelsOf(USER.polina).length === 0 &&
        participant(store, "hp_conflict", USER.polina).planGeneratedAt !== null &&
        store.participants.by("lessonId", "hp_conflict").every((row) => row.issuedAssignmentId === null)
      );
    },
  },
  {
    key: "draft.issue.fullyIssued",
    kind: "fixture",
    requiredBy: ["05 §6", "90-addendum-6 §6.2"],
    fixtureIds: ["hp_full", "hw_maria_done3"],
    check: (store) => {
      const rows = store.participants.by("lessonId", "hp_full");
      const assignment = store.homeworks.get("hw_maria_done3");
      return (
        rows.length === 1 &&
        rows[0]!.issuedAssignmentId === "hw_maria_done3" &&
        assignment !== undefined &&
        // The draft's title is automatic: the homework has none and is «ДЗ N · Тема» when shown.
        lesson(store, "hp_full").autoTitle &&
        assignment.title === null &&
        assignment.deadlineAt === lesson(store, "hp_full").deadlineAt
      );
    },
  },
  {
    key: "lesson.submission.injection",
    kind: "fixture",
    requiredBy: ["05 §1.3", "90-addendum-6 §6.3", "95-sync-student §3.7 F3"],
    fixtureIds: ["les_live", "les_g4"],
    check: (store) => {
      const latestOf = (lessonId: string, studentId: string, label: string) => {
        const entry = itemsOf(store, participant(store, lessonId, studentId).id).find((row) => row.item.homeworkNumberId === numberId(label));
        return entry ? { latest: entry.latest, result: entry.item.result } : undefined;
      };
      const polina = latestOf("les_live", USER.polina, "010206");
      const artem = latestOf("les_live", USER.artem, "010206");
      const plain = latestOf("les_g4", USER.polina, "218");
      return (
        // UNCERTAIN + flag with a note → both chips.
        polina?.latest?.verdict === "UNCERTAIN" &&
        polina.latest.injectionSuspected &&
        polina.latest.injectionNote !== null &&
        polina.result === null &&
        // The same flag without a note: the site never accepts such a solution by itself, the teacher did it by hand after
        // the hand-in (95-sync-student F3, M11).
        artem?.latest?.verdict === "UNCERTAIN" &&
        artem.latest.injectionSuspected &&
        artem.latest.injectionNote === null &&
        artem.result === "SOLVED" &&
        store.progressEvents
          .by("studentNumber", `${USER.artem}|${numberId("010206")}`)
          .some((event) => event.source === "lesson_teacher" && event.context.lessonResult === "SOLVED" && ms(event.createdAt) > ms(artem.latest?.submittedAt)) &&
        // Plain UNCERTAIN, result set by the teacher.
        plain?.latest?.verdict === "UNCERTAIN" &&
        !plain.latest.injectionSuspected &&
        plain.result === "PARTIAL"
      );
    },
  },
  {
    key: "plan.error.everyCodeStored",
    kind: "fixture",
    requiredBy: ["05 §6", "90-addendum-6 §6.4"],
    fixtureIds: ["les_ai_off", "hp_errors", "les_unscheduled", "hp_past", "les_budget", "hp_queue", "les_manual", "les_dasha_soon", "hw_artem_running"],
    check: (store) => {
      const stored = new Set(store.participants.all().map(planCode));
      const kindOf = (code: string) => new Set(store.participants.filter((row) => planCode(row) === code).map((row) => store.lessons.get(row.lessonId)?.kind));
      const aiOff = store.participants.by("lessonId", "les_ai_off");
      const editErrors = new Set(store.homeworks.all().map((row) => row.aiEdit?.error));
      // Append / edit refusals keep the set: their participants (and homework edits) are the exception below.
      const keepsSet = new Set(["plan-error:setFull", "plan-error:editNoChanges"]);
      return (
        PLAN_ERROR_CODES.every((code) => stored.has(code) || editErrors.has(code)) &&
        // Codes written by one generator only live on the kind that can carry them.
        !kindOf("noCandidates").has("HOMEWORK") &&
        !kindOf("homeworkParams").has("LESSON") &&
        !kindOf("homeworkNoCandidates").has("LESSON") &&
        // A lesson with failed and ready participants side by side.
        aiOff.filter((row) => planCode(row) === "unavailable").length === 2 &&
        aiOff.some((row) => row.planGeneratedAt !== null && row.planError === null && store.lessonItems.by("participantId", row.id).length === 7) &&
        // Create-time refusals are stored on every participant.
        store.participants.by("lessonId", "les_budget").every((row) => planCode(row) === "budgetExhausted") &&
        store.participants.by("lessonId", "hp_queue").every((row) => planCode(row) === "queueFull") &&
        // A failed participant never has items.
        store.participants.filter((row) => row.planError !== null && !keepsSet.has(row.planError)).every((row) => store.lessonItems.by("participantId", row.id).length === 0)
      );
    },
  },
  {
    key: "plan.retryRefused",
    kind: "control",
    requiredBy: ["05 §7 item 17", "90-addendum-6 §9"],
    fixtureIds: ["les_unscheduled", "hp_errors"],
    control: "planQueueFull",
    steps: ["429 budgetExhausted: exhaust('api:ai-plans:global', 'global')", "503 queueFull: planQueueFull = true", "503 plannerUnavailable: settings lessonPlanEnabled / homeworkPlanEnabled = false"],
  },
  {
    key: "lesson.startsWhileWatching",
    kind: "fixture",
    requiredBy: ["03 §6.5", "90-addendum-6 §6.5"],
    fixtureIds: ["les_dasha_soon", "les_stale"],
    check: (store, now) => {
      const soon = lesson(store, "les_dasha_soon");
      const row = participant(store, soon.id, USER.dasha);
      const items = itemsOf(store, row.id);
      return (
        soon.startsAt !== null &&
        new Date(soon.startsAt).getTime() - now === 10 * 60_000 &&
        soon.durationMinutes === 30 &&
        soon.status === "PLANNED" &&
        deriveLessonStatus(soon, now) === "PLANNED" &&
        // Open 5 min before the start, and 20 min after the end for late hand-ins.
        deriveLessonStatus(soon, now + 6 * 60_000) === "ACTIVE" &&
        deriveLessonStatus(soon, now + 61 * 60_000) === "FINISHED" &&
        row.joinedAt === null &&
        row.planGeneratedAt !== null &&
        items.length === 4 &&
        items.filter((entry) => entry.item.isExtra).length === 1 &&
        items.every((entry) => entry.submissions.length === 0 && entry.item.result === null) &&
        // Her later upcoming lesson stays.
        deriveLessonStatus(lesson(store, "les_stale"), now) === "PLANNED"
      );
    },
  },
  {
    key: "check.userStarted.threeVerdicts",
    kind: "script",
    requiredBy: ["04 §6.8", "90-addendum-6 §4.5 example 1"],
    fixtureIds: ["hw_ilya_overdue"],
    steps: ["sign in as ilya@example.com", "hw_ilya_overdue: attach 3 photos, start a check", "after 8 s: 118 CORRECT → YELLOW, 120 INCORRECT → RED, 124 UNCERTAIN; notification { correct 1, incorrect 1, uncertain 1, applied 2 }"],
  },
  {
    key: "check.userStarted.completedHomework",
    kind: "script",
    requiredBy: ["90-addendum-6 §4.5 example 2"],
    fixtureIds: ["hw_ilya_done"],
    steps: ["hw_ilya_done: attach 2 photos, start a check", "112 CORRECT → unchanged, 113 INCORRECT → downgrade_blocked; applied 0"],
  },
  {
    key: "lesson.autoResults.walkthrough",
    kind: "script",
    requiredBy: ["03 §4.7", "90-addendum-6 §4.5 example 4"],
    fixtureIds: ["les_dasha_soon"],
    steps: ["sign in as dasha@example.com, wait for the lesson to start", "401 → SOLVED", "402 → NOT_SOLVED, unchanged, PARTIAL", "403 → no result, then SOLVED", "404 (extra, unlocked) → SOLVED"],
  },
  {
    key: "check.failedClasses.doneEmpty",
    kind: "control",
    requiredBy: ["03 §4.3", "90-addendum-6 §9.2"],
    fixtureIds: [],
    control: "nextCheckOutcome",
  },
  {
    key: "check.queueFull",
    kind: "control",
    requiredBy: ["03 §6.5"],
    fixtureIds: [],
    control: "checkQueueFull",
  },
  {
    key: "login.lockout",
    kind: "script",
    requiredBy: ["01 §4.3", "90-addendum-6 §7.4"],
    fixtureIds: ["usr_ilya"],
    steps: ["ilya@example.com with a wrong password 8 times → 8 × 401 invalidCredentials", "9th attempt with the correct password → 429 rateLimited, «…через 9 минут.»", "no journal row for the refused attempt"],
  },
  {
    key: "login.lockout.pinned",
    kind: "fixture",
    requiredBy: ["90-addendum-6 §7.4"],
    fixtureIds: ["locked@example.com"],
    check: (store) =>
      store.controls.limiterPins.some((pin) => pin.scope === "login:ip-login" && pin.identifier === `${MOCK_CLIENT_IP}:${PINNED_LOGIN}` && pin.retryAfterMs === 420_000) &&
      // The limiter answers before the lookup: there is no user with that login.
      store.users.findUnique("email", PINNED_LOGIN) === undefined,
  },
  {
    key: "login.unlock",
    kind: "script",
    requiredBy: ["90-addendum-6 §7.4"],
    fixtureIds: ["usr_ilya"],
    steps: ["after login.lockout advance the clock past the first attempt + 10 min", "correct password → 200; the per-login buckets are deleted, login:ip keeps its hits"],
  },
  {
    key: "login.lockout.deviceWide.perLogin",
    kind: "control",
    requiredBy: ["90-addendum-6 §7.4"],
    fixtureIds: [],
    control: "exhaust",
    steps: ["exhaust('login:ip', 'mock-device')", "exhaust('login:login', '<login>')"],
  },
  {
    key: "login.database",
    kind: "control",
    requiredBy: ["01 §3.1", "90-addendum-6 §7.4"],
    fixtureIds: [],
    control: "forceNextError",
    steps: ["forceNextError { method: 'shell.login', error: 'serviceUnavailable' } → 503 database"],
  },
  {
    key: "password.lockout",
    kind: "script",
    requiredBy: ["01 §4.3", "90-addendum-6 §7.4"],
    fixtureIds: [],
    steps: ["a valid new password with a wrong current password 5 times → 5 × 403 passwordCurrent", "6th with the right one → 429 rateLimited; nothing changes", "after the quarter-hour boundary the next attempt succeeds"],
  },
  {
    key: "password.lockout.pinned",
    kind: "fixture",
    requiredBy: ["90-addendum-6 §7.4"],
    fixtureIds: ["usr_egor"],
    check: (store) =>
      store.controls.limiterPins.some((pin) => pin.scope === "profile:password-update" && pin.identifier === PINNED_PASSWORD_USER_ID && pin.retryAfterMs === undefined) &&
      store.users.has(PINNED_PASSWORD_USER_ID),
  },
  {
    key: "realtime.tooManyConnections",
    kind: "fixture",
    requiredBy: ["01 §3.10", "90-addendum-6 §8.4"],
    fixtureIds: ["usr_igor"],
    control: "externalRealtimeConnections",
    check: (store) => store.controls.externalRealtimeConnections[PINNED_REALTIME_USER_ID] === 2 && store.users.has(PINNED_REALTIME_USER_ID),
  },
  {
    key: "realtime.connectRateLimit",
    kind: "control",
    requiredBy: ["90-addendum-6 §8"],
    fixtureIds: [],
    control: "exhaust",
    steps: ["exhaust('api:realtime-connect', '<userId>')"],
  },
  {
    key: "anyCall.forcedError",
    kind: "control",
    requiredBy: ["02 §4.11", "90-addendum-1 A.3 rule 9"],
    fixtureIds: [],
    control: "forceNextError",
  },
  {
    key: "status.nullWithNote.todayEmptyYesterdayActive",
    kind: "fixture",
    requiredBy: ["02 §4.11", "90-addendum-6 §6.6"],
    fixtureIds: ["usr_ilya", "num_120", "usr_sofia"],
    check: (store, now) => {
      const row = statusOf(store, USER.ilya, "120");
      const sofia = streakOf(store, USER.sofia, now);
      return row !== undefined && row.status === null && row.note !== null && row.statusChangedAt === null && sofia.solvedToday === 0 && sofia.currentStreak === 3;
    },
  },
  {
    key: "status.manualClearSurvives",
    kind: "fixture",
    requiredBy: ["09 §2.6"],
    fixtureIds: ["usr_ilya", "num_124"],
    check: (store) => {
      const row = statusOf(store, USER.ilya, "124");
      return row !== undefined && row.status === null && row.statusChangedAt !== null;
    },
  },
  {
    key: "homework.completedBeforeDeadline.twoOnOneDay",
    kind: "fixture",
    requiredBy: ["02 §4.11", "90-addendum-6 §6.6"],
    fixtureIds: ["hw_maria_done1", "hw_maria_done2", "hw_maria_done3"],
    check: (store, now) => {
      const done1 = homework(store, "hw_maria_done1");
      const done2 = homework(store, "hw_maria_done2");
      const done3 = homework(store, "hw_maria_done3");
      return (
        done1.deadlineAt !== null &&
        done2.deadlineAt !== null &&
        done1.deadlineAt !== done2.deadlineAt &&
        isSameMskDay(done1.deadlineAt, done2.deadlineAt) &&
        done3.deadlineAt !== null &&
        new Date(done3.deadlineAt).getTime() > now &&
        isCompleted(store, done3) &&
        store.homeworks.by("studentId", USER.maria).every((row) => isCompleted(store, row))
      );
    },
  },
  {
    key: "lesson.planParams.withoutOutputLocale.null",
    kind: "fixture",
    requiredBy: ["90-addendum-4 PP2"],
    fixtureIds: ["les_early", "les_d1"],
    check: (store) => {
      const early = lesson(store, "les_early").planParams;
      return early !== null && !("outputLocale" in early) && lesson(store, "les_d1").planParams === null;
    },
  },
  // ───────────────────────────── site sync (91 / 92) ─────────────────────────────
  {
    key: "openLessons.signupAndLeadStates",
    kind: "fixture",
    requiredBy: ["91-sync-student §3.6", "91-sync-lessons §3.4"],
    fixtureIds: ["les_open_avail", "les_open_full", "les_open_few", "les_open_mine", "les_open_free", "les_open_past", "les_open_closed", "les_live"],
    check: (store) => {
      const seats = (id: string) => store.participants.by("lessonId", id).length;
      const open = (id: string) => lesson(store, id).isOpen && lesson(store, id).autoTitle;
      return (
        open("les_open_avail") && seats("les_open_avail") === 3 && lesson(store, "les_open_avail").capacity === 10 &&
        open("les_open_full") && seats("les_open_full") === lesson(store, "les_open_full").capacity &&
        store.coTeachers.by("lessonId", "les_open_few").some((row) => row.teacherId === USER.igor) &&
        store.participants.by("lessonId", "les_open_mine").some((row) => row.studentId === USER.ilya) &&
        lesson(store, "les_open_free").teacherId === null && lesson(store, "les_open_free").capacity === null &&
        store.participants.by("lessonId", "les_open_past").some((row) => row.studentId === USER.ilya) &&
        !store.participants.by("lessonId", "les_open_closed").some((row) => row.studentId === USER.ilya) &&
        lesson(store, "les_live").isOpen
      );
    },
  },
  {
    key: "openLessons.joinRequests.coTeacher",
    kind: "fixture",
    requiredBy: ["91-sync-student §3.6", "91-sync-lessons §3.4"],
    fixtureIds: ["les_live", "usr_maria", "usr_egor", "usr_igor"],
    check: (store) => {
      const requests = store.joinRequests.by("lessonId", "les_live");
      return (
        requests.some((row) => row.studentId === USER.maria && row.status === "PENDING") &&
        requests.some((row) => row.studentId === USER.egor && row.status === "DECLINED") &&
        store.coTeachers.by("lessonId", "les_live").some((row) => row.teacherId === USER.igor)
      );
    },
  },
  {
    key: "teacherFocus.lessonsWithOtherTeachersStudents",
    kind: "fixture",
    requiredBy: ["91-sync-teacher-students §3.4"],
    fixtureIds: ["les_anna_sofia", "les_igor_ilya"],
    check: (store) =>
      participant(store, "les_anna_sofia", USER.sofia) !== undefined &&
      lesson(store, "les_anna_sofia").teacherId === USER.anna &&
      participant(store, "les_igor_ilya", USER.ilya) !== undefined &&
      lesson(store, "les_igor_ilya").teacherId === USER.igor,
  },
  {
    key: "homework.multiTopic.issuer.aiEdit",
    kind: "fixture",
    requiredBy: ["91-sync-student §3.6", "91-sync-teacher-students §3.4"],
    fixtureIds: ["hw_ilya_multi", "hw_ilya_open", "hw_ilya_soon", "hw_ilya_later", "hw_orphan_1"],
    check: (store) => {
      const topics = new Set(
        store.homeworkNumbers.by("assignmentId", "hw_ilya_multi").map((row) => store.numbers.get(row.homeworkNumberId)?.topicId),
      );
      return (
        topics.size === 2 &&
        homework(store, "hw_ilya_multi").topicId === TOPIC.quadratic &&
        homework(store, "hw_ilya_multi").issuedById === USER.anna &&
        homework(store, "hw_ilya_open").issuedById === USER.igor &&
        homework(store, "hw_ilya_soon").aiEdit?.status === "done" &&
        homework(store, "hw_ilya_later").aiEdit?.status === "failed"
      );
    },
  },
  {
    key: "portraits.freshStaleOutdated",
    kind: "fixture",
    requiredBy: ["91-sync-teacher-students §3.4"],
    fixtureIds: ["usr_ilya", "usr_maria", "usr_artem", "usr_timur"],
    check: (store) =>
      store.profiles.findUnique("userId", USER.ilya)?.aiPortrait !== null &&
      store.profiles.findUnique("userId", USER.maria)?.aiPortrait !== null &&
      store.profiles.findUnique("userId", USER.artem)?.aiPortrait !== null &&
      store.profiles.findUnique("userId", USER.timur) === undefined,
  },
  {
    key: "notifications.syncTypes",
    kind: "fixture",
    requiredBy: ["91-sync-shell §4"],
    fixtureIds: ["usr_ilya", "usr_dev", "usr_anna"],
    check: (store) => {
      const ilya = store.notifications.by("userId", USER.ilya);
      return (
        ilya.some((row) => row.type === "lesson-cancelled") &&
        ilya.some((row) => row.type === "homework-assigned" && row.params?.variant === "edited") &&
        ilya.some((row) => row.type === "homework-assigned" && row.params?.topicCount === 2) &&
        store.notifications.by("userId", USER.dev).some((row) => row.type === "parent_call_due" && row.href?.startsWith("/developer/calls") === true) &&
        !store.notifications.by("userId", USER.anna).some((row) => row.type === "parent_call_due")
      );
    },
  },
  // ───────────────────────────── site sync (93): teacher students §3.5 ─────────────────────────────
  {
    key: "teacherStudents.aboutWaiting.noWorkFacts",
    kind: "fixture",
    requiredBy: ["93-sync-teacher-students §3.5 (1)"],
    fixtureIds: ["usr_nikita", "hw_nikita_1"],
    check: (store, now) => {
      const only = store.homeworks.by("studentId", USER.nikita);
      return (
        only.length === 1 &&
        only[0].id === "hw_nikita_1" &&
        ms(only[0].deadlineAt) > now &&
        checksOf(store, "hw_nikita_1").length === 0 &&
        store.homeworkPhotos.by("assignmentId", "hw_nikita_1").length === 0 &&
        store.statuses.by("studentId", USER.nikita).every((row) => row.status === null) &&
        store.participants.by("studentId", USER.nikita).length === 0
      );
    },
  },
  {
    key: "teacherStudents.idle.nextLessonOrHomework",
    kind: "fixture",
    requiredBy: ["93-sync-teacher-students §3.5 (2)"],
    fixtureIds: ["usr_vera", "les_igor_vera", "usr_nikita", "hw_nikita_1"],
    check: (store, now) => {
      const veraLesson = lesson(store, "les_igor_vera");
      const start = ms(veraLesson.startsAt);
      return (
        store.progressEvents.by("studentId", USER.vera).length === 0 &&
        participant(store, "les_igor_vera", USER.vera) !== undefined &&
        veraLesson.kind === "LESSON" &&
        start > now &&
        start - now <= NEXT_LESSON_WINDOW_MS &&
        calendarDaysBetweenMsk(now, start) === 3 &&
        store.progressEvents.by("studentId", USER.nikita).length === 0 &&
        store.participants.by("studentId", USER.nikita).length === 0 &&
        !isCompleted(store, homework(store, "hw_nikita_1"))
      );
    },
  },
  {
    key: "teacherStudents.row.nearestHomeworkSolved",
    kind: "fixture",
    requiredBy: ["93-sync-teacher-students §3.5 (3)"],
    fixtureIds: ["usr_sasha", "hw_sasha_solved", "hw_sasha_open"],
    check: (store, now) => {
      const solved = homework(store, "hw_sasha_solved");
      const open = homework(store, "hw_sasha_open");
      return (
        ms(solved.deadlineAt) > now &&
        isCompleted(store, solved) &&
        ms(open.deadlineAt) > ms(solved.deadlineAt) &&
        !isCompleted(store, open) &&
        store.homeworks.by("studentId", USER.sasha).length === 2
      );
    },
  },
  {
    key: "teacherStudents.row.lastActiveGendered",
    kind: "fixture",
    requiredBy: ["93-sync-teacher-students §3.5 (4)"],
    fixtureIds: ["usr_maria", "usr_sasha"],
    check: (store, now) => {
      const last = (studentId: string) => Math.max(...store.progressEvents.by("studentId", studentId).map((row) => ms(row.createdAt)));
      return (
        guessNameGender(store.users.get(USER.maria)!.name) === "female" &&
        calendarDaysBetweenMsk(last(USER.maria), now) === 1 &&
        guessNameGender(store.users.get(USER.sasha)!.name) === null &&
        last(USER.sasha) <= now &&
        calendarDaysBetweenMsk(last(USER.sasha), now) === 0
      );
    },
  },
  {
    key: "teacherStudents.homework.issuerVariants",
    kind: "fixture",
    requiredBy: ["93-sync-teacher-students §3.5 (5)"],
    fixtureIds: ["hw_sasha_open", "hw_sasha_solved", "hw_orphan_1", "usr_anna", "usr_igor"],
    check: (store) =>
      homework(store, "hw_sasha_open").issuedById === USER.anna &&
      guessNameGender(store.users.get(USER.anna)!.name) === "female" &&
      homework(store, "hw_sasha_solved").issuedById === USER.igor &&
      homework(store, "hw_orphan_1").issuedById === null,
  },
  {
    key: "teacherStudents.gallery.sentAfterDeadline",
    kind: "fixture",
    requiredBy: ["93-sync-teacher-students §3.5 (6)"],
    fixtureIds: ["hw_maria_done2"],
    check: (store) => {
      const row = homework(store, "hw_maria_done2");
      const checks = checksOf(store, row.id).filter((check) => check.status === "DONE");
      return checks.some((check) => ms(check.createdAt) > ms(row.deadlineAt)) && checks.some((check) => ms(check.createdAt) <= ms(row.deadlineAt));
    },
  },
  {
    key: "teacherStudents.assignBoard.inActiveHomework",
    kind: "fixture",
    requiredBy: ["93-sync-teacher-students §3.5 (7)"],
    fixtureIds: ["usr_ilya", "hw_ilya_soon", "num_121", "hw_ilya_overdue", "num_118"],
    check: (store, now) => {
      const homeworksWith = (label: string) =>
        store.homeworkNumbers
          .by("homeworkNumberId", numberId(label))
          .map((link) => homework(store, link.assignmentId))
          .filter((row) => row.studentId === USER.ilya);
      return (
        homeworksWith("121").some((row) => row.id === "hw_ilya_soon" && ms(row.deadlineAt) > now && !isCompleted(store, row)) &&
        homeworksWith("118").length > 0 &&
        homeworksWith("118").every((row) => isOverdue(store, row.id, now))
      );
    },
  },
  {
    key: "teacherStudents.history.notRecordedBefore",
    kind: "fixture",
    requiredBy: ["93-sync-teacher-students §3.5 (8)"],
    fixtureIds: ["usr_ilya", "num_118"],
    check: (store, now) => {
      const since = daysBefore(now, 56);
      const old = statusOf(store, USER.ilya, "118");
      const withEvents = (homeworkNumberId: string) => store.progressEvents.by("studentNumber", `${USER.ilya}|${homeworkNumberId}`).length > 0;
      return (
        old !== undefined &&
        ms(old.createdAt) < since &&
        withEvents(numberId("118")) &&
        store.statuses.by("studentId", USER.ilya).some((row) => ms(row.createdAt) >= since && row.status !== null)
      );
    },
  },
  {
    key: "teacherStudents.overview.untimedFutureAutoTitle",
    kind: "fixture",
    requiredBy: ["93-sync-teacher-students §3.5 (9)"],
    fixtureIds: ["les_unscheduled", "les_orphan", "les_ilya_auto"],
    check: (store, now) => {
      const untimed = lesson(store, "les_unscheduled");
      const future = lesson(store, "les_orphan");
      return (
        untimed.startsAt === null &&
        store.participants.by("lessonId", untimed.id).every((row) => row.attendance === "UNKNOWN" && itemsOf(store, row.id).every((entry) => entry.submissions.length === 0)) &&
        ms(future.startsAt) > now &&
        ms(future.createdAt) <= daysBefore(now, 7) &&
        lesson(store, "les_ilya_auto").autoTitle
      );
    },
  },
  {
    key: "teacherStudents.calls.authorLineAndNeverReached",
    kind: "fixture",
    requiredBy: ["93-sync-teacher-students §3.5 (10)"],
    fixtureIds: ["usr_sasha", "usr_vera"],
    check: (store, now) => {
      const calls = store.parentCalls.by("studentId", USER.sasha);
      const vera = reminderOf(store, USER.vera, now);
      return (
        calls.some((call) => call.teacherId === USER.anna && call.outcome === "REACHED" && calendarDaysBetweenMsk(call.calledAt, now) === 1) &&
        calls.some((call) => call.teacherId === USER.igor && calendarDaysBetweenMsk(call.calledAt, now) === 20) &&
        store.parentCalls.by("studentId", USER.vera).length === 0 &&
        vera.state === "ok" &&
        !vera.hasReachedCall
      );
    },
  },
  {
    key: "favorites.developer",
    kind: "fixture",
    requiredBy: ["93-sync-teacher-students §3.5 (11)", "93-sync-developer §3.4"],
    fixtureIds: ["usr_dev", "usr_kirill", "usr_nikita"],
    check: (store, now) => {
      const starred = store.favorites.by("teacherId", USER.dev).map((row) => row.studentId).sort();
      return starred.join(",") === [USER.kirill, USER.nikita].sort().join(",") && isOverdue(store, "hw_kirill_overdue1", now);
    },
  },
  // ───────────────────────────── site sync (93): student §3.7 ─────────────────────────────
  {
    key: "student.starter.openLessonsAhead",
    kind: "fixture",
    requiredBy: ["93-sync-student §3.7 F1"],
    fixtureIds: ["usr_timur"],
    check: (store, now) => {
      const streak = streakOf(store, USER.timur, now);
      const openAhead = store.lessons.filter(
        (row) => row.kind === "LESSON" && row.isOpen && row.status === "PLANNED" && ms(row.startsAt) > now && !store.participants.by("lessonId", row.id).some((entry) => entry.studentId === USER.timur),
      );
      return (
        store.homeworks.by("studentId", USER.timur).length === 0 &&
        store.statuses.by("studentId", USER.timur).every((row) => row.status === null) &&
        streak.currentStreak === 0 &&
        openAhead.length >= 2
      );
    },
  },
  {
    key: "student.week.mistakes",
    kind: "fixture",
    requiredBy: ["93-sync-student §3.7 F2"],
    fixtureIds: ["usr_ilya", "num_121", "num_010205", "hw_ilya_soon"],
    check: (store, now) => {
      const recentYellow = store.statuses
        .by("studentId", USER.ilya)
        .filter((row) => row.status === "YELLOW" && ms(row.statusChangedAt) > daysBefore(now, 7) && ms(row.statusChangedAt) <= now);
      const active = store.homeworks.by("studentId", USER.ilya).filter((row) => ms(row.deadlineAt) > now);
      return (
        recentYellow.length >= 2 &&
        recentYellow.some((row) => active.some((assignment) => store.homeworkNumbers.findUnique("assignmentNumber", `${assignment.id}|${row.homeworkNumberId}`) !== undefined))
      );
    },
  },
  {
    key: "student.homework.conditionInTasksPdf",
    kind: "fixture",
    requiredBy: ["93-sync-student §3.7 F3"],
    fixtureIds: ["usr_ilya", "num_124", "num_310", "top_linear", "top_derivative"],
    check: (store) => {
      const ilyaNumbers = new Set(store.homeworks.by("studentId", USER.ilya).flatMap((row) => store.homeworkNumbers.by("assignmentId", row.id).map((link) => link.homeworkNumberId)));
      const blank = (label: string, topicId: string) => {
        const row = store.numbers.get(numberId(label));
        return row !== undefined && row.topicId === topicId && row.conditionLatex === null && ilyaNumbers.has(row.id);
      };
      return blank("124", TOPIC.linear) && fileOfTopic(store, TOPIC.linear, "homeworkFileId") !== undefined && blank("310", TOPIC.derivative) && fileOfTopic(store, TOPIC.derivative, "homeworkFileId") === undefined;
    },
  },
  {
    key: "student.homework.theoryOfTwoTopics",
    kind: "fixture",
    requiredBy: ["93-sync-student §3.7 F4"],
    fixtureIds: ["hw_ilya_multi"],
    check: (store) => {
      const topics = numberTopics(store, store.homeworkNumbers.by("assignmentId", "hw_ilya_multi").map((link) => link.homeworkNumberId));
      return topics.size === 2 && [...topics].every((topicId) => topicId !== undefined && fileOfTopic(store, topicId, "theoryFileId") !== undefined);
    },
  },
  {
    key: "student.nextUp.topicsAndFollowing",
    kind: "fixture",
    requiredBy: ["93-sync-student §3.7 F5"],
    fixtureIds: ["les_ilya_tomorrow", "les_ilya_auto"],
    check: (store) => {
      const next = lesson(store, "les_ilya_tomorrow");
      const script = store.planScripts.get(participant(store, next.id, USER.ilya).id);
      const scripted = script?.outcome.kind === "items" ? [...script.outcome.mainNumberIds, ...script.outcome.extraNumberIds] : [];
      const following = lesson(store, "les_ilya_auto");
      return (
        next.topicId !== null &&
        numberTopics(store, scripted).size === 2 &&
        participant(store, following.id, USER.ilya) !== undefined &&
        ms(following.startsAt) > ms(next.startsAt) &&
        ms(following.startsAt) - ms(next.startsAt) <= 7 * DAY_MS
      );
    },
  },
  {
    key: "student.lesson.informaticsAutoTitle",
    kind: "fixture",
    requiredBy: ["93-sync-student §3.7 F6"],
    fixtureIds: ["les_dasha_info", "usr_dasha"],
    check: (store, now) => {
      const row = lesson(store, "les_dasha_info");
      return row.subject === "INFORMATICS" && row.autoTitle && ms(row.startsAt) > now && participant(store, row.id, USER.dasha) !== undefined;
    },
  },
  {
    key: "student.schedule.noOwnLessonsAhead",
    kind: "fixture",
    requiredBy: ["93-sync-student §3.7 F7"],
    fixtureIds: ["usr_sasha", "les_held_open", "les_held_coled", "les_held_noleader"],
    check: (store, now) => {
      const own = store.participants.by("studentId", USER.sasha).map((row) => lesson(store, row.lessonId));
      return own.length > 0 && own.every((row) => ms(row.startsAt) < now);
    },
  },
  {
    key: "student.openLesson.coLedSignedUp",
    kind: "fixture",
    requiredBy: ["93-sync-student §3.7 F8"],
    fixtureIds: ["les_open_few", "usr_ilya"],
    check: (store, now) => {
      const row = lesson(store, "les_open_few");
      return (
        row.isOpen &&
        row.teacherId === USER.anna &&
        store.coTeachers.by("lessonId", row.id).some((entry) => entry.teacherId === USER.igor) &&
        participant(store, row.id, USER.ilya) !== undefined &&
        ms(row.startsAt) > now
      );
    },
  },
  {
    key: "student.notification.cancelledHomework",
    kind: "fixture",
    requiredBy: ["93-sync-student §3.7 F9"],
    fixtureIds: ["usr_ilya"],
    check: (store) =>
      studentNotifications(store, USER.ilya, "homework-assigned").some((row) => row.href === "/student/homeworks/hw_ilya_cancelled") && !store.homeworks.has("hw_ilya_cancelled"),
  },
  {
    key: "student.homework.dueTodayAndTomorrow",
    kind: "fixture",
    requiredBy: ["93-sync-student §3.7 F10"],
    fixtureIds: ["hw_ilya_today", "hw_ilya_soon"],
    check: (store, now) => {
      const today = homework(store, "hw_ilya_today");
      const tomorrow = homework(store, "hw_ilya_soon");
      return (
        today.deadlineAt !== null &&
        isSameMskDay(today.deadlineAt, now) &&
        !isCompleted(store, today) &&
        tomorrow.deadlineAt !== null &&
        calendarDaysBetweenMsk(now, tomorrow.deadlineAt) === 1 &&
        !isCompleted(store, tomorrow)
      );
    },
  },
  {
    key: "notifications.lessonScheduled.joinDecided",
    kind: "fixture",
    requiredBy: ["93-sync-student §3.7 F11", "93-sync-shell §3.7", "93-sync-lessons §3.6"],
    fixtureIds: ["usr_ilya", "usr_polina", "usr_maria", "les_ilya_auto", "les_open_mine", "les_open_past", "les_open_closed"],
    check: (store) => {
      const scheduled = studentNotifications(store, USER.ilya, "lesson-scheduled");
      const decided = (userId: string, decision: string) => studentNotifications(store, userId, "lesson-join-decided").some((row) => row.params?.decision === decision);
      return (
        scheduled.some((row) => row.params?.autoTitle === true && row.params.subject === "MATH" && row.params.variant === undefined && row.params.startsAt === lesson(store, "les_ilya_auto").startsAt) &&
        scheduled.some((row) => row.params?.variant === "moved" && row.params.startsAt === lesson(store, "les_open_mine").startsAt) &&
        decided(USER.ilya, "approve") &&
        decided(USER.polina, "approve") &&
        decided(USER.maria, "decline") &&
        studentNotifications(store, USER.ilya, "lesson-cancelled").every((row) => row.params?.autoTitle === true && row.params.subject === "MATH")
      );
    },
  },
  {
    key: "notifications.homework.linksToCard",
    kind: "fixture",
    requiredBy: ["93-sync-shell §3.7"],
    fixtureIds: ["usr_ilya"],
    check: (store) => {
      const rows = studentNotifications(store, USER.ilya, "homework-assigned");
      const edited = rows.find((row) => row.params?.variant === "edited");
      return (
        edited !== undefined &&
        typeof edited.params?.addedNumbers === "string" &&
        typeof edited.params.removedNumbers === "string" &&
        rows.filter((row) => row.href?.startsWith("/student/homeworks/") === true).length >= rows.length - 1
      );
    },
  },
  // ───────────────────────────── site sync (93): lessons §3.6 ─────────────────────────────
  {
    key: "planner.set.editedByHand",
    kind: "fixture",
    requiredBy: ["93-sync-lessons §3.6"],
    fixtureIds: ["les_tomorrow_group", "usr_polina"],
    check: (store) => {
      const row = participant(store, "les_tomorrow_group", USER.polina);
      const params = lesson(store, "les_tomorrow_group").planParams;
      const edited = params !== null && "manualEdits" in params ? params.manualEdits?.[row.id] : undefined;
      return row.planSummary !== null && row.planGeneratedAt !== null && edited !== undefined && ms(edited) > ms(row.planGeneratedAt);
    },
  },
  {
    key: "planner.numberMarks.pastAndPlanned",
    kind: "fixture",
    requiredBy: ["93-sync-lessons §3.6", "93-sync-teacher-students §3.5 (7)"],
    fixtureIds: ["les_ilya_auto", "les_d2", "hw_ilya_later", "num_010211", "num_010204"],
    check: (store, now) => {
      const planned = lesson(store, "les_ilya_auto");
      const numbersOf = (lessonId: string) => new Set(itemsOf(store, participant(store, lessonId, USER.ilya).id).map((entry) => entry.item.homeworkNumberId));
      const plannedNumbers = numbersOf(planned.id);
      const later = homework(store, "hw_ilya_later");
      return (
        planned.status === "PLANNED" &&
        !planned.isOpen &&
        ms(planned.startsAt) - now >= DAY_MS &&
        deriveLessonStatus(lesson(store, "les_d2"), now) === "FINISHED" &&
        [...numbersOf("les_d2")].some((id) => plannedNumbers.has(id)) &&
        ms(later.deadlineAt) > now &&
        store.homeworkNumbers.by("assignmentId", later.id).some((link) => plannedNumbers.has(link.homeworkNumberId))
      );
    },
  },
  {
    key: "planner.schedule.ledOnlyByOtherTeacher",
    kind: "fixture",
    requiredBy: ["93-sync-lessons §3.6"],
    fixtureIds: ["les_igor_vera", "les_open_few"],
    check: (store, now) => {
      const row = lesson(store, "les_igor_vera");
      return row.teacherId === USER.igor && row.status === "PLANNED" && ms(row.startsAt) > now && store.coTeachers.by("lessonId", row.id).length === 0;
    },
  },
  {
    key: "planner.schedule.untimed",
    kind: "fixture",
    requiredBy: ["93-sync-lessons §3.6"],
    fixtureIds: ["les_unscheduled", "les_ai_off", "les_dev_demo"],
    check: (store, now) => {
      const untimed = store.lessons.filter((row) => row.kind === "LESSON" && row.startsAt === null);
      return (
        untimed.filter((row) => row.teacherId === USER.anna).length === 2 &&
        untimed.filter((row) => row.teacherId === USER.dev).length === 1 &&
        untimed.some((row) => deriveLessonStatus(row, now) !== "FINISHED")
      );
    },
  },
  // ───────────────────────────── site sync (93): developer §3.4 ─────────────────────────────
  {
    key: "statistics.lessons.heldLiveLeaderlessEmpty",
    kind: "fixture",
    requiredBy: ["93-sync-developer §3.4"],
    fixtureIds: ["les_held_open", "les_held_coled", "les_held_igor", "les_held_anna", "les_live", "les_held_noleader", "les_open_empty"],
    check: (store, now) => {
      const recent = store.lessons.filter((row) => isHeld(store, row, now) && ms(row.startsAt) > daysBefore(now, 1));
      const leaderless = lesson(store, "les_held_noleader");
      const empty = lesson(store, "les_open_empty");
      return (
        recent.length >= 4 &&
        recent.some((row) => store.coTeachers.by("lessonId", row.id).length > 0) &&
        recent.some((row) => row.isOpen) &&
        countLiveLessons(store.lessons.all(), now) >= 1 &&
        deriveLessonStatus(lesson(store, "les_live"), now) === "ACTIVE" &&
        leaderless.teacherId === null &&
        isHeld(store, leaderless, now) &&
        ms(leaderless.startsAt) < daysBefore(now, 7) &&
        ms(leaderless.startsAt) > daysBefore(now, 8) &&
        empty.isOpen &&
        ms(empty.startsAt) > daysBefore(now, 1) &&
        deriveLessonStatus(empty, now) === "FINISHED" &&
        store.participants.by("lessonId", empty.id).length === 0
      );
    },
  },
  {
    key: "statistics.homework.issuedSentChecked",
    kind: "fixture",
    requiredBy: ["93-sync-developer §3.4"],
    fixtureIds: ["hw_sasha_open", "hw_sasha_solved", "hw_ilya_open"],
    check: (store, now) => {
      const solved = homework(store, "hw_sasha_solved");
      const teacherChecked = store.homeworkNumbers
        .by("assignmentId", solved.id)
        .every((link) => store.progressEvents.by("studentNumber", `${solved.studentId}|${link.homeworkNumberId}`).some((event) => event.source === "teacher" && ms(event.createdAt) <= now));
      return (
        ms(homework(store, "hw_sasha_open").createdAt) > daysBefore(now, 1) &&
        ms(solved.createdAt) < daysBefore(now, 7) &&
        ms(solved.createdAt) > daysBefore(now, 8) &&
        store.homeworkPhotos.by("assignmentId", "hw_ilya_open").length > 0 &&
        store.homeworkChecks.some((check) => check.status === "DONE" && ms(check.createdAt) > daysBefore(now, 7) && ms(check.createdAt) <= now) &&
        // Checked by the teacher without a single photo: «checked» can exceed «sent».
        teacherChecked &&
        store.homeworkPhotos.by("assignmentId", solved.id).length === 0 &&
        checksOf(store, solved.id).length === 0
      );
    },
  },
  {
    key: "statistics.teachers.idleAndCalls",
    kind: "fixture",
    requiredBy: ["93-sync-developer §3.4"],
    fixtureIds: ["usr_olga", "usr_anna"],
    check: (store, now) =>
      store.lessons.by("teacherId", USER.olga).length === 0 &&
      store.coTeachers.by("teacherId", USER.olga).length === 0 &&
      store.homeworks.by("issuedById", USER.olga).length === 0 &&
      store.parentCalls.by("teacherId", USER.olga).length === 0 &&
      !store.progressEvents.some((event) => event.actorId === USER.olga) &&
      store.parentCalls.by("teacherId", USER.anna).filter((call) => ms(call.calledAt) > daysBefore(now, 7) && ms(call.calledAt) <= now).length >= 2,
  },
  {
    key: "statistics.attention.reasons",
    kind: "fixture",
    requiredBy: ["93-sync-developer §3.4", "95-sync-developer §3.4"],
    fixtureIds: ["usr_kirill", "hw_kirill_overdue1", "hw_kirill_overdue2", "usr_sasha", "usr_egor", "usr_nikita", "usr_zakhar", "usr_vera"],
    check: (store, now) => {
      const created = (studentId: string) => ms(store.users.get(studentId)!.createdAt);
      const overdue = store.homeworks
        .by("studentId", USER.kirill)
        .filter((row) => isOverdue(store, row.id, now) && ms(row.deadlineAt) > daysBefore(now, 30));
      const sasha = recentMarks(store, USER.sasha, now, 14);
      const egor = lastActiveAt(store, USER.egor, now);
      const zakhar = lastActiveAt(store, USER.zakhar, now);
      const vera = recentMarks(store, USER.vera, now, 60);
      return (
        overdue.length === 2 &&
        // notSolved: ≥ 3 red within 14 days and red × 2 ≥ marked; still active, so «warn».
        sasha.red >= 3 &&
        sasha.red * 2 >= sasha.marked &&
        (lastActiveAt(store, USER.sasha, now) ?? 0) > daysBefore(now, 14) &&
        // inactive: last active between 14 and 60 days ago.
        egor !== null &&
        egor < daysBefore(now, 14) &&
        egor > daysBefore(now, 60) &&
        // neverStarted: 14…60 days old, no activity.
        lastActiveAt(store, USER.nikita, now) === null &&
        created(USER.nikita) < daysBefore(now, 14) &&
        created(USER.nikita) > daysBefore(now, 60) &&
        // gone: active once, nothing within 60 days.
        zakhar !== null &&
        zakhar < daysBefore(now, 60) &&
        created(USER.zakhar) < daysBefore(now, 60) &&
        // newcomer: under 14 days, nothing yet.
        lastActiveAt(store, USER.vera, now) === null &&
        vera.marked === 0 &&
        created(USER.vera) > daysBefore(now, 14) &&
        created(USER.vera) <= now &&
        store.homeworks.by("studentId", USER.vera).length === 0
      );
    },
  },
  {
    key: "statistics.ai.runsAndNonRuns",
    kind: "fixture",
    requiredBy: ["93-sync-developer §3.4"],
    fixtureIds: [],
    check: (store, now) => {
      const recent = store.auditLogs.filter((row) => row.category === "AI" && ms(row.createdAt) > daysBefore(now, 30) && ms(row.createdAt) <= now);
      const paid = (action: string) => recent.some((row) => row.action === action && row.outcome === "ok" && row.costRub !== null);
      return (
        paid("solution.check") &&
        paid("lesson_plan.shortlist") &&
        paid("lesson_plan.generate") &&
        paid("student_portrait.generate") &&
        recent.some((row) => row.outcome === "failed" && !row.action.startsWith("ai.")) &&
        recent.some((row) => row.action === "ai.refused") &&
        recent.some((row) => row.action === "ai.plan_failed")
      );
    },
  },
  {
    key: "journal.everySection",
    kind: "fixture",
    requiredBy: ["93-sync-developer §3.4"],
    fixtureIds: [],
    check: (store) => {
      const rows = store.auditLogs.all();
      const has = (action: string) => rows.some((row) => row.action === action);
      const actions = [
        "homework.assign",
        "lesson.attendance",
        "progress.status",
        "parent_call.record",
        "auth.login_blocked",
        "topic.update",
        "ai.refused",
        "developer.availability_check",
        "system.retention",
      ];
      const diff = rows.find((row) => row.action === "developer.settings_saved" && Array.isArray(row.meta?.changes) && row.meta.changes.length > 1);
      return (
        actions.every(has) &&
        diff !== undefined &&
        rows.some((row) => row.action === "server.error" && row.outcome === "failed") &&
        rows.some((row) => row.meta?.i18n === undefined)
      );
    },
  },
  {
    key: "monitor.seeded",
    kind: "fixture",
    requiredBy: ["93-sync-developer §3.4"],
    fixtureIds: [],
    check: (store, now) => {
      const { script, checks, telegram } = store.monitor;
      return (
        [script.gapAt, script.restartAt, script.unreachableAt, script.degradedAt].every((at) => ms(at) < now && ms(at) > daysBefore(now, 7)) &&
        checks.length === 0 &&
        telegram.lastSuccess !== null &&
        ms(telegram.lastSuccess.at) < now &&
        telegram.lastFailure === null
      );
    },
  },
  // ───────────────────────────── site sync (93): whiteboard §3.7 ─────────────────────────────
  {
    key: "board.sheets.named",
    kind: "fixture",
    requiredBy: ["101 §4", "101 §11"],
    fixtureIds: ["les_live", "wb_live_derivation", "wb_live_card_010203", "wb_live_card_010213", "wb_live_igor_curve"],
    steps: ["let Мария in on the board of the lesson: sheet 7 «Мария В.» appears"],
    check: (store, now) => {
      const board = store.boards.findUnique("lessonId", "les_live");
      const items = store.boardItems.by("lessonId", "les_live");
      const sheets = new Set(items.map((row) => row.page));
      return (
        board !== undefined &&
        board.pageCount === 6 &&
        board.sheetOwners.map((owner) => owner?.id ?? null).join() === [null, USER.artem, USER.kirill, USER.polina, USER.polina, null].join() &&
        board.sheetOwners.every((owner) => owner === null || owner.name === store.users.get(owner.id)?.name) &&
        store.boards.size === 1 &&
        whiteboardPhase(lesson(store, "les_live"), now) === "open" &&
        // The one who has not come has nothing on his sheet.
        [0, 1, 3, 4, 5].every((page) => sheets.has(page)) &&
        sheets.size === 5 &&
        items.every((row) => fitsSheet(itemBounds(row)) && row.deletedAt === null && ms(row.createdAt) <= now) &&
        // A text on the board is a condition card and nothing else (95-sync-whiteboard C1).
        items.some((row) => row.kind === "TEXT") &&
        items.filter((row) => row.kind === "TEXT").every((row) => "card" in row.data && row.data.card === true)
      );
    },
  },
  {
    key: "board.sheets.secondOfOne",
    kind: "fixture",
    requiredBy: ["101 §4.1", "101 R13"],
    fixtureIds: ["les_live", "usr_polina", "wb_live_polina_draft"],
    check: (store) => {
      const board = store.boards.findUnique("lessonId", "les_live");
      const own = board ? ownSheets(board.sheetOwners, USER.polina) : [];
      return own.join() === "3,4" && store.boardItems.get("wb_live_polina_draft")?.page === own[1];
    },
  },
  {
    key: "board.studentOwnItem",
    kind: "fixture",
    requiredBy: ["93-sync-whiteboard §3.7"],
    fixtureIds: ["les_live", "usr_artem", "wb_live_artem_line"],
    check: (store) =>
      participant(store, "les_live", USER.artem) !== undefined &&
      store.boardItems.by("authorId", USER.artem).some((row) => row.lessonId === "les_live") &&
      store.boardItems.by("lessonId", "les_live").some((row) => row.authorId !== USER.artem),
  },
  {
    key: "board.image",
    kind: "fixture",
    requiredBy: ["93-sync-whiteboard §3.7"],
    fixtureIds: ["wb_live_photo"],
    check: (store) => {
      const row = store.boardItems.get("wb_live_photo");
      return row !== undefined && row.kind === "IMAGE" && row.sample !== null && row.imageMime === "image/jpeg" && "h" in row.data && row.data.w === 360 && row.data.h === 480;
    },
  },
  {
    key: "board.phases.notOpen",
    kind: "fixture",
    requiredBy: ["93-sync-whiteboard §3.7"],
    fixtureIds: ["les_ilya_tomorrow", "les_unscheduled", "les_g_unfinalized"],
    check: (store, now) =>
      whiteboardPhase(lesson(store, "les_ilya_tomorrow"), now) === "upcoming" &&
      whiteboardPhase(lesson(store, "les_unscheduled"), now) === "unscheduled" &&
      whiteboardPhase(lesson(store, "les_g_unfinalized"), now) === "closed" &&
      ["les_ilya_tomorrow", "les_unscheduled", "les_g_unfinalized", "les_dasha_soon"].every((id) => store.boards.findUnique("lessonId", id) === undefined),
  },
  // ───────────────────────────── site sync of 23.12.2026 (95 / 96): shell §3.6 ─────────────────────────────
  {
    key: "parentCalls.summary",
    kind: "fixture",
    requiredBy: ["95-sync-shell §3.6", "95-sync-teacher-students §3.6 F2"],
    fixtureIds: ["usr_dev", "usr_artem", "usr_maria", "usr_sofia", "usr_kirill"],
    steps: ["the developer opens the bell: the two unread old reminders go read, one row «Пора позвонить: 4 ученика» with 1 overdue appears"],
    check: (store, now) => {
      const reminders = store.notifications.by("userId", USER.dev).filter((row) => row.type === "parent_call_due");
      const summary = summarizeDueParentCalls(
        store.users.by("role", "STUDENT").map((student) => {
          const reached = store.parentCalls.by("studentId", student.id).filter((call) => call.outcome === "REACHED").map((call) => call.calledAt).sort();
          const last = reached[reached.length - 1];
          return { createdAt: new Date(student.createdAt), lastReachedAt: last ? new Date(last) : null };
        }),
        null,
        new Date(now),
      );
      return (
        // The rows of the old kind, one per student: no summary is stored yet.
        reminders.length === 3 &&
        reminders.filter((row) => row.readAt === null).length === 2 &&
        reminders.every((row) => row.href?.startsWith("/developer/calls?studentId=") === true) &&
        summary.total === 4 &&
        summary.overdue === 1 &&
        summary.hasNews
      );
    },
  },
  {
    key: "login.passwordWeak",
    kind: "fixture",
    requiredBy: ["95-sync-shell §2.3, §3.6"],
    fixtureIds: ["usr_orphan"],
    check: (store) => {
      const madeFromName = (userId: string) => {
        const user = store.users.get(userId)!;
        return isPasswordFromName(user.password, { name: user.name, login: user.email });
      };
      const demo: readonly string[] = Object.values(DEMO_PASSWORDS);
      return madeFromName(USER.orphan) && !demo.includes(store.users.get(USER.orphan)!.password) && !madeFromName(USER.ilya);
    },
  },
  {
    key: "profile.nameTaken",
    kind: "script",
    requiredBy: ["95-sync-shell §2.4, §3.6"],
    fixtureIds: ["usr_egor", "usr_sofia"],
    steps: ["sign in as sofia@example.com", "settings → «Имя и пароль» → the name «Егор Лебедев» → refused: the name belongs to another person", "the same with «егор  лебедев»: case and spaces do not make another name"],
  },
  {
    key: "login.lockout.deviceWide",
    kind: "script",
    requiredBy: ["95-sync-shell §2.2, §3.6"],
    fixtureIds: [],
    steps: ["60 failed sign-ins from this device within 10 minutes, each with another login", "the next attempt, with any login and the right password → 429 rateLimited", "successful sign-ins do not count: they give their hit back"],
  },
  // ───────────────────────────── teacher-students §3.6 ─────────────────────────────
  {
    key: "students.namesakes",
    kind: "fixture",
    requiredBy: ["95-sync-teacher-students §3.6 F1", "95-sync-lessons §3.6"],
    fixtureIds: ["usr_egor", "usr_egor2"],
    check: (store) => {
      const pair = store.users.filter((user) => user.name === "Егор Лебедев");
      const twin = store.users.get(USER.egor2);
      return (
        pair.length === 2 &&
        pair[0]!.email !== pair[1]!.email &&
        twin?.email === "lebedev.egor2@example.com" &&
        // Nobody's favourite and without any history, so no other persona's numbers move.
        store.favorites.by("studentId", USER.egor2).length === 0 &&
        store.homeworks.by("studentId", USER.egor2).length === 0 &&
        store.participants.by("studentId", USER.egor2).length === 0 &&
        store.parentCalls.by("studentId", USER.egor2).length === 0 &&
        store.profiles.findUnique("userId", USER.egor2) === undefined
      );
    },
  },
  {
    key: "lessons.submissionWithoutCheck.outsideFocus",
    kind: "fixture",
    requiredBy: ["95-sync-teacher-students §3.6 F3"],
    fixtureIds: ["les_held_coled", "usr_sasha", "usr_anna"],
    check: (store, now) => {
      const row = lesson(store, "les_held_coled");
      const waiting = itemsOf(store, participant(store, row.id, USER.sasha).id).filter((entry) => entry.item.result === null);
      return (
        // The closed lesson keeps the number open: «не решил» would not be true (`needsTeacherVerdict`).
        row.status === "FINISHED" &&
        row.teacherId === USER.anna &&
        waiting.length === 1 &&
        waiting[0]!.latest !== undefined &&
        isCheckSkipped(waiting[0]!.latest) &&
        now - ms(waiting[0]!.latest.submittedAt) < UNMARKED_SUBMISSION_MS &&
        // Neither a favourite nor a student of a lesson that runs now or starts within a week.
        !store.favorites.by("teacherId", USER.anna).some((favorite) => favorite.studentId === USER.sasha) &&
        !store.participants.by("studentId", USER.sasha).some((entry) => isUpcomingFocusLesson(lesson(store, entry.lessonId), now))
      );
    },
  },
  {
    key: "homeworks.aiTextFormulas",
    kind: "fixture",
    requiredBy: ["95-sync-student §3.7 F4", "95-sync-teacher-students §3.6 F4"],
    fixtureIds: ["hw_ilya_overdue", "hw_sasha_open"],
    check: (store) => {
      const resultOf = (assignmentId: string, label: string) => {
        const check = checksOf(store, assignmentId)[0];
        return check ? store.homeworkCheckResults.by("checkId", check.id).find((row) => row.homeworkNumberId === numberId(label)) : undefined;
      };
      const short = resultOf("hw_ilya_overdue", "118");
      const long = resultOf("hw_sasha_open", "215")?.recognizedAnswer ?? "";
      return (
        // A formula in the answer and in the comment, and neither gives the reference answer away.
        short?.recognizedAnswer?.includes("\\dfrac") === true &&
        short.comment?.includes("$") === true &&
        studentViewOf(store, "hw_ilya_overdue").some((row) => row.number === "118" && row.comment === short.comment && row.recognizedAnswer === short.recognizedAnswer) &&
        // Five parts and more: shown by its beginning and end, a formula never cut in half.
        long.includes("$") &&
        shortenRecognizedAnswer(long).includes("…") &&
        shortenRecognizedAnswer(long).split("$").length % 2 === 1
      );
    },
  },
  // ───────────────────────────── student §3.7 ─────────────────────────────
  {
    key: "homework.check.hiddenComment",
    kind: "fixture",
    requiredBy: ["95-sync-student §3.7 F5"],
    fixtureIds: ["hw_dasha_first", "num_113"],
    check: (store) => {
      const check = checksOf(store, "hw_dasha_first")[0];
      const stored = check ? store.homeworkCheckResults.by("checkId", check.id)[0] : undefined;
      const shown = studentViewOf(store, "hw_dasha_first")[0];
      return (
        stored?.verdict === "INCORRECT" &&
        stored.comment?.includes("правильный ответ") === true &&
        shown?.verdict === "INCORRECT" &&
        shown.comment === getDictionary("ru").student.hiddenComment &&
        statusOf(store, USER.dasha, "113")?.status === "RED"
      );
    },
  },
  {
    key: "notifications.assignedLessonCancelled.boardPdf",
    kind: "fixture",
    requiredBy: ["95-sync-student §3.7 F8", "95-sync-whiteboard §3.7"],
    fixtureIds: ["usr_ilya", "usr_polina", "usr_artem", "usr_kirill", "les_open_past", "les_g_unfinalized"],
    check: (store) => {
      const pdfNotice = (userId: string, lessonId: string) =>
        studentNotifications(store, userId, "whiteboard-pdf").some(
          (row) => row.href === `/board/${lessonId}/pdf` && row.params?.until === store.boardPdfs.get(lessonId)?.expiresAt,
        );
      const cancelled = studentNotifications(store, USER.ilya, "lesson-cancelled");
      return (
        cancelled.some((row) => row.params?.variant === "assigned") &&
        cancelled.some((row) => row.params?.variant === undefined) &&
        pdfNotice(USER.ilya, "les_open_past") &&
        pdfNotice(USER.polina, "les_open_past") &&
        [USER.artem, USER.polina, USER.kirill].every((userId) => pdfNotice(userId, "les_g_unfinalized")) &&
        store.notifications.filter((row) => row.type === "whiteboard-pdf").length === 5
      );
    },
  },
  // ───────────────────────────── lessons §3.6 (96 R11) ─────────────────────────────
  {
    key: "planner.live.awaitingUrgent.twoTopics.reopened",
    kind: "fixture",
    requiredBy: ["95-sync-lessons §3.6", "96 R11"],
    fixtureIds: ["les_live_igor", "usr_igor", "usr_sofia"],
    check: (store, now) => {
      const row = lesson(store, "les_live_igor");
      const items = itemsOf(store, participant(store, row.id, USER.sofia).id);
      const waiting = items.filter((entry) => entry.item.result === null && entry.latest?.status === "DONE");
      const unchecked = waiting.filter((entry) => entry.latest !== undefined && isCheckSkipped(entry.latest));
      const waitedMinutes = (entry: (typeof items)[number]) => (now - ms(entry.latest?.submittedAt)) / 60_000;
      const reopened = waiting.find((entry) => entry.item.homeworkNumberId === numberId("204"));
      const history = store.progressEvents
        .by("studentNumber", `${USER.sofia}|${numberId("204")}`)
        .filter((event) => event.context.itemId === reopened?.item.id)
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
      return (
        deriveLessonStatus(row, now) === "ACTIVE" &&
        row.teacherId === USER.igor &&
        store.coTeachers.by("lessonId", row.id).length === 0 &&
        store.participants.by("lessonId", row.id).length === 3 &&
        unchecked.length === 2 &&
        unchecked.some((entry) => waitedMinutes(entry) >= store.settings.lessonIdleAlertMinutes) &&
        numberTopics(store, items.map((entry) => entry.item.homeworkNumberId)).size === 2 &&
        // «Не решил» was taken off by the second hand-in; the colour stays red until the next mark.
        reopened !== undefined &&
        reopened.submissions.length === 2 &&
        lastLessonMark(history) === "NOT_SOLVED" &&
        statusOf(store, USER.sofia, "204")?.status === "RED"
      );
    },
  },
  {
    key: "planner.live.noNumbers.away",
    kind: "fixture",
    requiredBy: ["95-sync-lessons §3.6", "96 R11"],
    fixtureIds: ["les_live_igor", "usr_orphan", "usr_zakhar"],
    check: (store) => {
      const waiting = participant(store, "les_live_igor", USER.orphan);
      const excused = participant(store, "les_live_igor", USER.zakhar);
      return (
        waiting.joinedAt !== null &&
        waiting.attendance === "PRESENT" &&
        itemsOf(store, waiting.id).length === 0 &&
        excused.attendance === "EXCUSED" &&
        excused.joinedAt === null &&
        itemsOf(store, excused.id).every((entry) => entry.item.result === null && entry.submissions.length === 0)
      );
    },
  },
  {
    key: "planner.leaders.developer",
    kind: "fixture",
    requiredBy: ["95-sync-lessons §3.6", "96 R11"],
    fixtureIds: ["les_dev_lead", "usr_dev", "usr_sofia"],
    check: (store, now) => {
      const row = lesson(store, "les_dev_lead");
      return row.isOpen && row.teacherId === USER.dev && ms(row.startsAt) > now && calendarDaysBetweenMsk(now, ms(row.startsAt)) === 2 && participant(store, row.id, USER.sofia) !== undefined;
    },
  },
  // ───────────────────────────── whiteboard §3.7 ─────────────────────────────
  {
    key: "board.submitRegion.severalNumbersAndCard",
    kind: "fixture",
    requiredBy: ["95-sync-whiteboard §3.7"],
    fixtureIds: ["les_live", "usr_polina", "usr_artem", "wb_live_card_010205", "wb_live_polina_work1", "wb_live_polina_work2"],
    check: (store) => {
      /** Numbers a student may hand in now: open ones without a check in flight, the extra part only when it is unlocked. */
      const open = (studentId: string) => {
        const entries = itemsOf(store, participant(store, "les_live", studentId).id);
        const states = entries.map((entry) => ({ isExtra: entry.item.isExtra, result: entry.item.result, latestVerdict: entry.latestVerdict }));
        const unlocked = isExtraPartUnlocked(states);
        return entries
          .filter((entry, index) => !isLessonItemClosed(states[index]!) && entry.latest?.status !== "PENDING" && entry.latest?.status !== "CHECKING" && (!entry.item.isExtra || unlocked))
          .map((entry) => store.numbers.get(entry.item.homeworkNumberId)!.number);
      };
      const card = store.boardItems.get("wb_live_card_010205");
      const work = store.boardItems.by("authorId", USER.polina).filter((row) => row.page === card?.page);
      return (
        open(USER.polina).join() === "010205,010206,010207,010209" &&
        open(USER.artem).join() === "010213" &&
        card !== undefined &&
        "text" in card.data &&
        card.data.text.startsWith("№ 010205") &&
        work.length === 2 &&
        // Her lines stand right under the card, on its page, and touch nothing.
        work.every((row) => row.kind === "STROKE" && row.page === card.page && itemBounds(row).minY > itemBounds(card).maxY)
      );
    },
  },
  {
    key: "board.pdf.withinSevenDays",
    kind: "fixture",
    requiredBy: ["95-sync-whiteboard §3.7", "96 R27"],
    fixtureIds: ["les_open_past", "les_g_unfinalized", "usr_ilya", "usr_polina", "usr_anna"],
    check: (store, now) =>
      store.boardPdfs.size === 2 &&
      store.boardPdfs.all().every((pdf) => {
        const row = lesson(store, pdf.lessonId);
        const window = whiteboardWindow(row);
        return (
          window !== null &&
          pdf.createdAt === window.closesAt.toISOString() &&
          pdf.expiresAt === whiteboardPdfExpiresAt(window.closesAt).toISOString() &&
          ms(pdf.createdAt) <= now &&
          ms(pdf.expiresAt) > now &&
          pdf.pageCount >= 1 &&
          // For the leader and for a student of the lesson; the board's own rows are gone.
          row.teacherId === USER.anna &&
          participant(store, row.id, USER.polina) !== undefined &&
          store.boards.findUnique("lessonId", row.id) === undefined
        );
      }) &&
      participant(store, "les_open_past", USER.ilya) !== undefined,
  },
  // ───────────────────────────── developer §3.4 ─────────────────────────────
  {
    key: "statistics.hours.creditedUnmarkedDeveloper",
    kind: "fixture",
    requiredBy: ["95-sync-developer §3.4"],
    fixtureIds: ["les_prev_open", "les_prev_igor", "les_prev_anna", "les_unmarked", "les_dev_held", "les_held_anna"],
    check: (store, now) => {
      const over = (id: string) => deriveLessonStatus(lesson(store, id), now) === "FINISHED";
      const attendance = (id: string) => store.participants.by("lessonId", id).map((row) => row.attendance);
      const credited = (id: string) => over(id) && attendance(id).some((value) => value === "PRESENT" || value === "LATE");
      const daysAgo = (id: string) => (now - ms(lesson(store, id).startsAt)) / DAY_MS;
      return (
        // The comparison period has lessons of both teachers, one of them open.
        ["les_prev_open", "les_prev_igor", "les_prev_anna"].every((id) => credited(id) && daysAgo(id) > 30 && daysAgo(id) < 40) &&
        lesson(store, "les_prev_open").isOpen &&
        attendance("les_prev_igor").join() === "LATE" &&
        // Nobody marked who came: over, stored as closed, not credited.
        over("les_unmarked") &&
        lesson(store, "les_unmarked").status === "FINISHED" &&
        attendance("les_unmarked").join() === "UNKNOWN" &&
        lesson(store, "les_dev_held").teacherId === USER.dev &&
        credited("les_dev_held") &&
        // Егор was marked present only before his last own activity.
        (lastActiveAt(store, USER.egor, now) ?? 0) > ms(lesson(store, "les_prev_open").startsAt)
      );
    },
  },
  {
    key: "statistics.topics.levels",
    kind: "fixture",
    requiredBy: ["95-sync-developer §3.4"],
    fixtureIds: ["top_exp", "usr_artem", "usr_polina", "usr_sasha"],
    check: (store, now) => {
      const numbers = store.numbers.by("topicId", TOPIC.exp);
      const solved = (studentId: string) =>
        store.statuses
          .by("studentId", studentId)
          .filter((row) => (row.status === "GREEN" || row.status === "YELLOW") && numbers.some((number) => number.id === row.homeworkNumberId))
          .map((row) => ({ level: numberLevel(store.numbers.get(row.homeworkNumberId)!.number) ?? 0, days: (now - ms(row.statusChangedAt)) / DAY_MS }));
      const topLevel = (studentId: string, daysAgo: number) => Math.max(0, ...solved(studentId).filter((row) => row.days >= daysAgo).map((row) => row.level));
      const levels = numbers.map((row) => numberLevel(row.number));
      return (
        numbers.length === 8 &&
        [1, 2, 3].every((level) => levels.includes(level)) &&
        // No other fixture number has a level.
        store.numbers.filter((row) => row.topicId !== TOPIC.exp && numberLevel(row.number) !== null).length === 0 &&
        // Two students rose lately, one a month before; Полина has reached level 3.
        topLevel(USER.artem, 15) === 1 &&
        topLevel(USER.artem, 0) === 2 &&
        topLevel(USER.polina, 15) === 2 &&
        topLevel(USER.polina, 0) === 3 &&
        topLevel(USER.sasha, 46) === 1 &&
        topLevel(USER.sasha, 0) === 2 &&
        // Nobody solved anything before he had an account.
        [USER.artem, USER.polina, USER.sasha].every((id) => solved(id).every((row) => row.days < (now - ms(store.users.get(id)!.createdAt)) / DAY_MS))
      );
    },
  },
  {
    key: "content.brokenFormula",
    kind: "fixture",
    requiredBy: ["95-sync-developer §3.4", "96 R43"],
    fixtureIds: ["num_220"],
    check: (store) => store.numbers.get(numberId("220"))?.conditionLatex?.includes("$\\frac{1}{x$") === true,
  },
  {
    key: "journal.decemberActions",
    kind: "fixture",
    requiredBy: ["95-sync-shell §3.6", "95-sync-developer §3.4", "95-sync-lesson-call §3.11", "99 §9"],
    fixtureIds: ["les_g4", "hw_dasha_first", "usr_sofia", "usr_kirill"],
    check: (store, now) => {
      const rows = store.auditLogs.all();
      const calls = rows.filter((row) => row.action.startsWith("lesson.call_"));
      return (
        rows.some((row) => row.action === "profile.name_change" && row.actorId === USER.sofia && row.targetLabel === store.users.get(USER.sofia)?.name) &&
        rows.some((row) => row.action === "auth.login" && row.outcome === "failed" && row.meta?.login === "ma…") &&
        rows.some((row) => row.action === "solution.check" && row.model === store.settings.aiCheckModel) &&
        calls.length === 4 &&
        calls.every((row) => row.targetId === "les_g4") &&
        calls.filter((row) => row.outcome === "failed").length === 2 &&
        // The alert «Ошибки на платформе» counts none of them, and none of the wrong passwords (99 O14).
        rows.filter((row) => row.outcome === "failed" && ms(row.createdAt) > daysBefore(now, 1)).length === 4 &&
        rows.filter(journalWhere(parseJournalFilters(ERRORS_JOURNAL), now)).length === 2
      );
    },
  },
  // ───────────────────────────── lesson call §3.11 ─────────────────────────────
  {
    key: "lessonCall.phases",
    kind: "fixture",
    requiredBy: ["95-sync-lesson-call §3.11"],
    fixtureIds: ["les_live", "les_live_igor", "les_dasha_soon", "les_ilya_tomorrow", "les_unscheduled", "les_g_unfinalized"],
    check: (store, now) => {
      const phase = (id: string, role: "leader" | "student", at = now) => lessonCallPhase(lesson(store, id), role, at);
      return (
        // The demo shows the calls: the site's own default is «off».
        lessonCallsEnabled(store.settings, [USER.anna]) &&
        // A group: open for everybody. Nobody has been removed from a call.
        phase("les_live", "student") === "open" &&
        phase("les_live", "leader") === "open" &&
        phase("les_live_igor", "leader") === "open" &&
        store.participants.all().every((row) => row.callRemovedAt === null) &&
        // One to one, today: the teacher may come in already, the student five minutes before the start.
        phase("les_dasha_soon", "leader") === "open" &&
        phase("les_dasha_soon", "student") === "upcoming" &&
        phase("les_dasha_soon", "student", now + 6 * 60_000) === "open" &&
        phase("les_ilya_tomorrow", "leader") === "upcoming" &&
        phase("les_unscheduled", "leader") === "unscheduled" &&
        phase("les_g_unfinalized", "leader") === "closed"
      );
    },
  },
  {
    key: "lessonCall.demoRoom",
    kind: "control",
    requiredBy: ["95-sync-lesson-call §3.5.8", "96 R9, R10"],
    fixtureIds: ["les_live"],
    control: "callScript",
    steps: ["callCrowd = true → the grid of 12", "callNextJoin → the next join is refused with that reason", "videoServer = 'down' → «Видеосервер не отвечает»; 'off' → no calls anywhere"],
  },
  // ───────────────────────────── site sync (98) ─────────────────────────────
  {
    key: "draft.solo.countedNumber",
    kind: "fixture",
    requiredBy: ["97-sync-staff §3.7"],
    fixtureIds: ["hp_solo", "usr_ilya", "hw_ilya_failed"],
    check: (store, now) => {
      const rows = store.participants.by("lessonId", "hp_solo");
      const statuses = store.lessonItems.by("participantId", rows[0]!.id).map((item) => store.statuses.findUnique("studentNumber", `${USER.ilya}|${item.homeworkNumberId}`));
      const active = store.homeworks.get("hw_ilya_failed")!;
      return (
        rows.length === 1 &&
        rows[0]!.issuedAssignmentId === null &&
        // One number is counted already (the red chip, the refused issue), one is in a homework that is still ahead.
        statuses.filter((row) => row?.status === "GREEN" || row?.status === "YELLOW").length === 1 &&
        ms(active.deadlineAt!) > now &&
        store.homeworkNumbers.by("assignmentId", active.id).some((link) => link.homeworkNumberId === numberId("010208"))
      );
    },
  },
  {
    key: "draft.editedByHand",
    kind: "fixture",
    requiredBy: ["97-sync-staff §3.7"],
    fixtureIds: ["hp_solo"],
    check: (store) => {
      const row = participant(store, "hp_solo", USER.ilya);
      const params = lesson(store, "hp_solo").planParams;
      const edited = params?.manualEdits?.[row.id];
      return row.planSummary !== null && row.planGeneratedAt !== null && edited !== undefined && ms(edited) > ms(row.planGeneratedAt);
    },
  },
  {
    key: "draft.manual",
    kind: "fixture",
    requiredBy: ["97-sync-staff §3.7"],
    fixtureIds: ["hp_manual"],
    check: (store) => {
      const row = participant(store, "hp_manual", USER.maria);
      const items = store.lessonItems.by("participantId", row.id);
      return (
        row.planGeneratedAt !== null &&
        row.planSummary === null &&
        items.length === 4 &&
        // Nothing counted: this draft can be issued.
        items.every((item) => !["GREEN", "YELLOW"].includes(store.statuses.findUnique("studentNumber", `${USER.maria}|${item.homeworkNumberId}`)?.status ?? "")) &&
        lesson(store, "hp_manual").autoTitle
      );
    },
  },
  {
    key: "planner.openLesson.nobody",
    kind: "fixture",
    requiredBy: ["98 §3.5"],
    fixtureIds: ["les_open_nobody", "les_open_empty"],
    check: (store, now) =>
      ms(lesson(store, "les_open_nobody").startsAt!) > now &&
      ms(lesson(store, "les_open_empty").startsAt!) < now &&
      ["les_open_nobody", "les_open_empty"].every((id) => lesson(store, id).isOpen && store.participants.by("lessonId", id).length === 0),
  },
  {
    key: "notifications.homeworkSubmitted",
    kind: "fixture",
    requiredBy: ["98 §6", "97-sync-student-shell §3.5"],
    fixtureIds: ["usr_anna", "usr_igor", "usr_olga", "hw_sasha_open", "hw_ilya_uncertain", "hw_artem_running", "hw_ilya_later", "hw_ilya_done", "hw_ilya_open"],
    check: (store) => {
      const rows = store.notifications.filter((row) => row.type === "homework-submitted");
      const of = (userId: string) => rows.filter((row) => row.userId === userId);
      const params = (assignmentId: string) => rows.find((row) => row.params?.assignmentId === assignmentId)?.params;
      return (
        rows.length === 14 &&
        // One homework — one row at a recipient, and he issued it.
        new Set(rows.map((row) => `${String(row.params?.assignmentId)}|${row.userId}`)).size === rows.length &&
        rows.every((row) => store.homeworks.get(String(row.params?.assignmentId))?.issuedById === row.userId) &&
        of(USER.anna).filter((row) => row.readAt === null).length === 4 &&
        of(USER.igor).length === 4 &&
        of(USER.olga).length === 0 &&
        // Every state of the text: photos that wait, verdicts, the check that found nothing.
        params("hw_artem_running")?.photos === 2 &&
        params("hw_sasha_open")?.incorrect === 2 &&
        params("hw_sasha_open")?.uncertain === 1 &&
        params("hw_ilya_uncertain")?.correct === 3 &&
        params("hw_ilya_later")?.nothingFound === true &&
        // Without the AI: photos that wait for him, and those he has checked.
        params("hw_orphan_sent")?.photos === 25 &&
        params("hw_orphan_checked")?.reviewed === true
      );
    },
  },
  // ───────────────────────────── site sync (99 §9) ─────────────────────────────
  {
    key: "home.laterToday",
    kind: "fixture",
    requiredBy: ["99 §7.2", "99 §9 F1"],
    fixtureIds: ["les_live_igor", "les_igor_day_1", "les_igor_day_2", "les_igor_day_3", "les_igor_day_4", "les_igor_day_5"],
    check: (store, now) => {
      const later = [1, 2, 3, 4, 5].map((index) => lesson(store, `les_igor_day_${index}`));
      const live = lesson(store, "les_live_igor");
      const liveEnds = ms(live.startsAt) + live.durationMinutes * 60_000;
      return (
        live.teacherId === USER.igor &&
        deriveLessonStatus(live, now) === "ACTIVE" &&
        // Five rows of «Дальше сегодня»: all five after the running one, within five hours — today, unless the seed is a late evening.
        later.every((row) => row.teacherId === USER.igor && row.autoTitle && !row.isOpen && ms(row.startsAt) > liveEnds && ms(row.startsAt) < now + 5 * 60 * 60_000) &&
        // One student each, his set empty: the menu has nothing to print.
        later.every((row) => {
          const people = store.participants.by("lessonId", row.id);
          return people.length === 1 && store.lessonItems.by("participantId", people[0]!.id).length === 0;
        })
      );
    },
  },
  {
    key: "photos.reviewedByTeacher",
    kind: "fixture",
    requiredBy: ["99 §5.2", "99 §9 F2"],
    fixtureIds: ["hw_maria_legacy", "usr_maria", "usr_anna"],
    check: (store) => {
      const photos = store.homeworkPhotos.by("assignmentId", "hw_maria_legacy");
      const newest = photos.map((row) => row.createdAt).sort().at(-1);
      const marks = store.progressEvents.by("studentId", USER.maria).filter((row) => row.source === "teacher" && row.context.assignmentId === "hw_maria_legacy");
      const row = store.notifications.find((entry) => entry.userId === USER.anna && entry.params?.assignmentId === "hw_maria_legacy");
      return (
        photos.length === 2 &&
        store.homeworkChecks.by("assignmentId", "hw_maria_legacy").length === 0 &&
        marks.length === 2 &&
        marks.every((mark) => mark.context.photosSeenAt === newest && mark.createdAt > newest! && mark.status === "GREEN") &&
        row?.params?.reviewed === true &&
        row.params.photos === 0 &&
        row.readAt !== null
      );
    },
  },
  {
    key: "overview.lessonsWithoutNumbers",
    kind: "fixture",
    requiredBy: ["99 §5.3", "99 §9 F4"],
    fixtureIds: ["usr_egor", "les_prev_open", "les_prev_igor", "usr_sasha", "les_dev_held"],
    check: (store, now) => {
      const without = (studentId: string) =>
        store.participants
          .by("studentId", studentId)
          .filter((row) => (row.attendance === "PRESENT" || row.attendance === "LATE") && ms(store.lessons.get(row.lessonId)?.startsAt) > daysBefore(now, 70))
          .filter((row) => store.lessonItems.by("participantId", row.id).length === 0)
          .map((row) => row.lessonId)
          .sort();
      return without(USER.egor).join() === "les_prev_igor,les_prev_open" && without(USER.sasha).join() === "les_dev_held";
    },
  },
  {
    key: "journal.broken",
    kind: "fixture",
    requiredBy: ["99 §7.9", "99 §9 F3"],
    fixtureIds: ["les_unscheduled", "usr_kirill", "usr_polina"],
    check: (store, now) => {
      const rows = (outcome: string) => store.auditLogs.filter(journalWhere(parseJournalFilters({ outcome }), now));
      const planFailed = (list: ReturnType<typeof rows>) => list.filter((row) => row.action === "ai.plan_failed").map((row) => row.meta?.reason);
      return (
        rows("failed").length === 11 &&
        rows("broken").length === 6 &&
        planFailed(rows("failed")).length === 2 &&
        planFailed(rows("broken")).join() === "emptyPlan" &&
        store.notifications.some((row) => row.userId === USER.dev && row.type === "dev_errors" && row.href?.includes("outcome=broken") === true)
      );
    },
  },
  // ───────────────────────────── consent to the AI, work without it (100 §9) ─────────────────────────────
  ...CONSENT_ROWS.map(
    ([row, userId]): MockCoverageRow => ({
      key: `consent.row${row}`,
      kind: "fixture",
      requiredBy: ["100 §4.1", "100 §9"],
      fixtureIds: [userId],
      check: (store) => consentTableRow(answersOf(store, userId)) === row,
    }),
  ),
  {
    key: "consent.entry.asked",
    kind: "fixture",
    requiredBy: ["101 §7", "101 R20"],
    fixtureIds: ["usr_kirill"],
    // He alone is asked as he comes in: everybody else has answered, or somebody has for him.
    check: (store) =>
      store.settings.aiEnabled &&
      store.users
        .by("role", "STUDENT")
        .filter((row) => aiMode(answersOf(store, row.id)) === "ask")
        .map((row) => row.id)
        .join() === USER.kirill,
  },
  { key: "consent.row11", kind: "control", requiredBy: ["100 §4.1"], fixtureIds: [], control: "parentAnswer" },
  { key: "consent.row12", kind: "control", requiredBy: ["100 §4.1"], fixtureIds: [], control: "parentAnswer" },
  {
    key: "consent.counter",
    kind: "fixture",
    requiredBy: ["100 §6.3", "100 §6.4"],
    fixtureIds: ["usr_vera", "usr_nikita", "usr_maria", "usr_egor2"],
    check: (store, now) => {
      const link = (id: string) => store.consentLinks.get(id);
      const day = 24 * 60 * 60 * 1000;
      return (
        // A teacher who has left sent it; a reminder was sent already; it is time for one; a cancelled answer left a link nobody has sent.
        !store.users.some((row) => row.name === link(USER.vera)?.sentByName) &&
        ms(link(USER.nikita)?.remindedAt) > now - 2 * day &&
        link(USER.maria)?.remindedAt === null &&
        ms(link(USER.maria)?.sentAt) < now - 3 * day &&
        link(USER.egor2)?.sentAt === null &&
        store.consentAnswers.by("studentId", USER.egor2).some((row) => row.endedReason === "cancelled") &&
        store.consentLinks.size === store.users.by("role", "STUDENT").length
      );
    },
  },
  {
    key: "consent.erased",
    kind: "fixture",
    requiredBy: ["100 §4.3"],
    fixtureIds: ["usr_ilya", "usr_sofia", "usr_sasha", "usr_egor"],
    check: (store) => {
      const notes = (studentId: string) =>
        store.homeworks.by("studentId", studentId).flatMap((row) => checksOf(store, row.id)).flatMap((row) => store.homeworkCheckResults.by("checkId", row.id)).filter((row) => row.errorNote !== null).length;
      const profile = (studentId: string) => store.profiles.findUnique("userId", studentId)?.aiPortrait ?? null;
      // With a permission everything is there, an hour after his own «no» as well; the «no» of a parent took it at once.
      return notes(USER.ilya) > 0 && profile(USER.ilya) !== null && notes(USER.sasha) > 0 && [USER.sofia, USER.egor].every((id) => notes(id) === 0 && profile(id) === null);
    },
  },
  {
    key: "homework.handedInWithoutAi",
    kind: "fixture",
    requiredBy: ["100 §3", "100 §9"],
    fixtureIds: ["usr_orphan", "hw_orphan_sent", "hw_orphan_late", "hw_orphan_checked", "hw_orphan_1"],
    check: (store, now) => {
      const photos = (id: string) => store.homeworkPhotos.by("assignmentId", id).map((row) => row.createdAt).sort();
      const deadline = (id: string) => homework(store, id).deadlineAt!;
      return (
        photos("hw_orphan_sent").length === 25 &&
        deadline("hw_orphan_sent") > photos("hw_orphan_sent").at(-1)! &&
        ms(deadline("hw_orphan_sent")) > now &&
        isOverdue(store, "hw_orphan_late", now) &&
        photos("hw_orphan_late")[0]! > deadline("hw_orphan_late") &&
        ms(photos("hw_orphan_late")[0]) < now &&
        photos("hw_orphan_checked").length === 2 &&
        statusOf(store, USER.orphan, "118")?.status === "GREEN" &&
        statusOf(store, USER.orphan, "120")?.status === "RED" &&
        photos("hw_orphan_1").length === 0 &&
        ["hw_orphan_sent", "hw_orphan_late", "hw_orphan_checked"].every((id) => checksOf(store, id).length === 0)
      );
    },
  },
  {
    key: "homework.sentInTimeOverdueNowhere",
    kind: "fixture",
    requiredBy: ["100 R22", "100 §9"],
    fixtureIds: ["usr_artem", "hw_artem_sent", "usr_anna"],
    check: (store, now) => {
      const row = homework(store, "hw_artem_sent");
      const photos = store.homeworkPhotos.by("assignmentId", row.id);
      return ms(row.deadlineAt) < now && photos.length === 2 && photos.every((photo) => photo.createdAt < row.deadlineAt!) && !isCompleted(store, row) && row.issuedById === USER.anna;
    },
  },
  {
    key: "notification.homeworkReviewed",
    kind: "fixture",
    requiredBy: ["100 §7.4"],
    fixtureIds: ["usr_orphan", "hw_orphan_checked"],
    check: (store) => {
      const row = store.notifications.get("homework-reviewed:hw_orphan_checked");
      return row?.userId === USER.orphan && row.readAt === null && row.href === "/student/homeworks/hw_orphan_checked" && row.params?.solved === 1 && row.params.unsolved === 1;
    },
  },
  {
    key: "lesson.withoutAi",
    kind: "fixture",
    requiredBy: ["100 §5.3", "100 §9"],
    fixtureIds: ["les_live_igor", "usr_sofia"],
    check: (store) => {
      const off = store.consentAnswers.by("studentId", USER.sofia).find((row) => row.endedAt === null && !row.aiAllowed)!;
      const handedIn = itemsOf(store, participant(store, "les_live_igor", USER.sofia).id).flatMap((entry) => entry.submissions);
      // The switch fell between them: before it the AI judged, after it the teacher will.
      return handedIn.filter((row) => row.submittedAt > off.createdAt).length === 2 && handedIn.every((row) => isCheckSkipped(row) === (row.submittedAt > off.createdAt));
    },
  },
  {
    key: "schedule.callSeatsShort",
    kind: "fixture",
    requiredBy: ["100 §7.3"],
    fixtureIds: ["les_open_nobody"],
    check: (store) => {
      const row = lesson(store, "les_open_nobody");
      return seatsExceedCall(row.capacity ?? 0, lessonCallsEnabled(store.settings, [row.teacherId!]));
    },
  },
  {
    key: "auth.termsGate",
    kind: "fixture",
    requiredBy: ["100 §8.1"],
    fixtureIds: ["usr_svetlana", "usr_anna", "usr_igor", "usr_olga", "usr_dev"],
    check: (store) => store.users.all().every((user) => (legalStatusOf(store, user).gate === "accept") === (user.id === USER.svetlana)),
  },
];
