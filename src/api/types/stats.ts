/**
 * Developer statistics, third version (owner 21.12.2026): teacher hours with an Excel file → progress by topic →
 * teacher work → one line of AI and bank. Member `stats` (96 R32); the screens live inside the developer panel
 * (`/developer/panel/statistics`, `/developer/panel/statistics/students`).
 * Source: docs/spec/95-sync-developer.md §3.1.1 (site `lib/{stats-period,teacher-hours,topic-progress,
 * platform-statistics}.ts` and their `-data` files).
 *
 * DTO instants are ISO strings; the domain ports keep the site's `Date` signatures and the screen converts.
 */
import type { IsoDateTime } from "./primitives";

// ───────────────────────────── period and sort ─────────────────────────────

export const STATS_PRESETS = ["week", "prev-week", "month", "prev-month", "custom"] as const;
export type StatsPreset = (typeof STATS_PRESETS)[number];
/** The period of the page; `from` / `to` — Moscow days «2026-12-01», inclusive, only with "custom". */
export type StatsPeriodQuery = { period?: StatsPreset; from?: string; to?: string };
/** The normalised period (`parseStatsSelection`). */
export type StatsSelection =
  | { preset: Exclude<StatsPreset, "custom"> }
  | { preset: "custom"; from: string; to: string };

/** Sort of the teachers' work; the main number is the homework issued. */
export const TEACHER_SORTS = ["homework", "checked", "calls", "students", "active"] as const;
export type TeacherSort = (typeof TEACHER_SORTS)[number];

/** Query of `GET /developer/statistics`; unknown values fall back to month / homework. */
export type PlatformStatisticsQuery = StatsPeriodQuery & { sort?: TeacherSort };

/** Half-open [from, to). */
export type StatsRange = { from: IsoDateTime; to: IsoDateTime };
/** `trendOf(current, previous)`. */
export type StatsTrend = { current: number; previous: number; delta: number; direction: "up" | "down" | "same" };

// ───────────────────────────── «Часы занятий» ─────────────────────────────

export type HoursBucket = { minutes: number; lessons: number };
export type HoursTotals = { group: HoursBucket; individual: HoursBucket; all: HoursBucket };
export type TeacherHoursRow = {
  id: string;
  name: string;
  /** Led by a developer, not a teacher: the row is marked. */
  isDeveloper: boolean;
  group: HoursBucket;
  individual: HoursBucket;
  total: HoursBucket;
};
export type TeacherHoursSummary = {
  /** Leaders with credited lessons, more minutes first. */
  rows: TeacherHoursRow[];
  idleTeachers: { id: string; name: string }[];
  /** Every lesson once, however many leaders it has. */
  total: HoursTotals;
  previous: HoursTotals;
  withoutLeader: HoursBucket;
  notCredited: { absent: HoursBucket; unmarked: HoursBucket; empty: HoursBucket };
  /** Running now with students: credited after the end. */
  live: number;
};

// ───────────────────────────── «Прогресс учеников» ─────────────────────────────

export type StatsTopicRow = {
  topicId: string;
  title: string;
  order: number;
  worked: number;
  current: number;
  mastered: number;
  stuck: number;
};

/** Why a student needs attention (`riskReasons`), in the order of importance. */
export type RiskReason =
  | { kind: "overdue"; count: number; oldestDeadline: IsoDateTime }
  | { kind: "notSolved"; red: number; marked: number }
  /** `since` = the last activity; null = none for longer than `RISK_GONE_DAYS`. */
  | { kind: "inactive"; since: IsoDateTime | null }
  | { kind: "neverStarted"; createdAt: IsoDateTime };

export type StatsTopicStep = {
  topicId: string;
  title: string;
  numberCount: number;
  green: number;
  yellow: number;
  red: number;
  /** 1–3; null — nothing solved, or the numbers carry no level. */
  level: number | null;
  firstAt: IsoDateTime | null;
  lastAt: IsoDateTime | null;
  trouble: boolean;
  isCurrent: boolean;
};

/** A student's path through the topics, in the order of the first work. */
export type StatsStudentRow = {
  id: string;
  name: string;
  lastActiveAt: IsoDateTime | null;
  /** In the order of importance; [] — no reason. */
  attention: RiskReason[];
  steps: StatsTopicStep[];
};

// ───────────────────────────── «Работа учителей» ─────────────────────────────

export type TeacherStatsRow = {
  id: string;
  name: string;
  homeworkIssued: number;
  homeworkChecked: number;
  /** Parent calls of the period (any outcome). */
  calls: number;
  /** Favorites plus students of his lessons (in the period and a week ahead), without repeats. */
  students: number;
  /** The last action on the platform (login, homework issued, call, journal row); null = none. */
  lastActiveAt: IsoDateTime | null;
};

// ───────────────────────────── «ИИ и банк» ─────────────────────────────

export type AiUsageKind = "homeworkChecks" | "lessonChecks" | "lessonPlans" | "homeworkPlans" | "homeworkEdits" | "portraits" | "other";
/** «ИИ за период» (`summarizeAiUsage`); kinds without rows are omitted, order `AI_USAGE_KINDS`. */
export type AiUsageSummary = {
  entries: { kind: AiUsageKind; runs: number; failed: number; costRub: number }[];
  totalRuns: number;
  totalCostRub: number;
};

// ───────────────────────────── responses ─────────────────────────────

/** `GET /developer/statistics?period=&from=&to=&sort=`. Teacher rows are already sorted by `sort`. */
export type PlatformStatisticsResponse = {
  /** A closed period does not end at «now», so the clock is sent on its own. */
  now: IsoDateTime;
  selection: StatsSelection;
  sort: TeacherSort;
  ranges: { current: StatsRange; previous: StatsRange; running: boolean };
  hours: TeacherHoursSummary;
  progress: {
    studentsTotal: number;
    active: StatsTrend;
    startedTopic: StatsTrend;
    leveledUp: StatsTrend;
    /** Topics somebody worked on, in the bank's order. */
    topics: StatsTopicRow[];
    /** The first `ATTENTION_PREVIEW` (8) of «Требуют внимания» and how many there are. */
    attention: { rows: StatsStudentRow[]; total: number };
  };
  work: { rows: TeacherStatsRow[] };
  footer: {
    ai: AiUsageSummary;
    /** Days the journal is kept, when the period starts earlier than that (the AI spend is unknown); else null. */
    aiExpiredDays: number | null;
    bank: { total: number; withCondition: number; withAnswer: number };
  };
};

/** `q` wins over `topic`, `topic` over the attention list; an unknown topic id = the attention list. */
export type StatisticsStudentsQuery = { q?: string; topic?: string; show?: number };
/** `GET /developer/statistics/students?q=&topic=&show=`. */
export type StatisticsStudentsPage = {
  mode: "search" | "topic" | "attention";
  query: string;
  /** The topic's row in the topic mode. */
  topic: StatsTopicRow | null;
  rows: StatsStudentRow[];
  total: number;
  show: number;
  nextShow: number | null;
};
