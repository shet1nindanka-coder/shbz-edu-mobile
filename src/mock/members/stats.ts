/**
 * Mock member `stats` — statistics, a page of the developer panel (owner spec 06 §4.5 – §4.7, changed by
 * docs/spec/91-sync-developer.md C9). Role D on every method (a TEACHER → `403 developerRightsRequired`).
 * Split out of the former `groups-calls-stats` member (92 R1).
 */
import type { StatisticsApi } from "@/api/client";
import type {
  DeveloperStatistics,
  HomeworkNumberStatus,
  LessonActivity,
  StatsStudent,
  StatsTopic,
  TeacherLessonEntry,
  TeacherStatsEntry,
  TeacherTopicsOverview,
  TimelineEntry,
} from "@/api/types";
import { countLessonsByLeader, countNumbersByLevel, summarizeAiUsage, summarizeLessonActivity } from "@/domain/developer-stats";
import { deriveScheduledLessonStatus } from "@/domain/lesson-status";
import { DAY_MS } from "@/domain/moscow-time";
import { MAX_TIMELINE_DAYS, buildProgressTimelineEntries, type TimelineStatusRow } from "@/domain/progress-timeline";
import { completionPercent } from "@/domain/statuses";
import { buildWeekBuckets, countByWeek } from "@/domain/week-buckets";

import type { MockContext } from "../context";

/** Window of «Прогресс учеников» → lesson activity and of the AI usage block (30 days). */
const ACTIVITY_WINDOW_DAYS = 30;
/** `lib/teacher-statistics.ts`: weeks of the «По учителям» chart and the length of «последние занятия». */
export const TEACHER_STATS_WEEKS = 12;
export const TEACHER_STATS_RECENT_LESSONS = 8;

type StatusCounts = { GREEN: number; YELLOW: number; RED: number };

const emptyCounts = (): StatusCounts => ({ GREEN: 0, YELLOW: 0, RED: 0 });

/** A statement / answer that is missing or whitespace-only counts as "not filled". */
const isBlankLatex = (value: string | null): boolean => (value ?? "").replace(/\s/g, "") === "";

