/**
 * Mock member `stats` — statistics, a page of the developer panel (docs/spec/93-sync-developer.md C1, §3.3.1;
 * 94 R23). One method since the December sync: `getPlatformStatistics` (pulse, teachers, students at risk,
 * footer; period «Эта неделя / 30 дней»). Role D (a TEACHER → `403 developerRightsRequired`).
 *
 * The reads mirror the site's `lib/platform-statistics-data.ts` (a handful of aggregate queries over the whole
 * platform) over the store; the rules are the ported `src/domain/platform-statistics.ts`. Every event source is
 * bounded by "now" like the site's queries (`< now`), so a fixture row dated after the mock clock is not counted.
 */
import type {
  AuditLog,
  HomeworkAssignment,
  Lesson,
  PlatformStatisticsQuery,
  PlatformStatisticsResponse,
  RiskReason as RiskReasonDto,
  StatsRange,
  StatsTrend,
} from "@/api/types";
import type { StatisticsApi } from "@/api/client";
import { AI_NON_RUN_ACTION_PREFIX, summarizeAiUsage, type AiUsageRow } from "@/domain/developer-stats";
import { DAY_MS } from "@/domain/moscow-time";
import {
  RISK_GONE_DAYS,
  RISK_OVERDUE_WINDOW_DAYS,
  RISK_RED_WINDOW_DAYS,
  buildRiskList,
  buildTeacherRows,
  inRange,
  parseStatsPeriod,
  parseTeacherSort,
  sortTeacherRows,
  statsRanges,
  summarizeHeldLessons,
  trendOf,
  type RiskReason,
  type StatsLessonInput,
  type TimeRange,
  type Trend,
} from "@/domain/platform-statistics";
import { UPCOMING_LESSON_DAYS } from "@/domain/student-list";

import type { MockContext } from "../context";

const toMs = (iso: string | null | undefined): number => (iso ? Date.parse(iso) : Number.NaN);
const toDate = (iso: string | null | undefined): Date | null => (iso ? new Date(iso) : null);
const iso = (date: Date): string => date.toISOString();
const isoOrNull = (date: Date | null): string | null => (date ? date.toISOString() : null);

/** `[from, to)` on epoch ms; a missing or unparsable instant is outside. */
const within = (value: number, from: number, to: number) => Number.isFinite(value) && value >= from && value < to;

const rangeDto = (range: TimeRange): StatsRange => ({ from: iso(range.from), to: iso(range.to) });
const trendDto = (trend: Trend): StatsTrend => ({ ...trend });

/** The site's `regexp_replace(coalesce(x, ''), '[[:space:]]', '', 'g') <> ''`. */
const hasText = (value: string | null) => (value ?? "").replace(/\s/g, "") !== "";

function riskReasonDto(reason: RiskReason): RiskReasonDto {
  switch (reason.kind) {
    case "overdue":
      return { kind: "overdue", count: reason.count, oldestDeadline: iso(reason.oldestDeadline) };
    case "notSolved":
      return { kind: "notSolved", red: reason.red, marked: reason.marked };
    case "inactive":
      return { kind: "inactive", since: isoOrNull(reason.since) };
    default:
      return { kind: "neverStarted", createdAt: iso(reason.createdAt) };
  }
}

/** A homework counted once per range: the site's `COUNT(DISTINCT assignmentId) FILTER (WHERE at ∈ range)`. */
function countDistinct(rows: readonly { assignmentId: string; at: number }[], range: TimeRange): number {
  const from = range.from.getTime();
  const to = range.to.getTime();
  return new Set(rows.filter((row) => within(row.at, from, to)).map((row) => row.assignmentId)).size;
}

