/**
 * Mock member `stats` — the developer's statistics, third version (95-sync-developer §3.3.1; 96 R32): the page, the list of
 * students and the Excel file of the teachers' hours. Role D on every method (a TEACHER → `403 developerRightsRequired`).
 * The reads are `../rules/statistics.ts`, the rules — the ported `src/domain` files of the site.
 */
import type { StatisticsApi } from "@/api/client";
import type { RiskReason as RiskReasonDto, StatsRange, StatsStudentRow, StatsTopicRow, StatsTopicStep } from "@/api/types";
import { formatInZone } from "@/domain/dates";
import { DAY_MS } from "@/domain/moscow-time";
import { parseTeacherSort, sortTeacherRows, type RiskReason } from "@/domain/platform-statistics";
import { SITE_HOST } from "@/domain/site-host";
import {
  dayKeyOf,
  formatDayRange,
  parseStatsSelection,
  rangeLastMoment,
  statsRanges,
  type StatsRanges,
  type TimeRange,
} from "@/domain/stats-period";
import { lessonMoment, presentCount } from "@/domain/teacher-hours";
import { buildHoursLessonsSheet, buildHoursSummarySheet, type HoursExportLesson } from "@/domain/teacher-hours-export";
import { DEVICE_ZONE, zonedDayNumber } from "@/domain/time-zone";
import {
  ATTENTION_PREVIEW,
  JOURNEY_PAGE,
  attentionJourneys,
  parseJourneyShow,
  searchJourneys,
  summarizeTopicProgress,
  topicJourneys,
  type StudentJourney,
  type TopicStep,
} from "@/domain/topic-progress";
import { XLSX_CONTENT_TYPE, buildXlsx, encodeBase64, excelDaySerial } from "@/domain/xlsx";
import { format } from "@/lib/i18n/format";

import type { MockContext } from "../context";
import { readStatistics, type StatisticsReads } from "../rules/statistics";
import { AUDIT_RETENTION_DAYS } from "./developer";

const iso = (date: Date): string => date.toISOString();
const isoOrNull = (date: Date | null): string | null => (date ? date.toISOString() : null);
const rangeDto = (range: TimeRange): StatsRange => ({ from: iso(range.from), to: iso(range.to) });