export function createStats(ctx: MockContext): StatisticsApi {
  const { store, errors, auth, q, limits } = ctx;

  /** `getTeacherTopicsOverview` for a developer: counters per student and per topic over the whole bank. */
  const buildOverview = (): TeacherTopicsOverview => {
    const students = q.allStudents();
    const studentIds = new Set(students.map((student) => student.id));
    const byStudent = new Map<string, StatusCounts>();
    const byTopic = new Map<string, StatusCounts>();
    const activeByTopic = new Map<string, Set<string>>();

    for (const row of store.statuses.all()) {
      if (!row.status || !studentIds.has(row.studentId)) continue;
      const number = q.number(row.homeworkNumberId);
      if (!number) continue;
      const studentCounts = byStudent.get(row.studentId) ?? emptyCounts();
      studentCounts[row.status] += 1;
      byStudent.set(row.studentId, studentCounts);
      const topicCounts = byTopic.get(number.topicId) ?? emptyCounts();
      topicCounts[row.status] += 1;
      byTopic.set(number.topicId, topicCounts);
      const active = activeByTopic.get(number.topicId) ?? new Set<string>();
      active.add(row.studentId);
      activeByTopic.set(number.topicId, active);
    }

    const topicRows = q.topicsOrdered();
    const topics: StatsTopic[] = topicRows.map((topic) => {
      const counts = byTopic.get(topic.id) ?? emptyCounts();
      const totalNumbers = store.numbers.by("topicId", topic.id).length;
      const totalSlots = totalNumbers * students.length;
      const markedCount = counts.GREEN + counts.YELLOW + counts.RED;
      return {
        id: topic.id,
        title: topic.title,
        greenCount: counts.GREEN,
        yellowCount: counts.YELLOW,
        redCount: counts.RED,
        markedCount,
        totalStudents: students.length,
        totalNumbers,
        totalSlots,
        studentsWithActivity: activeByTopic.get(topic.id)?.size ?? 0,
        progressPercent: completionPercent(markedCount, totalSlots),
      };
    });

    const studentCards: StatsStudent[] = students.map((student) => {
      const counts = byStudent.get(student.id) ?? emptyCounts();
      return {
        id: student.id,
        name: student.name,
        email: student.email,
        greenCount: counts.GREEN,
        yellowCount: counts.YELLOW,
        redCount: counts.RED,
        markedCount: counts.GREEN + counts.YELLOW + counts.RED,
        solvedCount: counts.GREEN + counts.YELLOW,
      };
    });

    // Files in use: theory / homework files of topics and answer files of numbers (the site's count).
    const fileIds = new Set<string>();
    for (const topic of topicRows) {
      if (topic.theoryFileId) fileIds.add(topic.theoryFileId);
      if (topic.homeworkFileId) fileIds.add(topic.homeworkFileId);
    }
    for (const number of store.numbers.all()) {
      if (number.answerFileId) fileIds.add(number.answerFileId);
    }
    let totalFiles = 0;
    for (const fileId of fileIds) {
      if (store.files.has(fileId)) totalFiles += 1;
    }

    return {
      students: studentCards,
      topics,
      stats: {
        totalTopics: topics.length,
        totalStudents: students.length,
        totalFiles,
        totalNumbers: topics.reduce((sum, topic) => sum + topic.totalNumbers, 0),
        totalMarked: topics.reduce((sum, topic) => sum + topic.markedCount, 0),
      },
    };
  };

  /** `getDeveloperStatistics().homework` (06 §4.7). */
  const buildHomeworkStats = (): DeveloperStatistics["homework"] => {
    const now = ctx.now();
    const statusByKey = new Map<string, HomeworkNumberStatus>();
    for (const row of store.statuses.all()) {
      if (row.status) statusByKey.set(`${row.studentId}|${row.homeworkNumberId}`, row.status);
    }

    // Distinct (student, number) pairs issued in any homework.
    const issued = new Set<string>();
    let total = 0;
    let completedCount = 0;
    let overdueCount = 0;
    let inProgressCount = 0;
    let withPhotosCount = 0;
    let photosTotal = 0;

    for (const assignment of store.homeworks.all()) {
      if (!q.student(assignment.studentId)) continue;
      total += 1;
      const links = store.homeworkNumbers.by("assignmentId", assignment.id);
      let solved = 0;
      for (const link of links) {
        const key = `${assignment.studentId}|${link.homeworkNumberId}`;
        issued.add(key);
        const status = statusByKey.get(key);
        if (status === "GREEN" || status === "YELLOW") solved += 1;
      }

      if (links.length > 0 && solved === links.length) completedCount += 1;
      else if (assignment.deadlineAt && new Date(assignment.deadlineAt).getTime() < now) overdueCount += 1;
      else inProgressCount += 1;

      // Attached photos plus the batches already consumed by checks (they live in the check history).
      const photos =
        store.homeworkPhotos.by("assignmentId", assignment.id).length +
        store.homeworkChecks.by("assignmentId", assignment.id).reduce((sum, check) => sum + store.homeworkCheckPhotos.by("checkId", check.id).length, 0);
      if (photos > 0) withPhotosCount += 1;
      photosTotal += photos;
    }

    let green = 0;
    let yellow = 0;
    let red = 0;
    for (const key of issued) {
      const status = statusByKey.get(key);
      if (status === "GREEN") green += 1;
      else if (status === "YELLOW") yellow += 1;
      else if (status === "RED") red += 1;
    }

    return {
      total,
      completedCount,
      overdueCount,
      inProgressCount,
      withPhotosCount,
      photosTotal,
      issuedNumbersTotal: issued.size,
      issuedNumbersSolved: green + yellow,
      issuedNumbersGreen: green,
      issuedNumbersYellow: yellow,
      issuedNumbersRed: red,
      issuedNumbersUnmarked: issued.size - (green + yellow + red),
    };
  };

  /** `getDeveloperStatistics().content`: completeness of the bank and the list of gaps. */
  const buildContentStats = (): DeveloperStatistics["content"] => {
    const gaps: DeveloperStatistics["content"]["gaps"] = [];
    let totalNumbers = 0;
    let numbersWithCondition = 0;
    let numbersWithAnswer = 0;
    let topicsWithTheory = 0;
    let topicsWithHomeworkFile = 0;
    const topics = q.topicsOrdered();

    for (const topic of topics) {
      const numbers = store.numbers.by("topicId", topic.id);
      const missingConditions = numbers.filter((number) => isBlankLatex(number.conditionLatex)).length;
      const missingAnswers = numbers.filter((number) => isBlankLatex(number.answerLatex)).length;
      totalNumbers += numbers.length;
      numbersWithCondition += numbers.length - missingConditions;
      numbersWithAnswer += numbers.length - missingAnswers;
      if (topic.theoryFileId) topicsWithTheory += 1;
      if (topic.homeworkFileId) topicsWithHomeworkFile += 1;

      if (!topic.theoryFileId || !topic.homeworkFileId || missingConditions > 0 || missingAnswers > 0) {
        gaps.push({
          topicId: topic.id,
          title: topic.title,
          noTheoryFile: !topic.theoryFileId,
          noHomeworkFile: !topic.homeworkFileId,
          missingConditions,
          missingAnswers,
        });
      }
    }

    return { totalTopics: topics.length, totalNumbers, numbersWithCondition, numbersWithAnswer, topicsWithTheory, topicsWithHomeworkFile, gaps };
  };

  /** 112 Moscow days, oldest first: one student, or every student when `studentId` is null. */
  const buildTimeline = (studentId: string | null): TimelineEntry[] => {
    const rows: TimelineStatusRow[] =
      studentId !== null
        ? q.timelineRows(studentId)
        : store.statuses
            .filter((row) => q.student(row.studentId) !== undefined)
            .map((row) => ({ status: row.status, statusChangedAt: row.statusChangedAt, updatedAt: row.updatedAt }));
    return buildProgressTimelineEntries(rows, MAX_TIMELINE_DAYS, ctx.now());
  };

  /** Lessons (kind LESSON) of the last 30 days: held by schedule, attendance, item results, submissions, checks. */
  const buildLessonActivity = (): LessonActivity => {
    const now = ctx.now();
    const since = now - ACTIVITY_WINDOW_DAYS * DAY_MS;
    // `startsAt ∈ [now − 30 d, now]`: a lesson without a time is not in the window.
    const lessons = store.lessons.all().filter((lesson) => {
      if (lesson.kind !== "LESSON" || lesson.startsAt === null) return false;
      const at = new Date(lesson.startsAt).getTime();
      return at >= since && at <= now;
    });
    const lessonIds = new Set(lessons.map((lesson) => lesson.id));
    const participants = store.participants.all().filter((row) => lessonIds.has(row.lessonId));
    const attendance = new Map<string, number>();
    for (const row of participants) attendance.set(row.attendance, (attendance.get(row.attendance) ?? 0) + 1);
    const results = new Map<string | null, number>();
    for (const participant of participants) {
      for (const item of store.lessonItems.by("participantId", participant.id)) {
        results.set(item.result, (results.get(item.result) ?? 0) + 1);
      }
    }
    // Every lesson submission of the 30 days, whatever lesson it belongs to (the site's count).
    const lessonSubmissions = store.submissions.count((row) => new Date(row.submittedAt).getTime() >= since);
    const homeworkChecks = store.homeworkChecks.all().filter((check) => new Date(check.createdAt).getTime() >= since).length;
    const summary = summarizeLessonActivity({
      lessons,
      attendance: [...attendance].map(([value, count]) => ({ attendance: value, count })),
      results: [...results].map(([result, count]) => ({ result, count })),
      now,
    });
    return { ...summary, lessonSubmissions, homeworkChecks };
  };

  /**
   * `getTeacherStatistics` (lib/teacher-statistics.ts). Students are shared, so the attribution is by work:
   * students — participants of the teacher's LESSON lessons (primary or co-leader); homework — by `issuedById`;
   * calls — by `ParentCallLog.teacherId`; lessons — for every leader, «проведено» by schedule
   * (`deriveScheduledLessonStatus`), not by the stored status. Whatever belongs to no teacher goes to
   * `unattributed`. Weeks stay Moscow (`buildWeekBuckets`, the process zone of the site).
   */
  const buildTeacherStatistics = () => {
    const now = ctx.now();
    const nowDate = new Date(now);
    const buckets = buildWeekBuckets(nowDate, TEACHER_STATS_WEEKS);
    const windowStart = buckets[0]!.start.getTime();
    const since30d = now - ACTIVITY_WINDOW_DAYS * DAY_MS;

    const teachers = store.users.by("role", "TEACHER").sort((a, b) => a.name.localeCompare(b.name, "ru") || a.id.localeCompare(b.id));
    const entries = new Map<string, TeacherStatsEntry>(
      teachers.map((teacher) => [
        teacher.id,
        {
          teacherId: teacher.id,
          teacherName: teacher.name,
          teacherEmail: teacher.email,
          studentsCount: 0,
          favoritesCount: 0,
          homeworkTotal: 0,
          homework30d: 0,
          callsReached: 0,
          callsNoAnswer: 0,
          lessonsTotal: 0,
          lessonsFinished: 0,
          lessonsOpen: 0,
          lessonsByWeek: buckets.map(() => 0),
          recentLessons: [],
          topTopics: [],
        },
      ]),
    );
    const unattributed = { students: 0, homework: 0, calls: 0, lessons: 0 };

    const lessons = store.lessons
      .filter((lesson) => lesson.kind === "LESSON")
      .map((lesson) => ({ ...lesson, coTeacherIds: q.coTeacherIds(lesson.id) }));
    const leadersOf = (lesson: { teacherId: string | null; coTeacherIds: readonly string[] }) =>
      Array.from(new Set([...(lesson.teacherId ? [lesson.teacherId] : []), ...lesson.coTeacherIds]));

    // Distinct (teacher, student) pairs over the lessons each teacher leads or co-leads.
    const pairs = new Set<string>();
    const taughtStudentIds = new Set<string>();
    for (const lesson of lessons) {
      const studentIds = store.participants.by("lessonId", lesson.id).map((row) => row.studentId);
      for (const leaderId of leadersOf(lesson)) {
        const entry = entries.get(leaderId);
        if (!entry) continue;
        for (const studentId of studentIds) {
          const key = `${leaderId}|${studentId}`;
          if (pairs.has(key)) continue;
          pairs.add(key);
          entry.studentsCount += 1;
          taughtStudentIds.add(studentId);
        }
      }
    }
    unattributed.students = Math.max(0, store.users.by("role", "STUDENT").length - taughtStudentIds.size);

    for (const homework of store.homeworks.all()) {
      const entry = homework.issuedById ? entries.get(homework.issuedById) : undefined;
      if (!entry) {
        unattributed.homework += 1;
        continue;
      }
      entry.homeworkTotal += 1;
      if (new Date(homework.createdAt).getTime() >= since30d) entry.homework30d += 1;
    }

    for (const call of store.parentCalls.all()) {
      const entry = call.teacherId ? entries.get(call.teacherId) : undefined;
      if (!entry) unattributed.calls += 1;
      else if (call.outcome === "REACHED") entry.callsReached += 1;
      else entry.callsNoAnswer += 1;
    }

    const lessonCounts = countLessonsByLeader(lessons, new Set(entries.keys()), now);
    unattributed.lessons = lessonCounts.withoutLeader;
    for (const [teacherId, counts] of lessonCounts.byLeader) {
      const entry = entries.get(teacherId);
      if (!entry) continue;
      entry.lessonsTotal = counts.total;
      entry.lessonsFinished = counts.finished;
      entry.lessonsOpen = counts.open;
    }

    for (const favorite of store.favorites.all()) {
      const entry = entries.get(favorite.teacherId);
      if (entry) entry.favoritesCount += 1;
    }

    // The chart window: a lesson with several leaders counts for each of them.
    const happenedAt = (lesson: { startsAt: string | null; createdAt: string }) => new Date(lesson.startsAt ?? lesson.createdAt).getTime();
    const windowLessons = lessons.filter((lesson) => happenedAt(lesson) >= windowStart);
    for (const entry of entries.values()) {
      const own = windowLessons.filter((lesson) => leadersOf(lesson).includes(entry.teacherId));
      entry.lessonsByWeek = countByWeek(own.map((lesson) => new Date(happenedAt(lesson))), buckets);
      const topicCounts = new Map<string, number>();
      for (const lesson of own) {
        const title = lesson.topicId ? q.topic(lesson.topicId)?.title : undefined;
        if (title) topicCounts.set(title, (topicCounts.get(title) ?? 0) + 1);
      }
      entry.topTopics = [...topicCounts]
        .map(([title, count]) => ({ title, count }))
        .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title, "ru"))
        .slice(0, 5);
      // Lessons that already happened, by the shown date (not by createdAt), newest first.
      entry.recentLessons = own
        .filter((lesson) => happenedAt(lesson) <= now)
        .sort((a, b) => happenedAt(b) - happenedAt(a) || b.id.localeCompare(a.id))
        .slice(0, TEACHER_STATS_RECENT_LESSONS)
        .map(
          (lesson): TeacherLessonEntry => ({
            id: lesson.id,
            title: lesson.title,
            topicTitle: lesson.topicId ? (q.topic(lesson.topicId)?.title ?? null) : null,
            participantsCount: store.participants.by("lessonId", lesson.id).length,
            startsAt: lesson.startsAt,
            createdAt: lesson.createdAt,
            status: deriveScheduledLessonStatus(lesson, now),
          }),
        );
    }

    return {
      teachers: [...entries.values()],
      weekStarts: buckets.map((bucket) => bucket.start.toISOString()),
      unattributed,
    };
  };

  return {
    async getStatisticsProgress(studentId) {
      auth.requireDeveloper();
      const overview = buildOverview();
      // An unknown id is not an error: the filter falls back to "all students", like the site page.
      const wanted = ctx.validate.id(studentId);
      const timelineStudentId = overview.students.find((student) => student.id === wanted)?.id ?? null;
      return {
        overview,
        homework: buildHomeworkStats(),
        timeline: buildTimeline(timelineStudentId),
        timelineStudentId,
        lessons: buildLessonActivity(),
      };
    },

    async getStatisticsDrilldown(topicId, studentId) {
      auth.requireDeveloper();
      limits.enforce("api:statistics-drilldown");

      const topic = ctx.validate.id(topicId);
      const student = ctx.validate.id(studentId);
      if (topic === null || student === null) {
        return errors.fail({ status: 400, code: "paramsRequired", message: (dict) => dict.apiContent.statistics.paramsRequired });
      }
      if (!q.student(student)) throw errors.notFound("studentNotFound");

      // One entry per number of the topic in display order; an unknown topic is an empty list, not a 404.
      return {
        numbers: q.numbersOfTopic(topic).map((number) => {
          const row = q.status(student, number.id);
          return { status: row?.status ?? null, deadlineAt: row?.deadlineAt ?? null };
        }),
      };
    },

    async getStatisticsTeachers() {
      auth.requireDeveloper();
      return buildTeacherStatistics();
    },

    async getStatisticsPlatform() {
      auth.requireDeveloper();
      const since = ctx.now() - ACTIVITY_WINDOW_DAYS * DAY_MS;
      const aiRows = new Map<string, { action: string; outcome: string; count: number; costRub: number }>();
      for (const row of store.auditLogs.all()) {
        if (row.category !== "AI" || new Date(row.createdAt).getTime() < since) continue;
        const key = `${row.action}|${row.outcome}`;
        const entry = aiRows.get(key) ?? { action: row.action, outcome: row.outcome, count: 0, costRub: 0 };
        entry.count += 1;
        entry.costRub += Number(row.costRub ?? 0) || 0;
        aiRows.set(key, entry);
      }
      return {
        overview: buildOverview(),
        homework: buildHomeworkStats(),
        content: buildContentStats(),
        aiUsage: summarizeAiUsage([...aiRows.values()]),
        bankLevels: countNumbersByLevel(store.numbers.all().map((number) => number.number)),
      };
    },
  };
}