export function createStats(ctx: MockContext): StatisticsApi {
  const { auth, store } = ctx;

  return {
    async getPlatformStatistics(query?: PlatformStatisticsQuery): Promise<PlatformStatisticsResponse> {
      auth.requireDeveloper();
      const period = parseStatsPeriod(query?.period);
      const sort = parseTeacherSort(query?.sort);
      const now = ctx.nowDate();
      const nowMs = now.getTime();
      const ranges = statsRanges(period, now);
      const { current, previous } = ranges;
      const currentFrom = current.from.getTime();
      const previousFrom = previous.from.getTime();
      const activitySince = Math.min(previousFrom, nowMs - RISK_GONE_DAYS * DAY_MS);
      const lessonStudentsUntil = nowMs + UPCOMING_LESSON_DAYS * DAY_MS;

      const teachers = store.users.by("role", "TEACHER").map((user) => ({ id: user.id, name: user.name }));
      const teacherIds = teachers.map((teacher) => teacher.id);
      const teacherSet = new Set(teacherIds);
      const students = store.users.by("role", "STUDENT");
      const homeworkById = new Map<string, HomeworkAssignment>(store.homeworks.all().map((row) => [row.id, row]));

      // ── Student activity (`loadStudentActivity`): progress marks except a lesson's auto-close, homework checks and
      // photos, lesson submissions, attendance PRESENT / LATE by the lesson's start; window [activitySince, now).
      const activity = new Map<string, { lastAt: number; inCurrent: boolean; inPrevious: boolean }>();
      const touch = (studentId: string | undefined, at: number) => {
        if (!studentId || !within(at, activitySince, nowMs)) return;
        const entry = activity.get(studentId) ?? { lastAt: at, inCurrent: false, inPrevious: false };
        entry.lastAt = Math.max(entry.lastAt, at);
        entry.inCurrent ||= inRange(new Date(at), current);
        entry.inPrevious ||= inRange(new Date(at), previous);
        activity.set(studentId, entry);
      };
      for (const event of store.progressEvents.all()) {
        if (event.source !== "lesson_end") touch(event.studentId, toMs(event.createdAt));
      }
      for (const check of store.homeworkChecks.all()) touch(homeworkById.get(check.assignmentId)?.studentId, toMs(check.createdAt));
      for (const photo of store.homeworkPhotos.all()) touch(homeworkById.get(photo.assignmentId)?.studentId, toMs(photo.createdAt));
      for (const submission of store.submissions.all()) {
        const item = store.lessonItems.get(submission.itemId);
        touch(store.participants.get(item?.participantId)?.studentId, toMs(submission.submittedAt));
      }
      for (const participant of store.participants.all()) {
        if (participant.attendance !== "PRESENT" && participant.attendance !== "LATE") continue;
        touch(participant.studentId, toMs(store.lessons.get(participant.lessonId)?.startsAt));
      }

      const studentIds = new Set(students.map((student) => student.id));
      let activeCurrent = 0;
      let activePrevious = 0;
      let active30 = 0;
      for (const [studentId, entry] of activity) {
        if (!studentIds.has(studentId)) continue;
        if (entry.inCurrent) activeCurrent += 1;
        if (entry.inPrevious) activePrevious += 1;
        if (entry.lastAt >= nowMs - 30 * DAY_MS) active30 += 1;
      }

      // ── Homework sent (a check or a photo) and checked (a DONE check, or a teacher's own mark on one of its numbers
      // after the issue) over [previous.from, now).
      const sentRows: { assignmentId: string; at: number }[] = [];
      for (const check of store.homeworkChecks.all()) sentRows.push({ assignmentId: check.assignmentId, at: toMs(check.createdAt) });
      for (const photo of store.homeworkPhotos.all()) sentRows.push({ assignmentId: photo.assignmentId, at: toMs(photo.createdAt) });

      /** `teacherMarkedHomework(range)`: (actor, assignment, at) of every teacher-source mark after the issue. */
      const teacherMarked = (from: number, to: number) => {
        const rows: { actorId: string | null; assignmentId: string; at: number }[] = [];
        for (const event of store.progressEvents.all()) {
          const at = toMs(event.createdAt);
          if (event.source !== "teacher" || !within(at, from, to)) continue;
          for (const link of store.homeworkNumbers.by("homeworkNumberId", event.homeworkNumberId)) {
            const assignment = homeworkById.get(link.assignmentId);
            if (assignment && assignment.studentId === event.studentId && at >= toMs(assignment.createdAt)) {
              rows.push({ actorId: event.actorId, assignmentId: assignment.id, at });
            }
          }
        }
        return rows;
      };
      const checkedRows: { assignmentId: string; at: number }[] = [];
      for (const check of store.homeworkChecks.all()) {
        if (check.status === "DONE") checkedRows.push({ assignmentId: check.assignmentId, at: toMs(check.checkedAt) });
      }
      checkedRows.push(...teacherMarked(previousFrom, nowMs));

      const checkedByTeacher = new Map<string, number>();
      {
        const pairs = new Map<string, Set<string>>();
        for (const row of teacherMarked(currentFrom, nowMs)) {
          if (!row.actorId) continue;
          const set = pairs.get(row.actorId) ?? new Set<string>();
          set.add(row.assignmentId);
          pairs.set(row.actorId, set);
        }
        for (const [actorId, set] of pairs) checkedByTeacher.set(actorId, set.size);
      }

      // ── Homework issued in the current range (by issuer) and in the previous one.
      const issuedByTeacher = new Map<string, number>();
      let issuedCurrent = 0;
      let issuedPrevious = 0;
      for (const assignment of store.homeworks.all()) {
        const at = toMs(assignment.createdAt);
        if (within(at, previousFrom, previous.to.getTime())) issuedPrevious += 1;
        if (!within(at, currentFrom, nowMs)) continue;
        issuedCurrent += 1;
        if (assignment.issuedById) issuedByTeacher.set(assignment.issuedById, (issuedByTeacher.get(assignment.issuedById) ?? 0) + 1);
      }

      // ── Lessons of both ranges (kind LESSON; by the start, or by the finish of an untimed one).
      const lessons = store.lessons.all().filter(
        (lesson) =>
          lesson.kind === "LESSON" &&
          (lesson.startsAt !== null
            ? within(toMs(lesson.startsAt), previousFrom, nowMs)
            : within(toMs(lesson.finishedAt), previousFrom, nowMs)),
      );
      const lessonInput = (lesson: Lesson): StatsLessonInput => ({
        id: lesson.id,
        teacherId: lesson.teacherId,
        coTeacherIds: ctx.q.coTeacherIds(lesson.id),
        isOpen: lesson.isOpen,
        startsAt: toDate(lesson.startsAt),
        durationMinutes: lesson.durationMinutes,
        status: lesson.status,
        finishedAt: toDate(lesson.finishedAt),
        participants: store.participants.by("lessonId", lesson.id).length,
      });
      const held = summarizeHeldLessons(lessons.map(lessonInput), ranges, teacherSet, nowMs);

      // ── Risk input: overdue homework of the last 30 days, marks of the last 14 days, the last activity.
      const overdueByStudent = new Map<string, Date[]>();
      for (const assignment of store.homeworks.all()) {
        if (!within(toMs(assignment.deadlineAt), nowMs - RISK_OVERDUE_WINDOW_DAYS * DAY_MS, nowMs)) continue;
        const links = store.homeworkNumbers.by("assignmentId", assignment.id);
        const solved = links.filter((link) => {
          const status = ctx.q.status(assignment.studentId, link.homeworkNumberId)?.status;
          return status === "GREEN" || status === "YELLOW";
        }).length;
        if (links.length > 0 && solved < links.length) {
          const list = overdueByStudent.get(assignment.studentId) ?? [];
          list.push(new Date(assignment.deadlineAt as string));
          overdueByStudent.set(assignment.studentId, list);
        }
      }
      const recentByStudent = new Map<string, { marked: number; red: number }>();
      for (const row of store.statuses.all()) {
        const at = toMs(row.statusChangedAt);
        if (row.status === null || !within(at, nowMs - RISK_RED_WINDOW_DAYS * DAY_MS, nowMs + 1)) continue;
        const entry = recentByStudent.get(row.studentId) ?? { marked: 0, red: 0 };
        entry.marked += 1;
        entry.red += row.status === "RED" ? 1 : 0;
        recentByStudent.set(row.studentId, entry);
      }
      const risk = buildRiskList(
        students.map((student) => {
          const lastAt = activity.get(student.id)?.lastAt;
          return {
            id: student.id,
            name: student.name,
            createdAt: new Date(student.createdAt),
            lastActiveAt: lastAt === undefined ? null : new Date(lastAt),
            overdueDeadlines: overdueByStudent.get(student.id) ?? [],
            recentMarked: recentByStudent.get(student.id)?.marked ?? 0,
            recentRed: recentByStudent.get(student.id)?.red ?? 0,
          };
        }),
        now,
      );

      // ── Teachers: favorites ∪ students of the lessons they lead from the period's start to a week ahead; calls of
      // the period; the last action (journal row as the actor, sign-in, homework issued, parent call).
      const studentPairs: { teacherId: string; studentId: string }[] = [];
      for (const favorite of store.favorites.all()) {
        if (teacherSet.has(favorite.teacherId)) studentPairs.push({ teacherId: favorite.teacherId, studentId: favorite.studentId });
      }
      for (const lesson of store.lessons.all()) {
        if (lesson.kind !== "LESSON" || !within(toMs(lesson.startsAt), currentFrom, lessonStudentsUntil)) continue;
        const leaders = [...(lesson.teacherId ? [lesson.teacherId] : []), ...ctx.q.coTeacherIds(lesson.id)];
        for (const participant of store.participants.by("lessonId", lesson.id)) {
          for (const teacherId of leaders) studentPairs.push({ teacherId, studentId: participant.studentId });
        }
      }
      const calls = new Map<string, number>();
      const teacherActivity: { teacherId: string | null; at: Date | null }[] = [];
      const past = (value: string | null | undefined) => {
        const at = toMs(value);
        return Number.isFinite(at) && at <= nowMs ? new Date(at) : null;
      };
      for (const call of store.parentCalls.all()) {
        if (!call.teacherId || !teacherSet.has(call.teacherId)) continue;
        if (within(toMs(call.calledAt), currentFrom, nowMs)) calls.set(call.teacherId, (calls.get(call.teacherId) ?? 0) + 1);
        teacherActivity.push({ teacherId: call.teacherId, at: past(call.calledAt) });
      }
      for (const row of store.auditLogs.all()) {
        if (row.actorId && teacherSet.has(row.actorId)) teacherActivity.push({ teacherId: row.actorId, at: past(row.createdAt) });
      }
      for (const teacherId of teacherIds) {
        for (const session of store.sessions.by("userId", teacherId)) teacherActivity.push({ teacherId, at: past(session.createdAt) });
        for (const assignment of store.homeworks.by("issuedById", teacherId)) teacherActivity.push({ teacherId, at: past(assignment.createdAt) });
      }
      const teacherRows = sortTeacherRows(
        buildTeacherRows({
          teachers,
          lessonsHeld: held.byLeader,
          homeworkIssued: issuedByTeacher,
          homeworkChecked: checkedByTeacher,
          calls,
          studentPairs,
          activity: teacherActivity,
        }),
        sort,
      );

      // ── Footer: AI usage since the period's start (no `ai.*` rows: refusals and failed selections are not runs),
      // and the bank in one line.
      const aiGroups = new Map<string, AiUsageRow>();
      const isAiRun = (row: AuditLog) =>
        row.category === "AI" && !row.action.startsWith(AI_NON_RUN_ACTION_PREFIX) && within(toMs(row.createdAt), currentFrom, nowMs);
      for (const row of store.auditLogs.all()) {
        if (!isAiRun(row)) continue;
        const key = `${row.action}|${row.outcome}`;
        const group = aiGroups.get(key) ?? { action: row.action, outcome: row.outcome, count: 0, costRub: 0 };
        group.count += 1;
        group.costRub += Number(row.costRub ?? 0) || 0;
        aiGroups.set(key, group);
      }
      const numbers = store.numbers.all();

      return {
        period,
        sort,
        ranges: { current: rangeDto(current), previous: rangeDto(previous) },
        pulse: {
          students: students.length,
          active: trendDto(trendOf(activeCurrent, activePrevious)),
          active30,
          homeworkSent: trendDto(trendOf(countDistinct(sentRows, current), countDistinct(sentRows, previous))),
          homeworkChecked: trendDto(trendOf(countDistinct(checkedRows, current), countDistinct(checkedRows, previous))),
          homeworkIssued: trendDto(trendOf(issuedCurrent, issuedPrevious)),
          lessonsHeld: trendDto(trendOf(held.current, held.previous)),
          lessonsHeldOpen: held.currentOpen,
          lessonsLive: held.live,
          // The page links each live lesson to its board; the title is rendered for the viewer (94 R1).
          liveLessons: lessons
            .filter((lesson) => held.liveLessonIds.includes(lesson.id))
            .map((lesson) => ({ id: lesson.id, title: ctx.titles.lesson(lesson), startsAt: lesson.startsAt })),
        },
        teachers: {
          rows: teacherRows.map((row) => ({ ...row, lastActiveAt: isoOrNull(row.lastActiveAt) })),
          lessonsWithoutTeacher: held.withoutTeacher,
          liveLeaderIds: [...held.liveLeaders],
        },
        risk: {
          rows: risk.rows.map((row) => ({ ...row, reasons: row.reasons.map(riskReasonDto) })),
          total: risk.total,
          gone: risk.gone,
          newcomers: risk.newcomers.map((row) => ({ ...row, createdAt: iso(row.createdAt) })),
          newcomersTotal: risk.newcomersTotal,
        },
        footer: {
          ai: summarizeAiUsage([...aiGroups.values()]),
          bank: {
            total: numbers.length,
            withCondition: numbers.filter((row) => hasText(row.conditionLatex)).length,
            withAnswer: numbers.filter((row) => hasText(row.answerLatex)).length,
          },
        },
      };
    },
  };
}