function reasonDto(reason: RiskReason): RiskReasonDto {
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

/** The step without what the site computes and never shows (`startedInPeriod`, `levelUp`, the bank's order). */
const stepDto = (step: TopicStep): StatsTopicStep => ({
  topicId: step.topicId,
  title: step.title,
  numberCount: step.numberCount,
  green: step.green,
  yellow: step.yellow,
  red: step.red,
  level: step.level,
  firstAt: isoOrNull(step.firstAt),
  lastAt: isoOrNull(step.lastAt),
  trouble: step.trouble,
  isCurrent: step.isCurrent,
});

const studentDto = (journey: StudentJourney): StatsStudentRow => ({
  id: journey.id,
  name: journey.name,
  lastActiveAt: isoOrNull(journey.lastActiveAt),
  attention: journey.attention.map(reasonDto),
  steps: journey.steps.map(stepDto),
});

export function createStats(ctx: MockContext): StatisticsApi {
  const { auth, limits } = ctx;

  const progressOf = (reads: StatisticsReads, ranges: StatsRanges, now: Date) =>
    summarizeTopicProgress({
      students: reads.students(ranges),
      facts: reads.topicFacts(),
      topics: reads.topics(),
      ranges,
      snapshots: reads.levelSnapshots(ranges),
      now,
    });

  return {
    async getPlatformStatistics(query) {
      auth.requireDeveloper();
      const now = ctx.nowDate();
      const selection = parseStatsSelection({ period: query?.period, from: query?.from, to: query?.to }, now);
      const sort = parseTeacherSort(query?.sort);
      const ranges = statsRanges(selection, now);
      const reads = readStatistics(ctx, now);
      const progress = progressOf(reads, ranges, now);
      const attention = attentionJourneys(progress.journeys, now);

      return {
        now: iso(now),
        selection,
        sort,
        ranges: { current: rangeDto(ranges.current), previous: rangeDto(ranges.previous), running: ranges.running },
        hours: reads.hoursReport(ranges).summary,
        progress: {
          studentsTotal: progress.journeys.length,
          active: reads.active(ranges),
          startedTopic: progress.startedTopic,
          leveledUp: progress.leveledUp,
          topics: progress.topics,
          attention: { rows: attention.slice(0, ATTENTION_PREVIEW).map(studentDto), total: attention.length },
        },
        work: {
          rows: sortTeacherRows(reads.teacherWork(ranges.current), sort).map((row) => ({ ...row, lastActiveAt: isoOrNull(row.lastActiveAt) })),
        },
        footer: {
          ai: reads.aiUsage(ranges.current),
          // The journal keeps the AI spend for a limited time: «не вызывался» about an older stretch would be untrue.
          aiExpiredDays: ranges.current.from.getTime() < now.getTime() - AUDIT_RETENTION_DAYS * DAY_MS ? AUDIT_RETENTION_DAYS : null,
          bank: reads.bank(),
        },
      };
    },

    async listStatisticsStudents(query) {
      auth.requireDeveloper();
      const now = ctx.nowDate();
      // The period does not matter to the list: only marks, activity and reasons are shown.
      const ranges = statsRanges({ preset: "month" }, now);
      const progress = progressOf(readStatistics(ctx, now), ranges, now);
      const search = (query?.q ?? "").trim();
      const topic: StatsTopicRow | undefined = search ? undefined : progress.topics.find((row) => row.topicId === query?.topic);
      const rows = search
        ? searchJourneys(progress.journeys, search)
        : topic
          ? topicJourneys(progress.journeys, topic.topicId)
          : attentionJourneys(progress.journeys, now);
      const show = parseJourneyShow(query?.show);
      // At the ceiling (1000 rows) the next portion would be this one again.
      const next = parseJourneyShow(show + JOURNEY_PAGE);

      return {
        mode: search ? "search" : topic ? "topic" : "attention",
        query: search,
        topic: topic ?? null,
        rows: rows.slice(0, show).map(studentDto),
        total: rows.length,
        show,
        nextShow: rows.length > show && next > show ? next : null,
      };
    },

    async exportTeacherHours(query) {
      auth.requireDeveloper();
      limits.enforce("statistics-hours-export");
      const now = ctx.nowDate();
      const locale = ctx.locale();
      const texts = ctx.dict().planner.statistics.hours.export;
      const ranges = statsRanges(parseStatsSelection({ period: query?.period, from: query?.from, to: query?.to }, now), now);
      const { current } = ranges;
      const report = readStatistics(ctx, now).hoursReport(ranges);
      const rangeLabel = formatDayRange(current, "longYear", locale);

      const lessons = report.lessons.map(({ lesson, format: lessonFormat, credit, minutes, leaderIds }): HoursExportLesson => {
        const moment = lessonMoment(lesson);
        return {
          id: lesson.id,
          date: moment ? excelDaySerial(zonedDayNumber(moment, DEVICE_ZONE)) : null,
          time: lesson.startsAt ? (formatInZone(lesson.startsAt, "time", locale, DEVICE_ZONE) ?? "") : "",
          title: ctx.titles.lesson(lesson.row),
          url: `https://${SITE_HOST}/developer/lessons/${lesson.id}`,
          format: lessonFormat,
          credit,
          minutes,
          enrolled: lesson.attendance.length,
          present: presentCount(lesson.attendance),
          leaders: leaderIds.flatMap((id) => {
            const name = report.leaderNames.get(id);
            return name ? [{ id, name }] : [];
          }),
        };
      });

      const workbook = buildXlsx([
        buildHoursSummarySheet({ summary: report.summary, rangeLabel, texts }),
        buildHoursLessonsSheet({ lessons, rangeLabel, texts }),
      ]);
      return {
        uri: `data:${XLSX_CONTENT_TYPE};base64,${encodeBase64(workbook)}`,
        fileName: `${format(texts.fileName, { from: dayKeyOf(current.from), to: dayKeyOf(rangeLastMoment(current)) })}.xlsx`,
      };
    },
  };
}
