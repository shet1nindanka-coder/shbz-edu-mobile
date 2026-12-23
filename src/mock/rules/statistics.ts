/**
 * The reads of the statistics page over the store (95-sync-developer §3.3.1; owned by the developer area like
 * `server-monitor.ts`): the site's aggregate queries of `lib/platform-statistics-data.ts`, `lib/topic-progress-data.ts` and
 * `lib/teacher-hours-data.ts`, shared by the three methods of the member `stats`. The rules themselves are the ported
 * `src/domain/{platform-statistics,topic-progress,teacher-hours,stats-period}.ts`.
 *
 * [MOBILE] Every source is bounded by the mock clock: a fixture row dated ahead of «now» is not counted (in the site's
 * database such rows do not exist).
 */
import type { AttendanceStatus, AuditLog, HomeworkAssignment, HomeworkNumberStatus, IsoDateTime, Lesson } from "@/api/types";
import { AI_NON_RUN_ACTION_PREFIX, summarizeAiUsage, type AiUsageRow } from "@/domain/developer-stats";
import { DAY_MS } from "@/domain/moscow-time";
import { numberLevel } from "@/domain/number-level";
import {
  RISK_GONE_DAYS,
  RISK_OVERDUE_WINDOW_DAYS,
  RISK_RED_WINDOW_DAYS,
  buildTeacherRows,
  riskReasons,
  type TeacherStatsRow,
} from "@/domain/platform-statistics";
import { inRange, trendOf, type StatsRanges, type TimeRange, type Trend } from "@/domain/stats-period";
import { UPCOMING_LESSON_DAYS } from "@/domain/student-list";
import {
  classifyLessons,
  summarizeTeacherHours,
  type ClassifiedLesson,
  type HoursLessonInput,
  type HoursSummary,
} from "@/domain/teacher-hours";
import {
  MAX_NUMBER_LEVEL,
  snapshotKey,
  type LevelSnapshot,
  type LevelSnapshots,
  type ProgressStudentInput,
  type ProgressTopic,
  type StudentTopicFacts,
} from "@/domain/topic-progress";

import type { MockContext } from "../context";

const toMs = (iso: IsoDateTime | null | undefined): number => (iso ? Date.parse(iso) : Number.NaN);
const toDate = (iso: IsoDateTime | null | undefined): Date | null => (iso ? new Date(iso) : null);

/** `[from, to)` on epoch ms; a missing or unparsable instant is outside. */
const within = (value: number, from: number, to: number) => Number.isFinite(value) && value >= from && value < to;

/** The site's `regexp_replace(coalesce(x, ''), '[[:space:]]', '', 'g') <> ''`. */
const hasText = (value: string | null) => (value ?? "").replace(/\s/g, "") !== "";

const isSolved = (status: HomeworkNumberStatus | null | undefined) => status === "GREEN" || status === "YELLOW";

/** A lesson of the hours with its row: the Excel file prints its title and time. */
export type HoursLessonRecord = HoursLessonInput & { row: Lesson };

export type HoursReport = {
  summary: HoursSummary;
  /** Past lessons of the current range, credited or not. */
  lessons: ClassifiedLesson<HoursLessonRecord>[];
  /** Names of the leaders the summary shows: teachers and developers. */
  leaderNames: ReadonlyMap<string, string>;
};

export type StatisticsReads = {
  /** «Занимались»: students active in the range and in the one before it (`loadStudentActivity`). */
  active(ranges: StatsRanges): Trend;
  /** Every student with his last activity and the reasons of «Требует внимания». */
  students(ranges: StatsRanges): ProgressStudentInput[];
  /** Topics in the bank's order. */
  topics(): ProgressTopic[];
  /** Marks and time of work per (student, topic). */
  topicFacts(): StudentTopicFacts[];
  /** The highest solved level per (student, topic) at the moment `at`. */
  levelsAt(at: Date): LevelSnapshot;
  /** The snapshots at the bounds of both ranges; a bound that is «now» needs none. */
  levelSnapshots(ranges: StatsRanges): LevelSnapshots;
  hoursReport(ranges: StatsRanges): HoursReport;
  /** «Работа учителей» of the current range, unsorted. */
  teacherWork(range: TimeRange): TeacherStatsRow[];
  /** AI usage of the range (no `ai.*` rows: refusals and failed selections are not runs). */
  aiUsage(range: TimeRange): ReturnType<typeof summarizeAiUsage>;
  bank(): { total: number; withCondition: number; withAnswer: number };
};

