/**
 * `TeacherStudentsApi` on the mock store — teacher home, students, the student card (homework review, assign
 * board, lessons tab), number statuses and deadlines, progress history, the PDF report
 * (docs/spec/04-teacher-students.md; 00 §2.8; 90-addendum-1 A.11; 90-addendum-2 A.2.8, A.2.19).
 *
 * Roles (00 §2.8 as changed by 91-sync-teacher-students, 92 R6 and 94 R4): students are shared — a TEACHER acts on
 * any student. The home, the list and create are TEACHER-only; delete is DEVELOPER-only (`403
 * developerRightsRequired`); the student card (card, overview, homeworks, assign board, lessons), favorites,
 * number statuses, password reset / issue / cancel / history / report / portrait / AI profile accept both staff
 * roles (the developer opens the card «as a teacher», 09.12.2026).
 *
 * Order of checks follows the site's handlers: role → rate limit → shape of the input (400) → ownership
 * (404) → effect.
 */
import type { TeacherStudentsApi } from "@/api/client";
import type {
  AssignBoardTopic,
  AttachedPhoto,
  CreatedStudent,
  ErrorKind,
  HomeworkAiEditState,
  HomeworkAiEditView,
  HomeworkAssignment,
  HomeworkCheck,
  HomeworkNumberStatus,
  IsoDateTime,
  PhotoRef,
  PlanErrorCode,
  ProgressHistoryEntry,
  ProgressHistoryReference,
  ProgressStatusEvent,
  StudentHomeworkDraft,
  StudentOverviewDto,
  StudentPortraitStatus,
  StudentPulseRow,
  TeacherHomeSummary,
  TeacherHomeworkAssignment,
  TeacherHomeworkCheck,
  TeacherHomeworkCheckResult,
  TeacherHomeworkNumber,
  TeacherStudentLesson,
  TeacherStudentRow,
  TopicHomeworkNumber,
} from "@/api/types";
import { AI_BUDGET_WINDOW_MS, AI_QUEUES, HOMEWORK_NUMBER_STATUSES, LIMITS, PDF_EXPORTS_IN_FLIGHT_MAX, RETRY_AFTER_SECONDS, aiBudgetLimit } from "@/api/types";
import { validateNewAccountInput } from "@/domain/account-validation";
import { teacherPlanDailyLimit } from "@/domain/ai-personal-limits";
import { mergeAiProfileParams } from "@/domain/audit-text";
import { homeworkLabelWithTopics } from "@/domain/auto-title";
import { homeworkAttentionRank, sortHomeworksByAttention } from "@/domain/homework-attention";
import { canRequestHomeworkEdit, planHomeworkEdit, toHomeworkAiEditView } from "@/domain/homework-edit";
import { formatInZone } from "@/domain/dates";
import { buildHomeworkPhotoGallery } from "@/domain/homework-photos";
import { assignmentTopics, pickMainTopicId } from "@/domain/homework-topics";
import { homeworkPdfFileNames } from "@/domain/homework-pdf-name";
import { nextFreeLogin } from "@/domain/login-suggest";
import { UNMARKED_SUBMISSION_MS, needsTeacherVerdict } from "@/domain/lesson-live";
import { lessonHistoryDate } from "@/domain/lesson-status";
import { DAY_MS } from "@/domain/moscow-time";
import { homeworkNumbersLabel } from "@/domain/notification-text";
import { compareHomeworkNumbers } from "@/domain/numbers";
import { guessNameGender } from "@/domain/person-name";
import { resolveParentCallReminder } from "@/domain/parent-call-state";
import { MAX_PASSWORD_LENGTH, validatePasswordStrength } from "@/domain/password-policy";
import { historyMayMissEarlier } from "@/domain/progress-history";
import { statusMarkedAt } from "@/domain/progress-timeline";
import { createRepeatGuard } from "@/domain/repeat-guard";
import { REPORT_PERIOD_META, parseReportPeriod } from "@/domain/report-period";
import { ERROR_KIND_GROUP } from "@/domain/solution-check-parse";
import { completionPercent, getStatusCounts } from "@/domain/statuses";
import { clippedText, isStorableDate } from "@/domain/storable";
import {
  compareStudentListRows,
  matchesStudentListFilters,
  matchesUserSearch,
  nextStudentListShow,
  parseStudentListParams,
  resolveStudentListScope,
} from "@/domain/student-list";
import { ACTIVITY_WINDOW_DAYS, buildStudentOverview, type OverviewInput, type StudentOverview } from "@/domain/student-overview";
import { isPortraitOutdated, PORTRAIT_REFRESH_INTERVAL_MS, PORTRAIT_RULES_SINCE, portraitNeedsRefresh } from "@/domain/student-portrait";
import { computeStudentStreak } from "@/domain/student-streak";
import { buildAttentionQueue, isLessonDoubtAwaitingTeacher, type AttentionHomeworkInput } from "@/domain/teacher-attention";
import { teacherReviewOf } from "@/domain/teacher-marks";
import type { AuditText } from "@/domain/audit-text";
import { PULSE_EXPANDED_LIMIT, PULSE_IDLE_DAYS, PULSE_LIMIT, calendarDaysAgo, pickLessonsToday, sortStudentsPulse } from "@/domain/teacher-pulse";
import { calendarDaysBetweenZoned, DEVICE_ZONE, SCHOOL_ZONE } from "@/domain/time-zone";
import { editSummary } from "@/domain/lesson-plan";
import { getDictionary } from "@/i18n/get-dictionary";
import { getMobileDictionary } from "@/i18n/mobile";
import type { Dictionary } from "@/lib/i18n/dictionary";
import { format, plural } from "@/lib/i18n/format";

import type { MockContext } from "../context";
import { forgetLoginAttempts } from "../rules/login-limits";
import { homeworkHref } from "../rules/notifications";
import { interpretSetEdit } from "../rules/homework-edit";
import type { ProgressReferences } from "../rules/progress";
import { activityTimesOf } from "../rules/student-activity";
import { deleteStudentAccount, studentDeletionFacts } from "../rules/student-delete";
import type { MockUser } from "../store/schema";

/**
 * `historySince` of the progress history [DECISION] [MOBILE] (93-sync-teacher-students §3.4 rule 8): the mock
 * database «switched the history on» eight weeks before the seed, because the fixtures are relative to T0.
 */
export const HISTORY_SINCE_BEFORE_T0_MS = 56 * DAY_MS;

/** The site's `AI_PROFILE_MERGE_WINDOW_MS` (`actions/student-profile.ts`): autosaves within 10 minutes merge. */
const AI_PROFILE_MERGE_WINDOW_MS = 10 * 60_000;

