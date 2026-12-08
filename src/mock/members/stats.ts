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
  TeacherTopicsOverview,
  TimelineEntry,
} from "@/api/types";
import { countNumbersByLevel, summarizeAiUsage, summarizeLessonActivity } from "@/domain/developer-stats";
import { DAY_MS } from "@/domain/moscow-time";
import { MAX_TIMELINE_DAYS, buildProgressTimelineEntries, type TimelineStatusRow } from "@/domain/progress-timeline";
import { completionPercent } from "@/domain/statuses";

import type { MockContext } from "../context";

/** Window of «Прогресс учеников» → lesson activity and of the AI usage block (30 days). */
const ACTIVITY_WINDOW_DAYS = 30;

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
    const lessons = store.lessons.all().filter((lesson) => {
      if (lesson.kind !== "LESSON") return false;
      const at = new Date(lesson.startsAt ?? lesson.createdAt).getTime();
      return at >= since && at <= now;
    });
    const lessonIds = new Set(lessons.map((lesson) => lesson.id));
    const participants = store.participants.all().filter((row) => lessonIds.has(row.lessonId));
    const attendance = new Map<string, number>();
    for (const row of participants) attendance.set(row.attendance, (attendance.get(row.attendance) ?? 0) + 1);
    const results = new Map<string | null, number>();
    let lessonSubmissions = 0;
    for (const participant of participants) {
      for (const item of store.lessonItems.by("participantId", participant.id)) {
        results.set(item.result, (results.get(item.result) ?? 0) + 1);
        lessonSubmissions += store.submissions.by("itemId", item.id).length;
      }
    }
    const homeworkChecks = store.homeworkChecks.all().filter((check) => new Date(check.createdAt).getTime() >= since).length;
    const summary = summarizeLessonActivity({
      lessons,
      attendance: [...attendance].map(([value, count]) => ({ attendance: value, count })),
      results: [...results].map(([result, count]) => ({ result, count })),
      now,
    });
    return { ...summary, lessonSubmissions, homeworkChecks };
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
      // SYNC-TODO(developer): port lib/teacher-statistics.ts (91-sync-developer C9): attribution by leaders and
      // co-leaders (`countLessonsByLeader`), «проведено» by schedule, `favoritesCount`, `lessonsOpen`.
      throw errors.notImplemented("stats.getStatisticsTeachers");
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