/** The reads at one moment: `now` is taken once, so the blocks of a page never disagree. */
export function readStatistics(ctx: Pick<MockContext, "store" | "q">, now: Date): StatisticsReads {
  const { store, q } = ctx;
  const nowMs = now.getTime();

  /** Marks except a lesson's auto-close, homework checks and photos, lesson submissions, PRESENT / LATE by the lesson's start. */
  const studentActivity = (ranges: StatsRanges) => {
    const { current, previous } = ranges;
    const since = Math.min(previous.from.getTime(), nowMs - RISK_GONE_DAYS * DAY_MS);
    const activity = new Map<string, { lastAt: number; inCurrent: boolean; inPrevious: boolean }>();
    const touch = (studentId: string | undefined, at: number) => {
      if (!studentId || !within(at, since, nowMs)) return;
      const entry = activity.get(studentId) ?? { lastAt: at, inCurrent: false, inPrevious: false };
      entry.lastAt = Math.max(entry.lastAt, at);
      entry.inCurrent ||= inRange(new Date(at), current);
      entry.inPrevious ||= inRange(new Date(at), previous);
      activity.set(studentId, entry);
    };
    for (const event of store.progressEvents.all()) {
      if (event.source !== "lesson_end") touch(event.studentId, toMs(event.createdAt));
    }
    const ownerOf = (assignmentId: string) => store.homeworks.get(assignmentId)?.studentId;
    for (const check of store.homeworkChecks.all()) touch(ownerOf(check.assignmentId), toMs(check.createdAt));
    for (const photo of store.homeworkPhotos.all()) touch(ownerOf(photo.assignmentId), toMs(photo.createdAt));
    for (const submission of store.submissions.all()) {
      const item = store.lessonItems.get(submission.itemId);
      touch(store.participants.get(item?.participantId)?.studentId, toMs(submission.submittedAt));
    }
    for (const participant of store.participants.all()) {
      if (participant.attendance !== "PRESENT" && participant.attendance !== "LATE") continue;
      touch(participant.studentId, toMs(store.lessons.get(participant.lessonId)?.startsAt));
    }
    return activity;
  };

  /** Homework with a deadline of the last 30 days that is over and not all numbers solved. */
  const overdueByStudent = () => {
    const result = new Map<string, Date[]>();
    for (const assignment of store.homeworks.all()) {
      if (!within(toMs(assignment.deadlineAt), nowMs - RISK_OVERDUE_WINDOW_DAYS * DAY_MS, nowMs)) continue;
      const links = store.homeworkNumbers.by("assignmentId", assignment.id);
      const solved = links.filter((link) => isSolved(q.status(assignment.studentId, link.homeworkNumberId)?.status)).length;
      if (links.length > 0 && solved < links.length) {
        const list = result.get(assignment.studentId) ?? [];
        list.push(new Date(assignment.deadlineAt as string));
        result.set(assignment.studentId, list);
      }
    }
    return result;
  };

  /** Marks of the last 14 days. */
  const recentByStudent = () => {
    const result = new Map<string, { marked: number; red: number }>();
    for (const row of store.statuses.all()) {
      if (row.status === null || !within(toMs(row.statusChangedAt), nowMs - RISK_RED_WINDOW_DAYS * DAY_MS, nowMs + 1)) continue;
      const entry = result.get(row.studentId) ?? { marked: 0, red: 0 };
      entry.marked += 1;
      entry.red += row.status === "RED" ? 1 : 0;
      result.set(row.studentId, entry);
    }
    return result;
  };

  const students = () => store.users.by("role", "STUDENT");
  const teachers = () => store.users.by("role", "TEACHER").map((user) => ({ id: user.id, name: user.name }));

  /** The third digit of a six-digit code, 1–3; another digit is not a level («уровень 5 из 3»). */
  const levelOf = (homeworkNumberId: string): number | null => {
    const level = numberLevel(store.numbers.get(homeworkNumberId)?.number ?? "");
    return level !== null && level <= MAX_NUMBER_LEVEL ? level : null;
  };
  const maxLevel = (left: number | null, right: number | null) => (left === null ? right : right === null ? left : Math.max(left, right));

  const levelsAt = (at: Date): LevelSnapshot => {
    const atMs = at.getTime();
    const pair = (studentId: string, numberId: string) => `${studentId}:${numberId}`;
    // «Was» of the first event at or after `at`: the status the pair had then. Equal instants — the order of writing.
    const changedAfter = new Map<string, { studentId: string; numberId: string; at: number; status: HomeworkNumberStatus | null }>();
    for (const event of store.progressEvents.all()) {
      const time = toMs(event.createdAt);
      if (!within(time, atMs, nowMs + 1)) continue;
      const key = pair(event.studentId, event.homeworkNumberId);
      const known = changedAfter.get(key);
      if (!known || time < known.at) {
        changedAfter.set(key, { studentId: event.studentId, numberId: event.homeworkNumberId, at: time, status: event.previousStatus });
      }
    }
    const levels = new Map<string, number>();
    const add = (studentId: string, numberId: string) => {
      const topicId = store.numbers.get(numberId)?.topicId;
      const level = levelOf(numberId);
      if (!topicId || level === null) return;
      const key = snapshotKey(studentId, topicId);
      levels.set(key, Math.max(levels.get(key) ?? 0, level));
    };
    for (const row of store.statuses.all()) {
      if (isSolved(row.status) && toMs(row.statusChangedAt ?? row.updatedAt) < atMs && !changedAfter.has(pair(row.studentId, row.homeworkNumberId))) {
        add(row.studentId, row.homeworkNumberId);
      }
    }
    for (const change of changedAfter.values()) if (isSolved(change.status)) add(change.studentId, change.numberId);
    return levels;
  };

  /** `teacherMarkedHomework`: homeworks where a teacher himself marked a number after the issue, per teacher. */
  const checkedByTeacher = (range: TimeRange) => {
    const pairs = new Map<string, Set<string>>();
    for (const event of store.progressEvents.all()) {
      const at = toMs(event.createdAt);
      if (event.source !== "teacher" || !event.actorId || at >= nowMs || !inRange(new Date(at), range)) continue;
      for (const link of store.homeworkNumbers.by("homeworkNumberId", event.homeworkNumberId)) {
        const assignment: HomeworkAssignment | undefined = store.homeworks.get(link.assignmentId);
        if (!assignment || assignment.studentId !== event.studentId || at < toMs(assignment.createdAt)) continue;
        const set = pairs.get(event.actorId) ?? new Set<string>();
        set.add(assignment.id);
        pairs.set(event.actorId, set);
      }
    }
    return new Map([...pairs].map(([teacherId, set]) => [teacherId, set.size]));
  };

  return {
    active(ranges) {
      const studentIds = new Set(students().map((student) => student.id));
      const rows = [...studentActivity(ranges)].filter(([studentId]) => studentIds.has(studentId)).map(([, entry]) => entry);
      return trendOf(rows.filter((entry) => entry.inCurrent).length, rows.filter((entry) => entry.inPrevious).length);
    },

    students(ranges) {
      const activity = studentActivity(ranges);
      const overdue = overdueByStudent();
      const recent = recentByStudent();
      const goneSince = nowMs - RISK_GONE_DAYS * DAY_MS;
      return students().map((student) => {
        const lastAt = activity.get(student.id)?.lastAt;
        const lastActiveAt = lastAt === undefined ? null : new Date(lastAt);
        const createdAt = new Date(student.createdAt);
        return {
          id: student.id,
          name: student.name,
          createdAt,
          lastActiveAt,
          attention: riskReasons(
            {
              id: student.id,
              name: student.name,
              createdAt,
              // The window may be longer than 60 days (a far previous period): «gone» is counted by 60 days all the same.
              lastActiveAt: lastAt !== undefined && lastAt >= goneSince ? lastActiveAt : null,
              overdueDeadlines: overdue.get(student.id) ?? [],
              recentMarked: recent.get(student.id)?.marked ?? 0,
              recentRed: recent.get(student.id)?.red ?? 0,
            },
            now,
          ),
        };
      });
    },

    topics() {
      return q.topicsOrdered().map((topic, index) => ({
        id: topic.id,
        title: topic.title,
        order: index,
        numberCount: store.numbers.by("topicId", topic.id).length,
      }));
    },

    topicFacts() {
      const facts = new Map<string, StudentTopicFacts>();
      const factsOf = (studentId: string, numberId: string) => {
        const topicId = store.numbers.get(numberId)?.topicId;
        if (!topicId) return null;
        const key = snapshotKey(studentId, topicId);
        const entry = facts.get(key) ?? { studentId, topicId, green: 0, yellow: 0, red: 0, level: null, firstAt: null, lastAt: null };
        facts.set(key, entry);
        return entry;
      };
      const seen = (entry: StudentTopicFacts, at: number) => {
        if (entry.firstAt === null || at < entry.firstAt.getTime()) entry.firstAt = new Date(at);
        if (entry.lastAt === null || at > entry.lastAt.getTime()) entry.lastAt = new Date(at);
      };
      for (const row of store.statuses.all()) {
        const at = toMs(row.statusChangedAt ?? row.updatedAt);
        if (row.status === null || !(at <= nowMs)) continue;
        const entry = factsOf(row.studentId, row.homeworkNumberId);
        if (!entry) continue;
        if (row.status === "GREEN") entry.green += 1;
        else if (row.status === "YELLOW") entry.yellow += 1;
        else entry.red += 1;
        if (isSolved(row.status)) entry.level = maxLevel(entry.level, levelOf(row.homeworkNumberId));
        seen(entry, at);
      }
      for (const event of store.progressEvents.all()) {
        const at = toMs(event.createdAt);
        // «no_status»: a number of a lesson the student did not get to — not work on the topic.
        if (event.decision === "no_status" || !(at <= nowMs)) continue;
        const entry = factsOf(event.studentId, event.homeworkNumberId);
        if (entry) seen(entry, at);
      }
      return [...facts.values()];
    },

    levelsAt,

    levelSnapshots(ranges) {
      const at = (value: Date) => (value.getTime() >= nowMs ? null : levelsAt(value));
      return {
        currentFrom: at(ranges.current.from) ?? new Map(),
        currentTo: at(ranges.current.to),
        previousFrom: at(ranges.previous.from) ?? new Map(),
        previousTo: at(ranges.previous.to),
      };
    },

    hoursReport(ranges) {
      // Up to the end of the current range: for a running one it is «now» (a running lesson gets into «сейчас идёт»).
      const from = Math.min(ranges.previous.from.getTime(), ranges.current.from.getTime());
      const to = ranges.current.to.getTime();
      const lessons = store.lessons
        .all()
        .filter((lesson) => lesson.kind === "LESSON" && within(toMs(lesson.startsAt ?? lesson.finishedAt), from, to))
        .map((lesson): HoursLessonRecord => {
          const marks: AttendanceStatus[] = store.participants.by("lessonId", lesson.id).map((participant) => participant.attendance);
          return {
            id: lesson.id,
            teacherId: lesson.teacherId,
            coTeacherIds: q.coTeacherIds(lesson.id),
            isOpen: lesson.isOpen,
            startsAt: toDate(lesson.startsAt),
            durationMinutes: lesson.durationMinutes,
            status: lesson.status,
            finishedAt: toDate(lesson.finishedAt),
            // The marks of students deleted later stay: the lesson was held, the hours do not change (C9).
            attendance: [...marks, ...lesson.goneAttendance],
            row: lesson,
          };
        });
      const teacherList = teachers();
      const teacherIds = new Set(teacherList.map((teacher) => teacher.id));
      // Led by a developer, not a teacher: a row of his own, marked.
      const otherLeaders = new Map<string, string>();
      for (const id of lessons.flatMap((lesson) => [lesson.teacherId, ...lesson.coTeacherIds])) {
        const user = id && !teacherIds.has(id) ? store.users.get(id) : undefined;
        if (user?.role === "DEVELOPER") otherLeaders.set(user.id, user.name);
      }
      return {
        summary: summarizeTeacherHours({ lessons, ranges, teachers: teacherList, otherLeaders, now: nowMs }),
        lessons: classifyLessons(lessons, ranges.current, nowMs),
        leaderNames: new Map([...teacherList.map((teacher) => [teacher.id, teacher.name] as const), ...otherLeaders]),
      };
    },

    teacherWork(range) {
      const rows = teachers();
      const teacherIds = new Set(rows.map((teacher) => teacher.id));
      const from = range.from.getTime();
      const to = Math.min(range.to.getTime(), nowMs);
      const count = (map: Map<string, number>, id: string) => map.set(id, (map.get(id) ?? 0) + 1);
      const past = (value: IsoDateTime) => {
        const at = toMs(value);
        return at <= nowMs ? new Date(at) : null;
      };

      const issued = new Map<string, number>();
      const calls = new Map<string, number>();
      // The last action: a journal row as the actor, a sign-in, a homework issued, a parent call.
      const activity: { teacherId: string | null; at: Date | null }[] = [];
      for (const assignment of store.homeworks.all()) {
        if (!assignment.issuedById || !teacherIds.has(assignment.issuedById)) continue;
        if (within(toMs(assignment.createdAt), from, to)) count(issued, assignment.issuedById);
        activity.push({ teacherId: assignment.issuedById, at: past(assignment.createdAt) });
      }
      for (const call of store.parentCalls.all()) {
        if (!call.teacherId || !teacherIds.has(call.teacherId)) continue;
        if (within(toMs(call.calledAt), from, to)) count(calls, call.teacherId);
        activity.push({ teacherId: call.teacherId, at: past(call.calledAt) });
      }
      for (const row of store.auditLogs.all()) {
        if (row.actorId && teacherIds.has(row.actorId)) activity.push({ teacherId: row.actorId, at: past(row.createdAt) });
      }
      for (const teacherId of teacherIds) {
        for (const session of store.sessions.by("userId", teacherId)) activity.push({ teacherId, at: past(session.createdAt) });
      }

      // Favourites ∪ students of the lessons he leads, from the period's start to a week ahead.
      const lessonsUntil = Math.max(range.to.getTime(), nowMs) + UPCOMING_LESSON_DAYS * DAY_MS;
      const studentPairs: { teacherId: string; studentId: string }[] = [];
      for (const favorite of store.favorites.all()) {
        if (teacherIds.has(favorite.teacherId)) studentPairs.push({ teacherId: favorite.teacherId, studentId: favorite.studentId });
      }
      for (const lesson of store.lessons.all()) {
        if (lesson.kind !== "LESSON" || !within(toMs(lesson.startsAt), from, lessonsUntil)) continue;
        for (const participant of store.participants.by("lessonId", lesson.id)) {
          for (const teacherId of q.leaderIds(lesson)) studentPairs.push({ teacherId, studentId: participant.studentId });
        }
      }

      return buildTeacherRows({ teachers: rows, homeworkIssued: issued, homeworkChecked: checkedByTeacher(range), calls, studentPairs, activity });
    },

    aiUsage(range) {
      const groups = new Map<string, AiUsageRow>();
      const to = Math.min(range.to.getTime(), nowMs);
      const isRun = (row: AuditLog) =>
        row.category === "AI" && !row.action.startsWith(AI_NON_RUN_ACTION_PREFIX) && within(toMs(row.createdAt), range.from.getTime(), to);
      for (const row of store.auditLogs.all()) {
        if (!isRun(row)) continue;
        const key = `${row.action}|${row.outcome}`;
        const group = groups.get(key) ?? { action: row.action, outcome: row.outcome, count: 0, costRub: 0 };
        group.count += 1;
        group.costRub += Number(row.costRub ?? 0) || 0;
        groups.set(key, group);
      }
      return summarizeAiUsage([...groups.values()]);
    },

    bank() {
      const numbers = store.numbers.all();
      return {
        total: numbers.length,
        withCondition: numbers.filter((row) => hasText(row.conditionLatex)).length,
        withAnswer: numbers.filter((row) => hasText(row.answerLatex)).length,
      };
    },
  };
}