export function createTeacherStudents(ctx: MockContext): TeacherStudentsApi {
  const { store, errors, auth, guard, q, limits } = ctx;

  /** PDF exports being generated right now (the site's process-wide `pdfExportsInFlight`). */
  let reportsInFlight = 0;

  /** GREEN / YELLOW / RED counters of a list of statuses, with the two derived sums the site sends. */
  const progressOf = (statuses: (HomeworkNumberStatus | null)[]) => {
    const counts = getStatusCounts(statuses);
    const markedCount = counts.GREEN + counts.YELLOW + counts.RED;
    const solvedCount = counts.GREEN + counts.YELLOW;
    return { greenCount: counts.GREEN, yellowCount: counts.YELLOW, redCount: counts.RED, markedCount, solvedCount };
  };

  /** `null` clears, a colour sets, anything else (including a missing key) is invalid. */
  const parseStatus = (value: unknown): HomeworkNumberStatus | null | undefined =>
    value === null ? null : ctx.validate.oneOf(value, HOMEWORK_NUMBER_STATUSES) ? value : undefined;

  /**
   * The texts of delete / password reset are the notices of the screen the caller acts from: the teacher's
   * students list, or the developer's accounts screen (the site redirects there with the same code).
   * SPEC-GAP: 04 §6.1 names only the teacher's notices; the developer's variants are the site's behaviour.
   */
  const noticesFor = (user: MockUser) => (dict: Dictionary) =>
    user.role === "DEVELOPER" ? dict.students.accounts.notices : dict.students.list.notices;

  const checkDto = (check: HomeworkCheck, labelByNumberId: Map<string, string>): TeacherHomeworkCheck => {
    // A seeded in-flight check starts its timer at the first read by any client (90-addendum-6 §5).
    if (check.status === "PENDING" || check.status === "CHECKING") ctx.jobs.touch(check.id);

    const results: TeacherHomeworkCheckResult[] = [];
    for (const result of q.checkResults(check.id)) {
      // Results for numbers that are no longer in the assignment are dropped.
      const number = labelByNumberId.get(result.homeworkNumberId);
      if (number === undefined) continue;
      results.push({
        number,
        verdict: result.verdict,
        recognizedAnswer: result.recognizedAnswer,
        comment: result.comment,
        copySuspected: result.copySuspected,
        copyReason: result.copyReason,
        injectionSuspected: result.injectionSuspected,
        injectionNote: result.injectionNote,
      });
    }
    results.sort((left, right) => compareHomeworkNumbers(left.number, right.number));

    const photos: PhotoRef[] = [];
    for (const photo of q.checkPhotos(check.id)) {
      const file = ctx.files.ref(photo.fileId);
      if (file) photos.push({ fileId: file.id, originalName: file.originalName });
    }

    // `error` is the raw provider / server text: staff may read it, a student gets a code instead.
    return { id: check.id, status: check.status, error: check.error, createdAt: check.createdAt, checkedAt: check.checkedAt, photos, results };
  };

  /** The wire view of the last AI edit (the stored code is one of `PLAN_ERROR_CODES`). */
  const aiEditView = (assignment: HomeworkAssignment): HomeworkAiEditView | null => {
    const view = toHomeworkAiEditView(assignment.aiEdit, ctx.now());
    return view ? { ...view, error: view.error as PlanErrorCode | null } : null;
  };

  /** Attached photos plus the batches of every check (`buildHomeworkPhotoGallery`). */
  const photoGalleryOf = (assignment: HomeworkAssignment, numberIds: readonly string[]): TeacherHomeworkAssignment["photoGallery"] => {
    const assignmentId = assignment.id;
    const attached = q.homeworkPhotos(assignmentId).flatMap((photo) => {
      const file = ctx.files.ref(photo.fileId);
      return file ? [{ fileId: file.id, originalName: file.originalName, attachedAt: new Date(photo.createdAt) }] : [];
    });
    const rows = q.homeworkChecks(assignmentId).flatMap((check) =>
      q.checkPhotos(check.id).flatMap((photo) => {
        const file = ctx.files.ref(photo.fileId);
        return file ? [{ fileId: file.id, originalName: file.originalName, checkId: check.id, checkCreatedAt: check.createdAt, checkStatus: check.status }] : [];
      }),
    );
    // What a teacher has seen already: after his marks the attached photos no longer «ждут проверки» (99 §5.2).
    const review = attached.length > 0 ? teacherReviewOf(q.teacherMarks(assignment.studentId, numberIds), assignmentId, numberIds) : null;
    const gallery = buildHomeworkPhotoGallery(attached, rows, review);
    return {
      pending: gallery.pending,
      newestAt: gallery.newestAt,
      reviewedAt: gallery.reviewedAt,
      checked: gallery.checked.map((batch) => ({ ...batch, status: batch.status as HomeworkCheck["status"] })),
      total: gallery.total,
    };
  };

  const assignmentDto = (viewer: MockUser, assignment: HomeworkAssignment): TeacherHomeworkAssignment => {
    const numbers: TeacherHomeworkNumber[] = q.homeworkNumbers(assignment.id).map((number) => {
      const row = q.status(assignment.studentId, number.id);
      return {
        homeworkNumberId: number.id,
        number: number.number,
        topicId: number.topicId,
        topicTitle: q.topic(number.topicId)?.title ?? "",
        conditionLatex: number.conditionLatex,
        // The reference answer: staff only.
        answerLatex: number.answerLatex,
        status: row?.status ?? null,
        note: row?.note ?? "",
      };
    });
    const labelByNumberId = new Map(numbers.map((entry) => [entry.homeworkNumberId, entry.number] as const));

    const checks = q
      .homeworkChecks(assignment.id)
      .slice(0, LIMITS.homeworkChecksInReview)
      .map((check) => checkDto(check, labelByNumberId));

    const photos: AttachedPhoto[] = [];
    for (const photo of q.homeworkPhotos(assignment.id)) {
      const file = ctx.files.ref(photo.fileId);
      if (file) photos.push({ id: photo.id, fileId: file.id, originalName: file.originalName, mimeType: file.mimeType, createdAt: photo.createdAt });
    }

    const progress = progressOf(numbers.map((entry) => entry.status));
    const totalNumbers = numbers.length;
    const topics = q.homeworkTopics(assignment);

    return {
      id: assignment.id,
      title: assignment.title?.trim() || null,
      orderInTopic: q.homeworkOrderInTopic(assignment),
      topicId: assignment.topicId,
      mainTopicTitle: topics.mainTopicTitle,
      topicTitle: topics.topicTitle,
      deadlineAt: assignment.deadlineAt,
      createdAt: assignment.createdAt,
      numbers,
      photos,
      photoGallery: photoGalleryOf(
        assignment,
        numbers.map((entry) => entry.homeworkNumberId),
      ),
      // Cancel and AI edit: the issuing teacher (or a homework without a recorded issuer) and any DEVELOPER.
      canCancel: viewer.role === "DEVELOPER" || assignment.issuedById === null || assignment.issuedById === viewer.id,
      issuedByName: assignment.issuedById === null ? null : (q.user(assignment.issuedById)?.name ?? null),
      issuedByViewer: assignment.issuedById !== null && assignment.issuedById === viewer.id,
      aiEdit: aiEditView(assignment),
      checks,
      latestCheck: checks[0] ?? null,
      handedIn: q.isHandedIn(assignment.id),
      ...progress,
      totalNumbers,
      progressPercent: completionPercent(progress.markedCount, totalNumbers),
      solvedPercent: completionPercent(progress.solvedCount, totalNumbers),
    };
  };

  /** Where a history entry came from: the lesson if the viewer may open it, else the homework (TEACHER only), else nothing. */
  const referenceOf = (viewer: MockUser, studentId: string, event: ProgressStatusEvent): ProgressHistoryReference | null => {
    const lesson = q.lesson(event.context.lessonId);
    if (lesson && q.participantOf(lesson.id, studentId) && (viewer.role !== "TEACHER" || q.isLessonLedBy(lesson, viewer.id))) {
      return { kind: "lesson", lessonId: lesson.id };
    }
    const assignment = q.homework(event.context.assignmentId);
    // The site links the homework for a TEACHER only (`lib/progress-history.ts`), also after 94 R4.
    if (assignment && assignment.studentId === studentId && viewer.role === "TEACHER") {
      return { kind: "homework", assignmentId: assignment.id };
    }
    return null;
  };

  // ───────────────────────────── students list, home ─────────────────────────────

  const studentRow = (viewer: MockUser, student: MockUser, now: number): TeacherStudentRow => {
    const facts = q.filterFacts(student.id);
    return {
      id: student.id,
      name: student.name,
      email: student.email,
      favorite: q.isFavorite(viewer.id, student.id),
      lastActiveAt: facts.lastActiveAt,
      // Open homework only (`nearestOpenHomeworkDue`): a completed homework gives no «ДЗ до …».
      homeworkDueAt: facts.openHomeworkDueAt,
      nextLessonAt: q.nextLessonAt(student.id, now),
      redCount: q.redCount(student.id),
      isNamesake: q.namesakeLogin(student.id) !== null,
    };
  };

  /** Red numbers of a student right now. */
  const redCountOf = (studentId: string) => store.statuses.count((row) => row.studentId === studentId && row.status === "RED");

  /** `isAttentionHomeworkCompleted` + the latest check of any stage (a running re-check hides old doubts). */
  const attentionHomeworks = (studentId: string): AttentionHomeworkInput[] =>
    q.homeworksOfStudent(studentId).map((assignment) => {
      const latest = q.latestHomeworkCheck(assignment.id);
      return {
        topicTitle: q.topic(assignment.topicId)?.title ?? "",
        createdAt: assignment.createdAt,
        deadlineAt: assignment.deadlineAt,
        numbers: q.homeworkNumbers(assignment.id).map((number) => {
          const row = q.status(studentId, number.id);
          return { homeworkNumberId: number.id, status: row?.status ?? null, statusChangedAt: row?.statusChangedAt ?? null };
        }),
        // Its deadline is over and he had sent it in time: all its open numbers wait for the teacher, it is not «просрочено».
        handedIn: assignment.deadlineAt !== null && Date.parse(assignment.deadlineAt) < ctx.now() && q.isHandedIn(assignment.id),
        latestCheck: latest
          ? {
              status: latest.status,
              checkedAt: latest.checkedAt,
              results: q.checkResults(latest.id).map((result) => ({ homeworkNumberId: result.homeworkNumberId, verdict: result.verdict })),
            }
          : null,
      };
    });

  /** The site's LESSON_REVIEW_WINDOW_MS: 48 h of lazy finalisation + the longest lesson. */
  const LESSON_REVIEW_WINDOW_MS = (48 * 60 + 240) * 60_000;

  /**
   * Hand-ins of the lessons the viewer leads that wait for his mark (`loadLessonReview`, 95-sync-teacher-students §2.5):
   * the AI was «не уверен», or the solution was accepted without a check. Only the latest hand-in of a number counts. A
   * plain doubt is shown for the focus students for two days; one that nobody but the teacher can settle
   * (`needsTeacherVerdict`) — for two weeks and for every student of his lessons: no one else would learn about it.
   */
  const lessonReviews = (viewer: MockUser, focusIds: ReadonlySet<string>, now: number): Map<string, { count: number; lessonId: string }> => {
    const byStudent = new Map<string, { count: number; lessonId: string; at: number }>();
    for (const lesson of q.lessonsOfTeacher(viewer.id, "LESSON")) {
      const startsAt = lesson.startsAt ? new Date(lesson.startsAt).getTime() : null;
      if (startsAt === null || startsAt < now - UNMARKED_SUBMISSION_MS) continue;
      for (const participant of store.participants.by("lessonId", lesson.id)) {
        for (const item of q.items(participant.id)) {
          if (item.result !== null) continue;
          const latest = q.latestSubmission(item.id);
          if (!latest || latest.status !== "DONE" || latest.verdict !== "UNCERTAIN") continue;
          const needsTeacher = needsTeacherVerdict(latest);
          if (!needsTeacher && (!focusIds.has(participant.studentId) || startsAt < now - LESSON_REVIEW_WINDOW_MS)) continue;
          if (!isLessonDoubtAwaitingTeacher(lesson, now, needsTeacher)) continue;
          const entry = byStudent.get(participant.studentId);
          const at = new Date(latest.submittedAt).getTime();
          // The row leads to the board of the lesson with the freshest doubt.
          byStudent.set(participant.studentId, {
            count: (entry?.count ?? 0) + 1,
            lessonId: entry && entry.at > at ? entry.lessonId : lesson.id,
            at: Math.max(entry?.at ?? 0, at),
          });
        }
      }
    }
    return byStudent;
  };

  // ───────────────────────────── «Об ученике» ─────────────────────────────

  const DAY = 86_400_000;

  /** `getLessonPlanContext` + `getStudentOverviewData` over the store: the facts and the last change. */
  const overviewInputOf = (studentId: string, now: number): { input: OverviewInput; lastChangeAt: Date | null } => {
    const statuses = q.statusMap(studentId);
    const topics = q.topicsOrdered().map((topic) => ({
      id: topic.id,
      title: topic.title,
      numbers: q.numbersOfTopic(topic.id).map((number) => {
        const row = q.status(studentId, number.id);
        // Without `statusChangedAt` (old rows, the seed) a mark counts at `updatedAt`, like the home timeline.
        const markedAt = row
          ? statusMarkedAt({ status: row.status, statusChangedAt: row.statusChangedAt ? new Date(row.statusChangedAt) : null, updatedAt: new Date(row.updatedAt) })
          : null;
        return { number: number.number, status: row?.status ?? null, statusChangedAt: markedAt };
      }),
    }));

    // Diagnostics of DONE checks: the 30-day roll-up and the 12 latest mistakes (the photo group never counts).
    const errorKindCounts = new Map<string, number>();
    const profile = new Map<string, { topic: string; conceptual: number; technical: number; incomplete: number; checks: Set<string>; lastAt: number }>();
    const mistakes: { at: number; topic: string | null; number: string | null; note: string | null }[] = [];
    for (const assignment of store.homeworks.by("studentId", studentId)) {
      for (const check of store.homeworkChecks.by("assignmentId", assignment.id)) {
        if (check.status !== "DONE") continue;
        const checkedAt = check.checkedAt ? new Date(check.checkedAt).getTime() : 0;
        for (const result of q.checkResults(check.id)) {
          if (!result.errorKind) continue;
          const group = ERROR_KIND_GROUP[result.errorKind];
          const number = q.number(result.homeworkNumberId);
          const topic = number ? q.topic(number.topicId) : undefined;
          if (group === "photo" || group === "none") continue;
          mistakes.push({ at: checkedAt, topic: topic?.title ?? null, number: number?.number ?? null, note: result.errorNote });
          if (!topic || now - checkedAt > 30 * DAY) continue;
          errorKindCounts.set(result.errorKind, (errorKindCounts.get(result.errorKind) ?? 0) + 1);
          const entry = profile.get(topic.id) ?? { topic: topic.title, conceptual: 0, technical: 0, incomplete: 0, checks: new Set<string>(), lastAt: 0 };
          entry[group] += 1;
          entry.checks.add(check.id);
          entry.lastAt = Math.max(entry.lastAt, checkedAt);
          profile.set(topic.id, entry);
        }
      }
    }

    // Lessons (kind LESSON) with items of this student, dated by the schedule (`lessonHistoryDate`): a lesson that
    // has not started is left out, a lesson without a time only with activity (a result or a submission), dated
    // by `createdAt`. Newest first, ≤ 8. The title is rendered for the viewer (94 R1), so no `titleSource`.
    const lessonHistory = q
      .lessonsOfStudent(studentId, "LESSON")
      .flatMap((lesson) => {
        const participant = q.participantOf(lesson.id, studentId);
        const items = participant ? q.items(participant.id) : [];
        if (items.length === 0) return [];
        const hasActivity = items.some((item) => item.result !== null || q.submissions(item.id).length > 0);
        const date = lessonHistoryDate(
          { startsAt: lesson.startsAt ? new Date(lesson.startsAt) : null, createdAt: new Date(lesson.createdAt) },
          now,
          hasActivity,
        );
        if (!date) return [];
        const count = (result: string | null) => items.filter((item) => item.result === result).length;
        const topicTitles = new Set<string>();
        for (const item of items) {
          const number = q.number(item.homeworkNumberId);
          const topic = number ? q.topic(number.topicId) : undefined;
          if (topic) topicTitles.add(topic.title);
        }
        return [
          {
            title: ctx.titles.lesson(lesson) || null,
            nameNearTime: ctx.titles.lessonNearTime(lesson) || null,
            date,
            topics: [...topicTitles],
            total: items.length,
            solved: count("SOLVED"),
            partial: count("PARTIAL"),
            notSolved: count("NOT_SOLVED"),
            skipped: count("SKIPPED"),
            unmarked: count(null),
          },
        ];
      })
      .sort((left, right) => right.date.getTime() - left.date.getTime())
      .slice(0, 8);

    // Every homework, newest first: «ДЗ за 2 месяца» counts them all, «Решает сейчас» takes the last three.
    const homeworkHistory = [...q.homeworksOfStudent(studentId)]
      .reverse()
      .map((assignment) => {
        const counts = { green: 0, yellow: 0, red: 0, untouched: 0 };
        const numbers = q.homeworkNumbers(assignment.id);
        for (const number of numbers) {
          const status = statuses.get(number.id) ?? null;
          if (status === "GREEN") counts.green += 1;
          else if (status === "YELLOW") counts.yellow += 1;
          else if (status === "RED") counts.red += 1;
          else counts.untouched += 1;
        }
        return {
          topic: q.topic(assignment.topicId)?.title ?? null,
          issuedAt: new Date(assignment.createdAt),
          deadlineAt: assignment.deadlineAt ? new Date(assignment.deadlineAt) : null,
          total: numbers.length,
          ...counts,
          handedIn: q.isHandedIn(assignment.id),
        };
      });

    // Attendance of LESSON lessons in the last 70 days that have started. A lesson the student was at without getting a number
    // (it was all solved on the board) is a lesson of «Последние занятия» too, or «присутствие 16» stood beside «Занятий пока не было».
    const attendance: OverviewInput["attendance"][number][] = [];
    const lessonsWithoutNumbers: NonNullable<OverviewInput["lessonsWithoutNumbers"]>[number][] = [];
    for (const participant of store.participants.by("studentId", studentId)) {
      const lesson = q.lesson(participant.lessonId);
      if (!lesson || lesson.kind !== "LESSON" || !lesson.startsAt) continue;
      const startsAt = new Date(lesson.startsAt);
      if (startsAt.getTime() < now - 70 * DAY || startsAt.getTime() > now) continue;
      attendance.push({ startsAt, attendance: participant.attendance });
      if ((participant.attendance === "PRESENT" || participant.attendance === "LATE") && q.items(participant.id).length === 0) {
        lessonsWithoutNumbers.push({ title: ctx.titles.lesson(lesson) || null, nameNearTime: ctx.titles.lessonNearTime(lesson) || null, date: startsAt });
      }
    }

    const lastActive = q.lastActivityAt(studentId);
    const lastActivityAt = lastActive ? new Date(lastActive) : null;
    const input: OverviewInput = {
      now: new Date(now),
      zone: SCHOOL_ZONE,
      speed: q.profile(studentId)?.speed ?? null,
      topics,
      errorProfile: [...profile.values()]
        .filter((entry) => entry.conceptual + entry.technical + entry.incomplete > 0)
        .sort((left, right) => right.lastAt - left.lastAt)
        .slice(0, 8)
        .map((entry) => ({ topic: entry.topic, conceptual: entry.conceptual, technical: entry.technical, incomplete: entry.incomplete, checks: entry.checks.size })),
      errorKinds: [...errorKindCounts].map(([kind, count]) => ({ kind, count })),
      recentMistakes: mistakes.sort((left, right) => right.at - left.at).slice(0, 12).map(({ topic, number, note }) => ({ topic, number, note })),
      lessonHistory,
      lessonsWithoutNumbers,
      homeworkHistory,
      attendance,
      activityTimes: activityTimesOf(store, studentId, now - ACTIVITY_WINDOW_DAYS * DAY, now + 1).map((at) => new Date(at)),
      lastActivityAt,
    };

    // The portrait is stale after any work of the student, a lesson without numbers included.
    const changeTimes = [
      ...(lastActivityAt ? [lastActivityAt.getTime()] : []),
      ...topics.flatMap((topic) => topic.numbers.flatMap((number) => (number.statusChangedAt ? [number.statusChangedAt.getTime()] : []))),
      ...lessonHistory.map((lesson) => lesson.date.getTime()),
      ...homeworkHistory.map((homework) => homework.issuedAt.getTime()),
    ];
    return { input, lastChangeAt: changeTimes.length > 0 ? new Date(Math.max(...changeTimes)) : null };
  };

  const iso = (date: Date | null): IsoDateTime | null => (date ? date.toISOString() : null);

  /** The wire shape of `buildStudentOverview` (instants instead of "N days ago"; `weak.notes` is never sent). */
  const overviewDto = (overview: StudentOverview): StudentOverviewDto => ({
    isEmpty: overview.isEmpty,
    hasWorkFacts: overview.hasWorkFacts,
    current: {
      topics: overview.current.topics.map((topic) => ({
        id: topic.id,
        title: topic.title,
        total: topic.total,
        green: topic.green,
        yellow: topic.yellow,
        red: topic.red,
        solvedPercent: topic.solvedPercent,
        lastActivityAt: iso(topic.lastActivityAt),
        workingLevel: topic.workingLevel,
        maxSolvedLevel: topic.maxSolvedLevel,
      })),
      lessons: overview.current.lessons.map((lesson) => ({
        ...lesson,
        nameNearTime: lesson.nameNearTime ?? null,
        date: lesson.date.toISOString(),
        topics: [...lesson.topics],
      })),
      homeworks: overview.current.homeworks.map((homework) => ({
        topic: homework.topic,
        issuedAt: homework.issuedAt.toISOString(),
        deadlineAt: iso(homework.deadlineAt),
        total: homework.total,
        green: homework.green,
        yellow: homework.yellow,
        red: homework.red,
        untouched: homework.untouched,
        state: homework.state,
        overdue: homework.overdue,
        handedIn: homework.handedIn ?? false,
      })),
    },
    level: { ...overview.level, solvedByWeek: [...overview.level.solvedByWeek], weekStarts: overview.level.weekStarts.map((date) => date.toISOString()) },
    weak: {
      mistakes: overview.weak.mistakes.map((entry) => ({ kind: entry.kind as ErrorKind, count: entry.count })),
      errorTopics: overview.weak.errorTopics.map((entry) => ({ ...entry })),
      redTopics: overview.weak.redTopics.map((entry) => ({ ...entry })),
      lessonNotSolved: overview.weak.lessonNotSolved,
    },
    discipline: {
      attendance: { ...overview.discipline.attendance },
      homework: { ...overview.discipline.homework },
      activeDays30: overview.discipline.activeDays30,
      lastActivityAt: iso(overview.discipline.lastActivityAt),
    },
  });

  /**
   * The «pending / failed» state of portraits lives in the process memory, as on the site: a pending
   * portrait is a queued job, a failure is remembered here until the next request.
   */
  const portraitFailedAt = new Map<string, number>();
  const PORTRAIT_JOB = "studentPortrait";
  const portraitPending = (studentId: string) => ctx.jobs.pending(studentId, PORTRAIT_JOB).length > 0;

  /**
   * `PORTRAIT_RULES_SINCE` hides summaries written under older prompt rules. The mock clock may run before
   * that date (the test dataset starts on 16.11.2026): a summary the mock writes itself is never "older than
   * the rules" then, so the rule applies only once the clock has passed the date.
   */
  const rulesApply = () => ctx.now() >= PORTRAIT_RULES_SINCE.getTime();
  const portraitOutdated = (updatedAt: Date | null) => rulesApply() && isPortraitOutdated(updatedAt);
  const needsPortraitRefresh = (input: Parameters<typeof portraitNeedsRefresh>[0]): boolean => {
    if (rulesApply()) return portraitNeedsRefresh(input);
    if (!input.hasWorkFacts) return false;
    if (!input.portrait || !input.portraitUpdatedAt) return true;
    const updatedAt = input.portraitUpdatedAt.getTime();
    return input.lastChangeAt !== null && input.lastChangeAt.getTime() > updatedAt && input.now - updatedAt >= PORTRAIT_REFRESH_INTERVAL_MS;
  };

  const portraitStatus = (studentId: string): StudentPortraitStatus => {
    const profile = q.profile(studentId);
    const updatedAt = profile?.portraitUpdatedAt ? new Date(profile.portraitUpdatedAt) : null;
    const outdated = portraitOutdated(updatedAt);
    const text = profile?.aiPortrait?.trim() || null;
    return {
      portrait: outdated ? null : text,
      updatedAt: outdated || !text ? null : (profile?.portraitUpdatedAt ?? null),
      pending: portraitPending(studentId),
      failed: !portraitPending(studentId) && portraitFailedAt.has(studentId),
    };
  };

  /** A photo of a homework came in the last 30 days: attached now, or sent with a check. */
  const handedInLately = (studentId: string): boolean => {
    const since = ctx.now() - 30 * DAY;
    return store.homeworks
      .by("studentId", studentId)
      .some((homework) => [...q.homeworkPhotos(homework.id), ...store.homeworkChecks.by("assignmentId", homework.id)].some((sent) => Date.parse(sent.createdAt) >= since));
  };

  /** Topics older than this are not «сейчас». */
  const WORKING_NOW_DAYS = 14;

  /**
   * A short scripted summary in three paragraphs (the mocked model): no number codes, no advice on what to solve next. No figure that
   * stands on the page beside it either: the summary is rewritten once a day, and its 75 % stood over 89 % (Анна, Игорь).
   */
  const scriptPortrait = (studentId: string, locale: "ru" | "en"): string => {
    const student = q.student(studentId);
    const t = getMobileDictionary(locale).teacher.portraitScript;
    const kinds = getDictionary(locale).students.about.weak.kinds;
    const overview = buildStudentOverview(overviewInputOf(studentId, ctx.now()).input);
    const name = student?.name.split(" ")[0] ?? "";
    // [MOBILE] The scripted model writes in the student's grammatical gender (the site's `studentGender`).
    const gender = guessNameGender(student?.name ?? "") ?? "unknown";
    const { topics } = overview.current;
    const now = topics.filter((topic) => topic.daysSinceActivity <= WORKING_NOW_DAYS).map((topic) => topic.title);
    const [last] = topics;
    const first = now.length > 0 ? format(t.topics, { name, topics: now.join(", ") }) : last ? format(t.topicsLast, { name, topic: last.title }) : format(t.topicsNone[gender], { name });
    const named = (entries: typeof overview.weak.mistakes) =>
      entries
        .slice(0, 2)
        .map((entry) => kinds[entry.kind as keyof typeof kinds] ?? null)
        .filter(Boolean)
        .join(locale === "ru" ? " и " : " and ");
    // Met twice or more it is a habit; once it is a mistake.
    const often = named(overview.weak.mistakes.filter((entry) => entry.count > 1));
    const once = named(overview.weak.mistakes);
    // Here for less than a month: nothing is said of a month. Stored text, so the days are the school's.
    const createdAt = student?.createdAt ?? null;
    const isNew = createdAt !== null && calendarDaysBetweenZoned(createdAt, ctx.now(), SCHOOL_ZONE) + 1 < ACTIVITY_WINDOW_DAYS;
    const none = isNew ? { sent: t.noMistakesYet, nothing: t.nothingSentYet } : { sent: t.noMistakes, nothing: t.nothingSent };
    const second = often ? format(t.mistakes, { kinds: often }) : once ? format(t.mistakesOnce, { kinds: once }) : handedInLately(studentId) ? none.sent : none.nothing;
    const third = [
      isNew
        ? format(t.since, { date: formatInZone(createdAt, "dayMonth", locale, SCHOOL_ZONE) ?? "", n: overview.discipline.activeDays30 })
        : format(t.activeDays[gender], { n: overview.discipline.activeDays30 }),
      overview.discipline.homework.overdue > 0 ? plural(locale, overview.discipline.homework.overdue, t.overdueForms) : null,
    ];
    return [first, second, third.filter(Boolean).join(" ")].join("\n");
  };

  ctx.jobs.handle(PORTRAIT_JOB, (job) => {
    const studentId = job.refId;
    if (!q.student(studentId)) return;
    // The consent has gone since it was asked for: nothing is written and nothing has failed.
    if (!ctx.ai.hasConsent(studentId)) return;
    const locale = job.payload.locale === "en" ? "en" : "ru";
    if (job.payload.fail === true) {
      portraitFailedAt.set(studentId, ctx.now());
      return;
    }
    portraitFailedAt.delete(studentId);
    const text = scriptPortrait(studentId, locale);
    const now = ctx.nowIso();
    const existing = q.profile(studentId);
    if (existing) {
      store.profiles.update(existing.id, { aiPortrait: text, portraitUpdatedAt: now, updatedAt: now });
    } else {
      store.profiles.insert({
        id: store.nextId("prf"),
        userId: studentId,
        subject: null,
        grade: null,
        levelScore: null,
        placedAt: null,
        speed: null,
        aiNote: null,
        aiPortrait: text,
        portraitUpdatedAt: now,
        createdAt: now,
        updatedAt: now,
      });
    }
  });

  // ───────────────────────────── AI edit of an issued homework ─────────────────────────────

  const EDIT_JOB = "homeworkEdit";
  const PLAN_BUDGET = "api:ai-plans:global";

  const writeEditState = (assignmentId: string, state: HomeworkAiEditState) => {
    store.homeworks.update(assignmentId, { aiEdit: state, updatedAt: ctx.nowIso() });
  };

  ctx.jobs.handle(EDIT_JOB, (job) => {
    const assignment = store.homeworks.get(job.refId);
    const state = assignment?.aiEdit;
    // A newer request replaced this one, or the homework was cancelled.
    if (!assignment || !state || state.status !== "pending" || state.requestedAt !== job.payload.requestedAt) return;
    const locale = job.payload.locale === "en" ? "en" : "ru";
    const finishedAt = ctx.nowIso();
    // The result is a row of its own, by the one who has asked: of the request alone nobody could tell which number had gone.
    const actor = typeof job.payload.actorId === "string" ? (q.user(job.payload.actorId) ?? null) : null;
    const studentName = q.user(assignment.studentId)?.name ?? "";
    const record = (outcome: "success" | "failed", text: AuditText, meta: Record<string, string>) =>
      ctx.audit.write({
        category: "DATA",
        action: "homework.ai_edit",
        ...(outcome === "failed" ? { outcome } : null),
        actor,
        targetType: "HomeworkAssignment",
        targetId: assignment.id,
        targetLabel: studentName,
        text,
        meta: { studentId: assignment.studentId, ...meta },
      });
    const fail = (error: PlanErrorCode) => {
      writeEditState(assignment.id, { ...state, status: "failed", finishedAt, error });
      record("failed", { key: "homework.ai_edit_failed", params: { name: studentName, reason: error } }, { reason: error });
    };

    if (job.payload.fail === true) return fail("failed");
    // A check started meanwhile: the set must not change under it.
    if (q.activeHomeworkCheck(assignment.id)) return fail("editWhileChecking");

    const current = q.homeworkNumbers(assignment.id);
    const statuses = q.statusMap(assignment.studentId);
    const verdictIds = new Set(q.homeworkChecks(assignment.id).flatMap((check) => q.checkResults(check.id).map((result) => result.homeworkNumberId)));
    const locked = new Set(current.map((number) => number.id).filter((id) => (statuses.get(id) ?? null) !== null || verdictIds.has(id)));
    const wish = interpretSetEdit(q, {
      instruction: state.instruction,
      current: current.map((number) => number.id),
      studentId: assignment.studentId,
      mainTopicId: assignment.topicId,
      locked,
    });
    const plan = planHomeworkEdit({
      current: current.map((number) => ({ homeworkNumberId: number.id, locked: locked.has(number.id) })),
      removeNumberIds: wish.remove,
      addNumberIds: wish.add,
      solvedNumberIds: new Set([...statuses].filter(([, status]) => status === "GREEN" || status === "YELLOW").map(([id]) => id)),
      maxItems: ctx.settings().homeworkPlanMaxItems,
    });
    if (!plan) return fail("editNoChanges");

    const now = finishedAt;
    for (const link of store.homeworkNumbers.by("assignmentId", assignment.id)) {
      if (plan.remove.includes(link.homeworkNumberId)) store.homeworkNumbers.delete(link.id);
    }
    for (const homeworkNumberId of plan.add) {
      store.homeworkNumbers.insert({ id: store.nextId("hwn"), assignmentId: assignment.id, homeworkNumberId });
      if (!q.status(assignment.studentId, homeworkNumberId)) {
        store.statuses.insert({
          id: store.nextId("st"),
          studentId: assignment.studentId,
          homeworkNumberId,
          status: null,
          note: null,
          deadlineAt: assignment.deadlineAt,
          statusChangedAt: null,
          createdAt: now,
          updatedAt: now,
        });
      }
    }
    const touched = [...plan.remove, ...plan.add];
    ctx.homework.recomputeDeadlines(assignment.studentId, touched);
    ctx.progress.cleanupEmptyRows(assignment.studentId, plan.remove);

    const numbers = q.homeworkNumbers(assignment.id);
    const topicId = pickMainTopicId(numbers.map((number) => number.topicId), assignment.topicId) ?? assignment.topicId;

    const topicRow = (id: string) => {
      const topic = q.topic(id);
      return topic ? { id: topic.id, title: topic.title } : null;
    };
    const topics = assignmentTopics(topicRow(topicId), numbers.map((number) => topicRow(number.topicId)).filter((topic) => topic !== null));
    const labelsOf = (ids: readonly string[]) => ids.flatMap((id) => {
      const number = q.number(id);
      return number ? [{ id: number.id, number: number.number }] : [];
    });
    // The codes, for the student's row of the bell («Добавлен № 204») and for the teacher's notice alike.
    const addedNumbers = homeworkNumbersLabel(plan.add, labelsOf(plan.add));
    const removedNumbers = homeworkNumbersLabel(plan.remove, labelsOf(plan.remove));
    const script = getMobileDictionary(locale).teacher.aiEditScript;
    const counted = [
      removedNumbers && format(plan.remove.length > 1 ? script.removedMany : script.removedOne, { numbers: removedNumbers }),
      addedNumbers && format(plan.add.length > 1 ? script.addedMany : script.addedOne, { numbers: addedNumbers }),
    ]
      .filter(Boolean)
      .join(", ");
    // Without a consent the model does not know what he has worked on; the site keeps those numbers and says so itself.
    const dict = getDictionary(locale);
    const kept = labelsOf([...new Set(wish.remove)].filter((id) => locked.has(id))).map((number) => number.number);
    const summary = editSummary(
      counted.charAt(0).toUpperCase() + counted.slice(1),
      { consented: ctx.ai.hasConsent(assignment.studentId), kept },
      { keptWorked: dict.planner.common.keptWorked, numberSign: dict.common.numberSign },
    );
    store.homeworks.update(assignment.id, {
      topicId,
      aiEdit: { ...state, status: "done", finishedAt, summary, removed: plan.remove.length, added: plan.add.length },
      updatedAt: now,
    });
    ctx.notify.create({
      userId: assignment.studentId,
      type: "homework-assigned",
      params: {
        variant: "edited",
        topic: topics.map((topic) => topic.title).join(", ") || null,
        topicCount: topics.length,
        added: plan.add.length,
        removed: plan.remove.length,
        addedNumbers,
        removedNumbers,
        deadlineAt: assignment.deadlineAt,
      },
      href: homeworkHref(assignment.id),
    });
    ctx.emit({ kind: "student-deadlines-changed", studentId: assignment.studentId, topicId });
    record(
      "success",
      { key: "homework.ai_edit_applied", params: { name: studentName, added: plan.add.length, removed: plan.remove.length } },
      { addedNumbers: addedNumbers ?? "", removedNumbers: removedNumbers ?? "" },
    );
  });

  const AI_JOB_KINDS = ["planGeneration", EDIT_JOB, PORTRAIT_JOB] as const;

  /**
   * One school-wide AI slot; the queue is shared with plan generations. `null` = reserved. `teacher` — whose personal
   * share the call draws on (the AI edit of a homework, 96 R14; portraits have no share): at most 90 of the 150 places
   * of the queue and half of the school's daily limit, so one account cannot leave the others without a pick. A
   * DEVELOPER has no share.
   */
  const reserveAiSlot = (scope: typeof PLAN_BUDGET | "api:ai-portraits:global", teacher: MockUser | null = null): "queueFull" | { resetAt: number } | null => {
    const kind = scope === PLAN_BUDGET ? "plans" : "portraits";
    const owner = teacher?.role === "TEACHER" ? teacher : null;
    const waiting = store.jobs.filter((job) => (AI_JOB_KINDS as readonly string[]).includes(job.kind));
    const waitingOfOwner = owner ? waiting.filter((job) => job.payload.actorId === owner.id).length : 0;
    if (ctx.switches.current().planQueueFull || waiting.length + 1 > AI_QUEUES.planQueueMax || waitingOfOwner + 1 > AI_QUEUES.planQueueMaxPerTeacher) {
      ctx.audit.aiRefused(kind, "queueFull", auth.currentUser(), { count: 1 });
      return "queueFull";
    }
    // The personal share first, the school's budget after it; what was taken is given back when the budget refuses.
    if (owner && limits.takeTeacherPlanSlots(owner.id, 1) === "limit") {
      const limit = teacherPlanDailyLimit(ctx.settings().aiPlanDailyLimit);
      ctx.audit.aiRefused(kind, "budgetExhausted", auth.currentUser(), { count: 1, limit, personal: true });
      // The share and the school's budget are counted in the same fixed windows.
      return { resetAt: (Math.floor(ctx.now() / AI_BUDGET_WINDOW_MS) + 1) * AI_BUDGET_WINDOW_MS };
    }
    const result = limits.consumeBudget(scope, 1);
    if (result.allowed) return null;
    limits.releaseBudget(scope, 1);
    if (owner) limits.releaseTeacherPlanSlots(owner.id, 1);
    ctx.audit.aiRefused(kind, "budgetExhausted", auth.currentUser(), { count: 1, limit: aiBudgetLimit(scope, ctx.settings()) });
    return { resetAt: result.resetAt };
  };

  const failReservation = (refused: "queueFull" | { resetAt: number }): never => {
    if (refused === "queueFull") return errors.fail({ status: 503, code: "queueFull", message: (dict) => dict.planner.planErrors.queueFull });
    return errors.fail({
      status: 429,
      code: "budgetExhausted",
      message: (dict) => dict.planner.planErrors.budgetExhausted,
      details: { resetAt: new Date(refused.resetAt).toISOString() },
    });
  };

  /**
   * Creating a student, once per answer: when only the answer was lost, the same press again within two minutes gets the
   * student that was already created, not «логин занят» or a second one (the site's `createRepeatGuard`).
   */
  const CREATE_REPEAT_WINDOW_MS = 2 * 60_000;
  const createOnce = createRepeatGuard<{ student: CreatedStudent }>(CREATE_REPEAT_WINDOW_MS, () => true, () => ctx.now());

  return {
    async getTeacherHome(query) {
      const user = auth.requireTeacher();
      const now = ctx.now();
      const nowDate = new Date(now);
      // Both blocks read the focus set: favorites ∪ students of his lessons now … +7 days (`defaultStudentsWhere`).
      const focus = q.focusStudentIds(user);
      const students = q.allStudents().filter((student) => focus.has(student.id));

      // «Требует внимания»: days of an overdue homework are Moscow calendar days (the ordering rule).
      const calls = students.map((student) => {
        const reached = q.callsOfStudent(student.id).find((call) => call.outcome === "REACHED");
        const reminder = resolveParentCallReminder({
          lastReachedAt: reached ? new Date(reached.calledAt) : null,
          studentCreatedAt: new Date(student.createdAt),
          now: nowDate,
        });
        return { studentName: student.name, state: reminder.state, daysSinceAnchor: reminder.daysSinceAnchor };
      });
      const homeworksById = new Map(students.map((student) => [student.id, attentionHomeworks(student.id)] as const));
      const reviews = lessonReviews(user, focus, now);
      // Students outside the focus stand in the queue for one reason only: a solution without a mark, handed in at a
      // lesson of this teacher. So a teacher without favorites and without a lesson this week still sees it.
      const others = q.allStudents().filter((student) => !focus.has(student.id) && reviews.has(student.id));
      const queue = buildAttentionQueue(
        [...students, ...others].map((student) => ({
          id: student.id,
          name: student.name,
          homeworks: homeworksById.get(student.id) ?? [],
          redCount: focus.has(student.id) ? redCountOf(student.id) : 0,
          lessonReview: reviews.get(student.id) ?? null,
        })),
        calls,
        now,
        SCHOOL_ZONE,
      );
      const attention: TeacherHomeSummary["attention"] = queue.map((item) => {
        if (item.kind === "calls") return { ...item, level: item.level === "danger" ? "danger" : "warn" };
        // The client counts device-zone days from the deadline of the top overdue homework.
        const top = sortHomeworksByAttention(homeworksById.get(item.id) ?? [], now).find((homework) => homeworkAttentionRank(homework, now) === 0);
        return {
          ...item,
          namesakeLogin: q.namesakeLogin(item.id),
          overdue: item.overdue && top?.deadlineAt ? { ...item.overdue, deadlineAt: new Date(top.deadlineAt).toISOString() } : null,
        };
      });

      // «Ученики» pulse: red desc → longest idle → name; the first 8 (unfolded — 40) with the timeline facts.
      const lessonsToday = pickLessonsToday(
        q.lessonsOfTeacher(user.id, "LESSON").map((lesson) => ({
          startsAt: lesson.startsAt ? new Date(lesson.startsAt) : null,
          durationMinutes: lesson.durationMinutes,
          status: lesson.status,
          finishedAt: lesson.finishedAt ? new Date(lesson.finishedAt) : null,
          participants: store.participants.by("lessonId", lesson.id).map((participant) => ({ studentId: participant.studentId })),
        })),
        nowDate,
        SCHOOL_ZONE,
      );
      const ranked = sortStudentsPulse(
        students.map((student) => {
          const lastActiveAt = q.lastActivityAt(student.id);
          return { id: student.id, name: student.name, redCount: redCountOf(student.id), lastActiveAt, daysAgo: calendarDaysAgo(lastActiveAt ? new Date(lastActiveAt) : null, nowDate, SCHOOL_ZONE) };
        }),
      ).slice(0, query?.students === "all" ? PULSE_EXPANDED_LIMIT : PULSE_LIMIT);
      const rows: StudentPulseRow[] = ranked.map((student) => {
        const streak = computeStudentStreak(q.timelineRows(student.id), now, ctx.locale());
        const lessonAt = lessonsToday.get(student.id);
        return {
          id: student.id,
          name: student.name,
          redCount: student.redCount,
          lastActiveAt: student.lastActiveAt,
          solved7: streak.solvedThisWeek,
          streak: streak.currentStreak,
          lessonAt: lessonAt ? lessonAt.toISOString() : null,
          // The timeline facts of an idle student only: the nearest lesson of THIS teacher — [MOBILE] also of one who has not been active for more
          // than a week —, and the open homework of one who never was.
          nextLessonAt: student.daysAgo === null || student.daysAgo > PULSE_IDLE_DAYS ? q.nextLessonAt(student.id, now, user.id) : null,
          homeworkDueAt: student.lastActiveAt === null ? q.filterFacts(student.id).openHomeworkDueAt : null,
          namesakeLogin: q.namesakeLogin(student.id),
        };
      });

      return {
        pulse: { total: students.length, rows },
        attention,
      };
    },

    async listStudents(query) {
      const user = auth.requireTeacher();
      const now = ctx.now();
      const params = parseStudentListParams({
        scope: typeof query?.scope === "string" ? query.scope : undefined,
        q: typeof query?.q === "string" ? query.q : undefined,
        show: query?.show === undefined ? undefined : String(query.show),
      });
      const filters = {
        activity: query?.activity === "active" || query?.activity === "inactive" ? query.activity : null,
        homework: query?.hw === "has" || query?.hw === "none" ? query.hw : null,
      };
      const sort = query?.sort === "new" ? "new" : "name";

      const all = q.allStudents();
      const favorites = q.favoriteIds(user.id);
      const favoritesCount = all.filter((student) => favorites.has(student.id)).length;
      // A search always covers the whole platform; no explicit scope → favorites while there are any.
      const scope = resolveStudentListScope(params, favoritesCount);
      const matching = (scope === "favorites" ? all.filter((student) => favorites.has(student.id)) : all)
        .filter((student) => matchesUserSearch(student, params.query))
        .filter((student) => matchesStudentListFilters(q.filterFacts(student.id), filters, now))
        .sort((left, right) => compareStudentListRows(sort, left, right));

      return {
        scope,
        counts: { favorites: favoritesCount, all: all.length },
        query: params.query,
        total: matching.length,
        students: matching.slice(0, params.show).map((student) => studentRow(user, student, now)),
        nextShow: nextStudentListShow(params.show, matching.length),
        consents: ctx.consent.countsFor(user),
      };
    },

    async setStudentFavorite(studentId, favorite) {
      // The star is the viewer's own list: a TEACHER's and, since 09.12.2026, a DEVELOPER's (`viewerHasFavorites`);
      // the `teacherId` column holds any staff id.
      const user = auth.requireStaff();
      limits.enforce("api:favorite-students");
      const student = guard.student(user, ctx.validate.id(studentId) ?? "");
      const id = `${user.id}|${student.id}`;
      store.transaction(() => {
        if (favorite && !store.favorites.has(id)) {
          store.favorites.insert({ id, teacherId: user.id, studentId: student.id, createdAt: ctx.nowIso() });
        } else if (!favorite && store.favorites.has(id)) {
          store.favorites.delete(id);
        }
      });
      return { favorite: Boolean(favorite) };
    },

    async createStudent(input) {
      const user = auth.requireTeacher();
      const typed = { name: String(input?.name ?? ""), login: String(input?.login ?? ""), password: String(input?.password ?? "") };

      // The key is what was typed (whether the login was suggested is not in it) — and the dataset: a memory of another
      // one means nothing. A repeat takes no slot of the limiter, writes no journal row and emits nothing: it only gets
      // the answer of the first press.
      return createOnce(JSON.stringify([store.meta.t0, user.id, typed.name, typed.login, typed.password]), async () => {
        const parsed = validateNewAccountInput(typed);
        if (!parsed.ok) throw errors.invalidData((dict) => dict.students.actions.createStudent.invalid);

        limits.enforce("create-student", { message: (dict) => dict.students.actions.createStudent.rateLimited });

        // The login is unique across every role. A suggested (`loginAuto`) login that is taken becomes the first
        // free numbered one — «smirnova.mariya2» (`nextFreeLogin`); a typed one is refused.
        let login = parsed.login;
        if (store.users.findUnique("email", login)) {
          const taken = new Set(store.users.all().map((row) => row.email.toLowerCase()));
          const free = input?.loginAuto === true ? nextFreeLogin(login, taken) : null;
          if (free === null || free.length > LIMITS.loginMaxLength) {
            return errors.fail({ status: 409, code: "exists", message: (dict) => dict.students.actions.createStudent.exists });
          }
          login = free;
        }

        const now = ctx.nowIso();
        // No `StudentProfile` row: the site creates it lazily (speed / note are set later). The student created by a
        // teacher lands in his «★ Избранные».
        const student = store.transaction(() => {
          const row = store.users.insert({
            id: store.nextId("usr"),
            name: parsed.name,
            email: login,
            role: "STUDENT",
            createdAt: now,
            updatedAt: now,
            password: parsed.password,
          });
          store.favorites.insert({ id: `${user.id}|${row.id}`, teacherId: user.id, studentId: row.id, createdAt: now });
          ctx.consent.newLink(row.id);
          return row;
        });

        ctx.audit.write({
          category: "DATA",
          action: "student.create",
          actor: user,
          targetType: "User",
          targetLabel: student.name,
          text: { key: "student.created", params: { name: student.name } },
          meta: { studentLogin: student.email },
        });
        ctx.emit({ kind: "students-changed" });

        return { student: { id: student.id, name: student.name, email: student.email, parentLink: ctx.consent.parentLink(student.id) } };
      });
    },

    async deleteStudent(studentId) {
      // DEVELOPER only since students are shared (a TEACHER → `403 developerRightsRequired`).
      const user = auth.requireDeveloper();
      const student = guard.student(user, ctx.validate.id(studentId) ?? "", "studentNotFound", (dict) => dict.students.accounts.notices.studentDeleteMissing);

      const lessons = store.transaction(() =>
        deleteStudentAccount(
          store,
          {
            leaderIds: (lesson) => q.leaderIds(lesson),
            deleteStudent: (id) => ctx.cascade.deleteStudent(id),
            // The whiteboard and the call open half an hour before the start: the cascade closes them for whoever is there.
            deleteLesson: (id) => ctx.cascade.deleteLesson(id),
            removeFileIfUnreferenced: (fileId) => ctx.files.removeIfUnreferenced(fileId),
            endConsent: (id) => ctx.consent.endOfDeleted(id),
          },
          student.id,
          ctx.now(),
        ),
      );
      ctx.lessonCalls.removeUser(student.id);
      ctx.notify.pruneHomeworkSubmitted();

      ctx.audit.write({
        category: "DATA",
        action: "student.delete",
        actor: user,
        targetType: "User",
        targetId: student.id,
        targetLabel: student.name,
        text:
          lessons.length > 0
            ? { key: "student.deleted_with_lessons", params: { name: student.name, count: lessons.length } }
            : { key: "student.deleted", params: { name: student.name } },
        // The login tells namesakes apart: after the delete nothing can be found by the id any more.
        meta: { studentLogin: student.email, lessonsDeleted: lessons.length },
      });
      // The schedule has changed: one event per leader, not per lesson — there may be dozens of them.
      const lessonByLeader = new Map(lessons.flatMap((lesson) => lesson.leaderIds.map((leaderId) => [leaderId, lesson.id] as const)));
      for (const [teacherId, lessonId] of lessonByLeader) ctx.emit({ kind: "lesson-activity", lessonId, teacherId });
      if (lessons.length > 0) ctx.announceScheduleChange();
      ctx.emit({ kind: "students-changed" });
    },

    async resetStudentPassword(studentId, password) {
      const user = auth.requireStaff();
      const notices = noticesFor(user);

      const id = ctx.validate.id(studentId);
      if (id === null) throw errors.notFound("studentNotFound", (dict) => notices(dict).passwordMissing);

      const next = typeof password === "string" ? password : "";
      if (next.length > MAX_PASSWORD_LENGTH || validatePasswordStrength(next) !== null) {
        throw errors.invalidData((dict) => notices(dict).passwordInvalid);
      }

      // Consumed by every valid request, before the student is looked up.
      limits.enforce("reset-student-password", { message: (dict) => notices(dict).passwordRateLimited });

      const student = guard.student(user, id, "studentNotFound", (dict) => notices(dict).passwordMissing);
      // Only now is it known whose password it is: one made from the student's name or login is picked in hours.
      if (validatePasswordStrength(next, { name: student.name, login: student.email }) !== null) {
        throw errors.invalidData((dict) => notices(dict).passwordInvalid);
      }

      store.transaction(() => {
        store.users.update(student.id, { password: next, updatedAt: ctx.nowIso() });
        // Every session of the STUDENT ends; the caller's own session is untouched.
        ctx.cascade.deleteUserSessions(student.id);
      });
      // Signed out everywhere — and out of a running call.
      ctx.lessonCalls.removeUser(student.id);
      forgetLoginAttempts(limits, student.email);

      ctx.audit.write({
        category: "DATA",
        action: "student.password_reset",
        actor: user,
        targetType: "User",
        targetId: student.id,
        text: { key: "student.password_reset" },
      });
    },

    async getStudentCard(studentId) {
      const user = auth.requireStaff();
      const student = guard.student(user, studentId);
      // The tab counter: assignments that are not completed.
      const activeHomeworksCount = q.homeworksOfStudent(student.id).filter((assignment) => !q.isHomeworkCompleted(assignment.id)).length;
      return {
        student: { id: student.id, name: student.name, email: student.email, createdAt: student.createdAt, namesakeLogin: q.namesakeLogin(student.id) },
        activeHomeworksCount,
        // For the confirmation of a deletion; only a DEVELOPER deletes (96 R30).
        deletion: user.role === "DEVELOPER" ? studentDeletionFacts(store, student.id, ctx.now()) : null,
      };
    },

    async getStudentOverview(studentId) {
      const user = auth.requireStaff();
      const student = guard.student(user, studentId);
      const now = ctx.now();
      const { input, lastChangeAt } = overviewInputOf(student.id, now);
      const overview = buildStudentOverview(input);
      const profile = q.profile(student.id);
      const portrait = portraitStatus(student.id);
      // «Обновить» needs both: the AI is on, and it may read about him (100 R38).
      const aiConsent = ctx.ai.hasConsent(student.id);
      const aiAvailable = ctx.settings().aiEnabled && aiConsent;
      const updatedAt = profile?.portraitUpdatedAt ? new Date(profile.portraitUpdatedAt) : null;
      return {
        student: { id: student.id, name: student.name },
        overview: overviewDto(overview),
        speed: profile?.speed ?? null,
        aiNote: profile?.aiNote ?? null,
        portrait,
        portraitNeedsRefresh:
          aiAvailable &&
          !portrait.pending &&
          needsPortraitRefresh({ portrait: profile?.aiPortrait?.trim() || null, portraitUpdatedAt: updatedAt, lastChangeAt, hasWorkFacts: overview.hasWorkFacts, now }),
        aiAvailable,
        aiConsent,
      };
    },

    async getStudentPortrait(studentId) {
      const user = auth.requireStaff();
      // SPEC-GAP: `api:student-portrait-status` (120 / 60 s) is not in RATE_LIMITS yet; the poll is not limited.
      const student = guard.student(user, ctx.validate.id(studentId) ?? "");
      return portraitStatus(student.id);
    },

    async requestStudentPortrait(studentId, force) {
      const user = auth.requireStaff();
      limits.enforce("api:student-portrait");
      const student = guard.student(user, ctx.validate.id(studentId) ?? "");
      // A request while one is being written is the same request.
      if (portraitPending(student.id)) return { pending: true };
      if (!ctx.settings().aiEnabled) {
        return errors.fail({ status: 503, code: "plannerUnavailable", message: (dict) => dict.apiPlanner.lessons.plannerUnavailable });
      }
      // Without a consent there is nothing to read about him: a press is told so, the page's own request is silent.
      if (!ctx.ai.hasConsent(student.id)) {
        if (force !== true) return { pending: false };
        return errors.fail({ status: 409, code: "noConsent", message: (dict) => dict.students.about.portrait.noConsent });
      }
      const now = ctx.now();
      const { input, lastChangeAt } = overviewInputOf(student.id, now);
      const overview = buildStudentOverview(input);
      const profile = q.profile(student.id);
      const needsRefresh = needsPortraitRefresh({
        portrait: profile?.aiPortrait?.trim() || null,
        portraitUpdatedAt: profile?.portraitUpdatedAt ? new Date(profile.portraitUpdatedAt) : null,
        lastChangeAt,
        hasWorkFacts: overview.hasWorkFacts,
        now,
      });
      // Nothing to write about (no work facts: a fresh homework or a lesson without results is not one), or nothing
      // new since the last summary.
      if (!overview.hasWorkFacts || (!needsRefresh && force !== true)) return { pending: false };

      const refused = reserveAiSlot("api:ai-portraits:global");
      if (refused) failReservation(refused);
      portraitFailedAt.delete(student.id);
      // The demo screen's «next generation fails» switch is shared with the planner's generations.
      const fail = ctx.switches.takeNextPlanOutcome() !== null;
      ctx.jobs.schedule(PORTRAIT_JOB, student.id, ctx.timings.planGenerationMs(0), { locale: ctx.locale(), actorId: user.id, fail });
      return { pending: true };
    },

    async setStudentAiProfile(studentId, input) {
      const user = auth.requireStaff();
      const student = guard.student(user, ctx.validate.id(studentId) ?? "");
      const rawSpeed: unknown = input?.speed;
      const speed = rawSpeed === null || rawSpeed === undefined ? null : ctx.validate.integer(rawSpeed, LIMITS.speed.min, LIMITS.speed.max);
      if (speed === undefined) throw errors.invalidData();
      const aiNote = clippedText(input?.aiNote, LIMITS.aiNoteMaxLength) || null;
      const before = q.profile(student.id);
      const previousSpeed = before?.speed ?? null;
      const noteChanged = (before?.aiNote ?? null) !== aiNote;
      // Full overwrite; `StudentProfile.upsert` (a brand-new account has no profile row yet).
      const profile = store.transaction(() => {
        const now = ctx.nowIso();
        const existing = q.profile(student.id);
        if (existing) return store.profiles.update(existing.id, { speed, aiNote, updatedAt: now });
        return store.profiles.insert({
          id: store.nextId("prf"),
          userId: student.id,
          subject: null,
          grade: null,
          levelScore: null,
          placedAt: null,
          speed,
          aiNote,
          aiPortrait: null,
          portraitUpdatedAt: null,
          createdAt: now,
          updatedAt: now,
        });
      });
      // Autosave as the teacher types: a series of edits by one actor within 10 minutes is one journal row, «from» is
      // kept from the first save of the series (`mergeAiProfileParams`). The note text is never written.
      if (previousSpeed !== speed || noteChanged) {
        ctx.audit.write({
          category: "DATA",
          action: "student_profile.update",
          actor: user,
          targetType: "User",
          targetId: student.id,
          targetLabel: student.name,
          text: { key: "student_profile.updated", params: { name: student.name, speedFrom: previousSpeed, speedTo: speed, noteChanged } },
          meta: { studentId: student.id },
          merge: { windowMs: AI_PROFILE_MERGE_WINDOW_MS, mergeParams: mergeAiProfileParams },
        });
      }
      return { studentId: student.id, speed: profile.speed, aiNote: profile.aiNote };
    },

    async getStudentHomeworks(studentId) {
      const user = auth.requireStaff();
      const student = guard.student(user, studentId);
      // `createdAt` asc first: the attention sort is stable and falls back to it for equal ranks.
      const assignments = q.homeworksOfStudent(student.id).map((assignment) => assignmentDto(user, assignment));
      const settings = ctx.settings();
      return {
        assignmentsEnabled: true,
        notesEnabled: true,
        aiEditAvailable: settings.aiEnabled && settings.homeworkPlanEnabled,
        aiConsent: ctx.ai.hasConsent(student.id),
        assignments: sortHomeworksByAttention(assignments, ctx.now()),
      };
    },

    async getAssignBoard(studentId) {
      const user = auth.requireStaff();
      const student = guard.student(user, studentId);

      const inHomeworkUntil = q.activeHomeworkUntil(student.id);
      const topics: AssignBoardTopic[] = q.topicsOrdered().map((topic, index) => {
        // Statements travel with the first topic only; the others are fetched on selection (`content.getTopicConditions`).
        const conditionsLoaded = index === 0;
        const numbers = q.numbersOfTopic(topic.id);
        return {
          id: topic.id,
          title: topic.title,
          totalNumbers: numbers.length,
          conditionsLoaded,
          numbers: numbers.map((number) => {
            const row = q.status(student.id, number.id);
            return {
              id: number.id,
              number: number.number,
              status: row?.status ?? null,
              // The nearest deadline (≥ now) of a homework of this student containing the number.
              inHomeworkUntil: inHomeworkUntil[number.id] ?? null,
              conditionLatex: conditionsLoaded ? number.conditionLatex : null,
            };
          }),
        };
      });

      return { deadlinesEnabled: true, topics };
    },

    async issueHomework(input) {
      const user = auth.requireStaff();
      limits.enforce("api:teacher-homeworks");

      // The manual issue route checks the deadline itself (the lesson finish, which also calls `ctx.homework.issue`,
      // does not): missing, blank, unparsable or outside 2000 – 2100 → `400 invalidData`; not in the future →
      // `400 deadlinePassed`.
      const rawDeadline = typeof input?.deadlineAt === "string" ? input.deadlineAt.trim() : "";
      const deadlineMs = rawDeadline ? Date.parse(rawDeadline) : Number.NaN;
      if (Number.isNaN(deadlineMs) || !isStorableDate(new Date(deadlineMs))) throw errors.invalidData((dict) => dict.apiPlanner.homeworkIssue.invalidData);
      if (deadlineMs <= ctx.now()) {
        return errors.fail({ status: 400, code: "deadlinePassed", message: (dict) => dict.apiPlanner.homeworkIssue.deadlinePassed });
      }

      const result = ctx.homework.issue({
        studentId: String(input?.studentId ?? ""),
        issuedBy: user,
        topicId: typeof input?.topicId === "string" ? input.topicId : null,
        homeworkNumberIds: Array.isArray(input?.homeworkNumberIds) ? input.homeworkNumberIds : [],
        deadlineAt: rawDeadline,
        title: typeof input?.title === "string" ? input.title : null,
      });
      if (!result.ok) throw ctx.homework.toError(result);

      return { assignmentId: result.assignmentId, deadlineAt: result.deadlineAt, homeworkNumberIds: result.homeworkNumberIds };
    },

    // Homework prepared for this student and not issued to him (the site's `getStudentHomeworkDrafts`): a draft of several
    // students leaves the list of the one who already has his homework, and comes back when that homework is cancelled (98 R20).
    async getStudentHomeworkDrafts(studentId) {
      const user = auth.requireStaff();
      const student = guard.student(user, studentId);
      return q
        .lessonsOfStudent(student.id, "HOMEWORK")
        .filter((draft) => user.role === "DEVELOPER" || q.isLessonLedBy(draft, user.id))
        .flatMap((draft): StudentHomeworkDraft[] => {
          const own = q.participantOf(draft.id, student.id);
          if (!own || own.issuedAssignmentId !== null) return [];
          return [{ id: draft.id, title: draft.title, deadlineAt: draft.deadlineAt, numbersCount: q.items(own.id).length, selecting: q.isPlanPending(own) }];
        })
        .slice(0, LIMITS.homeworkDraftsAtStudent);
    },

    async cancelHomework(assignmentId) {
      const user = auth.requireStaff();
      limits.enforce("api:teacher-homeworks");

      const id = ctx.validate.id(assignmentId);
      if (id === null) throw errors.invalidData((dict) => dict.apiPlanner.homeworks.invalidCancelData);

      const { assignment, student } = guard.homeworkOfVisibleStudent(user, id);
      // Only the issuing teacher (or a homework without a recorded issuer) and any DEVELOPER may cancel.
      if (user.role === "TEACHER" && assignment.issuedById !== null && assignment.issuedById !== user.id) {
        return errors.fail({ status: 403, code: "cancelNotIssuer", message: (dict) => dict.apiPlanner.homeworks.cancelNotIssuer });
      }

      const numberIds = store.homeworkNumbers.by("assignmentId", assignment.id).map((link) => link.homeworkNumberId);
      const fileIds = new Set<string>(store.homeworkPhotos.by("assignmentId", assignment.id).map((photo) => photo.fileId));
      const checkCount = store.homeworkChecks.by("assignmentId", assignment.id).length;
      for (const check of store.homeworkChecks.by("assignmentId", assignment.id)) {
        for (const photo of store.homeworkCheckPhotos.by("checkId", check.id)) fileIds.add(photo.fileId);
      }

      store.transaction(() => {
        ctx.cascade.deleteHomework(assignment.id);
        // The mirror is recomputed from the REMAINING assignments: a number may sit in several of them.
        ctx.homework.recomputeDeadlines(student.id, numberIds);
        // Rows that now carry nothing go; a row with a colour, a note or `statusChangedAt` stays.
        ctx.progress.cleanupEmptyRows(student.id, numberIds);
      });
      // Photos and check snapshots of the homework that nothing else references.
      for (const fileId of fileIds) ctx.files.removeIfUnreferenced(fileId);

      // The draft it was issued from is a draft again (`cascade.deleteHomeworkAssignment`); the bell forgets its solution.
      ctx.notify.pruneHomeworkSubmitted();
      // No notification for the student: the homework just disappears from the list.
      ctx.emit({ kind: "student-deadlines-changed", studentId: student.id, topicId: assignment.topicId });
      ctx.audit.write({
        category: "DATA",
        action: "homework.cancel",
        actor: user,
        targetType: "HomeworkAssignment",
        targetId: assignment.id,
        targetLabel: student.name,
        text: { key: "homework.cancelled", params: { name: student.name, photos: fileIds.size, checks: checkCount } },
        meta: { studentId: student.id, topicId: assignment.topicId, issuedById: assignment.issuedById },
      });
    },

    async setNumberStatus(studentId, homeworkNumberId, status, seen) {
      // T · D (`app/api/teacher/number-status`, 94 R4).
      const user = auth.requireStaff();
      limits.enforce("api:teacher-number-status");

      const student = ctx.validate.id(studentId);
      const numberId = ctx.validate.id(homeworkNumberId);
      const next = parseStatus(status);
      if (student === null || numberId === null || next === undefined) {
        throw errors.invalidData((dict) => dict.apiPlanner.numberStatus.invalidData);
      }

      const owner = guard.student(user, student, "studentOrNumberNotFound");
      // The number does not have to belong to any homework.
      const number = q.number(numberId);
      if (!number) throw errors.notFound("studentOrNumberNotFound");

      // On whose card it was marked and up to which photo he saw the solution; a homework of somebody else or without this number is
      // left out, never refused (99 §5.2).
      const markedOn = q.homework(ctx.validate.id(seen?.assignmentId));
      const references: ProgressReferences = {};
      if (markedOn?.studentId === owner.id && q.homeworkNumbers(markedOn.id).some((entry) => entry.id === number.id)) {
        references.assignmentId = markedOn.id;
        const photosSeenAt = typeof seen?.photosSeenAt === "string" ? new Date(seen.photosSeenAt) : null;
        if (photosSeenAt && isStorableDate(photosSeenAt)) references.photosSeenAt = photosSeenAt.toISOString();
      }

      const written = store.transaction(() =>
        ctx.progress.write({ source: "teacher", status: next, studentId: owner.id, homeworkNumberId: number.id, actor: user, references }),
      );
      ctx.emit({ kind: "student-progress-changed", studentId: owner.id, topicId: number.topicId });
      ctx.notify.teacherMarked(owner.id, number.id, user.id);
      // The student hears that what he sent has been checked: of this homework, or of all with this number (100 §7.4).
      ctx.notify.homeworkReviewed(owner.id, number.id, references.assignmentId ?? null);

      return {
        status: written.decision.status,
        statusChangedAt: written.row?.statusChangedAt ?? written.event.createdAt,
        // A manual mark is always written: the reason is one of the two.
        decision: written.decision.reason === "reaffirmed" ? "reaffirmed" : "changed",
      };
    },

    async requestHomeworkAiEdit(assignmentId, instruction) {
      const user = auth.requireStaff();
      limits.enforce("api:homework-ai-edit");
      const text = clippedText(instruction, LIMITS.maxTeacherNoteLength);
      if (!text) {
        return errors.fail({ status: 400, code: "editInstructionRequired", message: (dict) => dict.apiPlanner.lessonItems.editInstructionRequired });
      }
      const { assignment } = guard.homeworkOfVisibleStudent(user, ctx.validate.id(assignmentId) ?? "");
      // Same right as cancelling: the issuing teacher (or nobody recorded) and any DEVELOPER.
      if (user.role === "TEACHER" && assignment.issuedById !== null && assignment.issuedById !== user.id) {
        return errors.fail({ status: 403, code: "editNotIssuer", message: (dict) => dict.apiPlanner.homeworks.editNotIssuer });
      }
      if (q.activeHomeworkCheck(assignment.id)) {
        return errors.fail({ status: 409, code: "editWhileChecking", message: (dict) => dict.apiPlanner.homeworks.editWhileChecking });
      }
      const now = ctx.now();
      // A repeated press while the edit is running is the same request.
      if (!canRequestHomeworkEdit(assignment.aiEdit, now)) {
        const view = aiEditView(assignment);
        if (view) return { edit: view, alreadyRunning: true };
      }
      const settings = ctx.settings();
      if (!settings.aiEnabled || !settings.homeworkPlanEnabled) {
        return errors.fail({ status: 503, code: "plannerUnavailable", message: (dict) => dict.apiPlanner.lessons.plannerUnavailable });
      }
      const refused = reserveAiSlot(PLAN_BUDGET, user);
      if (refused) failReservation(refused);

      const requestedAt = ctx.nowIso();
      const state: HomeworkAiEditState = { status: "pending", requestedAt, instruction: text, topicIds: [] };
      writeEditState(assignment.id, state);
      ctx.jobs.cancel(assignment.id, EDIT_JOB);
      const fail = ctx.switches.takeNextPlanOutcome() !== null;
      ctx.jobs.schedule(EDIT_JOB, assignment.id, ctx.timings.planGenerationMs(0), { requestedAt, locale: ctx.locale(), actorId: user.id, fail });
      const studentName = q.user(assignment.studentId)?.name ?? "";
      // The instruction itself is not written (it is part of the model call's own row on the site).
      ctx.audit.write({
        category: "DATA",
        action: "homework.ai_edit_request",
        actor: user,
        targetType: "HomeworkAssignment",
        targetId: assignment.id,
        targetLabel: studentName,
        text: { key: "homework.ai_edit_requested", params: { name: studentName } },
        meta: { studentId: assignment.studentId, requestedAt },
      });
      return { edit: aiEditView(store.homeworks.get(assignment.id)!)!, alreadyRunning: false };
    },

    async getHomeworkAiEdit(assignmentId) {
      const user = auth.requireStaff();
      // SPEC-GAP: `api:homework-ai-edit-status` (120 / 60 s) is not in RATE_LIMITS yet; the poll is not limited.
      const { assignment } = guard.homeworkOfVisibleStudent(user, ctx.validate.id(assignmentId) ?? "");
      return { edit: aiEditView(assignment) };
    },

    async downloadHomeworkPdf(assignmentId, part) {
      const user = auth.requireStaff();
      limits.enforce("homework-pdf");
      const { assignment } = guard.homeworkOfVisibleStudent(user, ctx.validate.id(assignmentId) ?? "");
      // A homework without numbers has nothing to print: the site answers 404 as for a missing one.
      if (store.homeworkNumbers.by("assignmentId", assignment.id).length === 0) throw errors.notFound("homeworkNotFound");
      const answers = part === "answers";
      // The name the site sends in `filename*`: «ДЗ 2 · Тема — до 12 декабря.pdf», «Ответы — …» for the answers
      // (`buildHomeworkPrintData` → `homeworkPdfFileNames`, the same as the student's, 93-sync-student §2.10).
      // The label is the document's own — always Russian; the deadline day is that of the downloader's zone.
      const { mainTopicTitle, topicTitle } = q.homeworkTopics(assignment);
      const label = homeworkLabelWithTopics(
        { title: assignment.title, orderInTopic: q.homeworkOrderInTopic(assignment), mainTopicTitle, topicTitle },
        getDictionary("ru").common,
      );
      const fileName = homeworkPdfFileNames(
        {
          title: label,
          deadlineAt: assignment.deadlineAt ? new Date(assignment.deadlineAt) : null,
          createdAt: new Date(assignment.createdAt),
          timeZone: DEVICE_ZONE,
        },
        answers,
      ).utf8;
      try {
        const uri = await ctx.documents.download("lessonHandout", fileName);
        return { uri, fileName };
      } catch {
        return errors.fail({ status: 500, code: "exportFailed", message: (_dict, m) => m.common.errors.exportFailed });
      }
    },

    async setNumberDeadlines(studentId, input) {
      const user = auth.requireTeacher();
      limits.enforce("api:student-deadlines");

      const student = ctx.validate.id(studentId);
      const topicId = ctx.validate.id(input?.topicId);
      const numberIds = ctx.validate.ids(input?.homeworkNumberIds);
      // A non-empty valid date string sets, an explicit `null` clears; anything else is invalid.
      const rawDeadline: unknown = input?.deadlineAt;
      const deadlineAt: IsoDateTime | null | undefined = rawDeadline === null ? null : (ctx.validate.instant(rawDeadline) ?? undefined);
      if (student === null || topicId === null || numberIds.length === 0 || deadlineAt === undefined) {
        throw errors.invalidData();
      }

      const owner = guard.student(user, student, "studentOrNumberNotFound");
      const numbers: TopicHomeworkNumber[] = [];
      for (const id of numberIds) {
        const number = q.number(id);
        // Every id must be a number of the topic.
        if (!number || number.topicId !== topicId) throw errors.notFound("studentOrNumberNotFound");
        numbers.push(number);
      }

      store.transaction(() => {
        const now = ctx.nowIso();
        for (const number of numbers) {
          const existing = q.status(owner.id, number.id);
          if (deadlineAt === null && !existing?.status && !existing?.note) {
            // Only the deadline is removed: the row (and the time of a manual clear on it) is kept, and no
            // row is created just to hold "no deadline".
            if (existing && existing.deadlineAt !== null) store.statuses.update(existing.id, { deadlineAt: null, updatedAt: now });
            continue;
          }
          const row = existing ?? ctx.progress.ensureRow(owner.id, number.id);
          if (row.deadlineAt !== deadlineAt) store.statuses.update(row.id, { deadlineAt, updatedAt: now });
        }
      });

      // This write is NOT reconciled with the homework mirror: the next issue / cancel touching the number recomputes it.
      if (deadlineAt !== null) {
        // Labels in bank order (`displayOrder`), as the site lists them.
        const labels = [...numbers].sort((left, right) => left.displayOrder - right.displayOrder).map((number) => number.number);
        ctx.notify.create({
          userId: owner.id,
          type: "homework-assigned",
          params: {
            variant: numberIds.length > 1 ? "assigned" : "deadline",
            topic: q.topic(topicId)?.title ?? null,
            numbers: labels.join(", "),
            count: numberIds.length,
            deadlineAt,
          },
          // SPEC-GAP: the site dropped its per-number deadline route (only the homework issue and the AI edit notify,
          // with a card link); this deadline belongs to no assignment, so the link stays the homework list.
          href: "/student/homeworks",
        });
      }
      ctx.emit({ kind: "student-deadlines-changed", studentId: owner.id, topicId });

      return { deadlineAt, homeworkNumberIds: numberIds };
    },

    async getProgressHistory(studentId, homeworkNumberId, cursor) {
      const user = auth.requireUser();
      // The one endpoint whose role refusal has its own text.
      if (user.role === "STUDENT") throw errors.unauthorized((dict) => dict.apiContent.progressHistory.forbidden);
      limits.enforce("api:progress-history");

      const student = ctx.validate.id(studentId);
      const numberId = ctx.validate.id(homeworkNumberId);
      if (student === null || numberId === null) {
        return errors.fail({ status: 400, code: "paramsRequired", message: (dict) => dict.apiContent.progressHistory.paramsRequired });
      }

      const owner = guard.student(user, student, "historyNotFound");
      const number = q.number(numberId);
      if (!number) throw errors.notFound("historyNotFound");

      // `createdAt` desc, then newest written first (the site's `id desc` on time-ordered ids).
      const events = store.progressEvents
        .by("studentNumber", `${owner.id}|${number.id}`)
        .map((event, index) => ({ event, index }))
        .sort((left, right) => right.event.createdAt.localeCompare(left.event.createdAt) || right.index - left.index)
        .map((entry) => entry.event);

      let start = 0;
      const after = ctx.validate.id(cursor);
      if (after !== null) {
        const position = events.findIndex((event) => event.id === after);
        // A cursor that is not an entry of this (student, number) pair.
        if (position === -1) throw errors.notFound("historyNotFound");
        start = position + 1;
      }

      const pageSize = LIMITS.progressHistoryPageSize;
      const page = events.slice(start, start + pageSize);
      const statusCreatedAt = q.status(owner.id, number.id)?.createdAt ?? null;
      // Codes, not labels: the app renders them with `dict.progress.*`.
      const entries: ProgressHistoryEntry[] = page.map((event) => ({
        id: event.id,
        createdAt: event.createdAt,
        source: event.source,
        actorName: event.actorName,
        previousStatus: event.previousStatus,
        requestedStatus: event.requestedStatus,
        status: event.status,
        decision: event.decision,
        reference: referenceOf(user, owner.id, event),
      }));

      return {
        studentName: owner.name,
        number: number.number,
        topicTitle: q.topic(number.topicId)?.title ?? "",
        currentStatus: q.status(owner.id, number.id)?.status ?? null,
        entries,
        nextCursor: events.length > start + pageSize ? (page[page.length - 1]?.id ?? null) : null,
        notRecordedBefore: historyMayMissEarlier(statusCreatedAt ? new Date(statusCreatedAt) : null, new Date(store.meta.t0 - HISTORY_SINCE_BEFORE_T0_MS)),
      };
    },

    async listStudentLessons(studentId) {
      const user = auth.requireStaff();
      const student = guard.student(user, studentId);

      const lessons: TeacherStudentLesson[] = [];
      // Lessons of kind LESSON, newest `createdAt` first: a TEACHER sees those he leads or co-leads, a DEVELOPER every
      // one of the student (`ownResourceWhere`: D = {}). The site does not close the results of finished lessons on
      // this page (only the lesson list and the board do).
      for (const lesson of q.lessonsOfStudent(student.id, "LESSON")) {
        if (user.role === "TEACHER" && !q.isLessonLedBy(lesson, user.id)) continue;
        const participant = q.participantOf(lesson.id, student.id);
        if (!participant) continue;

        const planPending = q.isPlanPending(participant);
        // A seeded pending generation starts its timer at the first read (90-addendum-6 §5).
        if (planPending) ctx.jobs.touch(participant.id);

        const items: TeacherStudentLesson["items"] = [];
        for (const item of q.items(participant.id)) {
          const number = q.number(item.homeworkNumberId);
          if (!number) continue;
          items.push({
            id: item.id,
            homeworkNumberId: item.homeworkNumberId,
            number: number.number,
            topicTitle: q.topic(number.topicId)?.title ?? "",
            isExtra: item.isExtra,
            result: item.result,
          });
        }

        lessons.push({
          id: lesson.id,
          participantId: participant.id,
          ...ctx.titles.naming(lesson),
          status: q.lessonStatus(lesson),
          durationMinutes: lesson.durationMinutes,
          createdAt: lesson.createdAt,
          startsAt: lesson.startsAt,
          planPending,
          planError: participant.planError,
          items,
        });
      }

      return { lessons };
    },

    async downloadStudentReport(studentId, period) {
      const user = auth.requireStaff();

      // At most two exports are generated at a time, process-wide; the refusal consumes no rate-limit slot.
      if (reportsInFlight >= PDF_EXPORTS_IN_FLIGHT_MAX) {
        return errors.fail({
          status: 503,
          code: "reportsBusy",
          message: (dict) => dict.apiCommon.reportsBusy,
          retryAfterSeconds: RETRY_AFTER_SECONDS.reportsBusy,
        });
      }
      limits.enforce("api:pdf-export");

      const student = guard.student(user, studentId);
      // An unknown period is the default one, as on the site.
      const resolved = parseReportPeriod(typeof period === "string" ? period : null);
      // The name the site sends in `filename*`: «Неделя — Илья Смирнов — 2026-11-16.pdf» (the report is Russian-only).
      const fileName = `${REPORT_PERIOD_META[resolved].fileLabel} — ${student.name} — ${ctx.nowIso().slice(0, 10)}.pdf`;

      reportsInFlight += 1;
      try {
        const uri = await ctx.documents.download("studentReport", fileName);
        return { uri, fileName };
      } catch {
        return errors.fail({ status: 500, code: "exportFailed", message: (_dict, m) => m.common.errors.exportFailed });
      } finally {
        reportsInFlight -= 1;
      }
    },
  };
}
