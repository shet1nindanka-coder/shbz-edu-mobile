/**
 * Developer statistics — one page, one request (93-sync-developer.md §3.1.1, 94 R23). Member `stats`
 * (92-sync-contract.md R1); the screen lives inside the developer panel (`/developer/panel/statistics`).
 *
 * Replaced wholesale on 10.12.2026 (site `lib/platform-statistics.ts`, `lib/platform-statistics-data.ts`): pulse,
 * teachers, students at risk, footer; period «Эта неделя / 30 дней». DTO instants are ISO strings; the domain port
 * keeps the site's `Date` signatures and the screen converts.
 */
import type { IsoDateTime } from "./primitives";

/** week = the Moscow calendar week from Monday; 30d = the last 30 days. */
export type StatsPeriod = "week" | "30d";
export const STATS_PERIODS = ["week", "30d"] as const;

/** Sort of the teachers table; the main number is the lessons held. */
export type TeacherSort = "lessons" | "homework" | "checked" | "calls" | "students" | "active";
export const TEACHER_SORTS = ["lessons", "homework", "checked", "calls", "students", "active"] as const;

/** Query of `GET /developer/statistics`; unknown values fall back to week / lessons (`parseStatsPeriod` / `parseTeacherSort`). */
export type PlatformStatisticsQuery = { period?: StatsPeriod; sort?: TeacherSort };

/** Half-open [from, to). */
export type StatsRange = { from: IsoDateTime; to: IsoDateTime };
/** `trendOf(current, previous)`. */
export type StatsTrend = { current: number; previous: number; delta: number; direction: "up" | "down" | "same" };
/** A lesson running now; `title` = display title (94 R1). */
export type StatsLiveLesson = { id: string; title: string; startsAt: IsoDateTime | null };

export type TeacherStatsRow = {
  id: string;
  name: string;
  lessonsHeld: number;
  homeworkIssued: number;
  homeworkChecked: number;
  /** Parent calls of the period (any outcome). */
  calls: number;
  /** Favorites plus students of his lessons (in the period and a week ahead), without repeats. */
  students: number;
  /** The last action on the platform (login, homework issued, call, journal row); null = none. */
  lastActiveAt: IsoDateTime | null;
};

export type RiskReason =
  | { kind: "overdue"; count: number; oldestDeadline: IsoDateTime }
  | { kind: "notSolved"; red: number; marked: number }
  /** `since` = the last activity; null = none for longer than `RISK_GONE_DAYS`. */
  | { kind: "inactive"; since: IsoDateTime | null }
  | { kind: "neverStarted"; createdAt: IsoDateTime };
export type RiskLevel = "danger" | "warn";
export type RiskRow = { id: string; name: string; reasons: RiskReason[]; urgency: number; level: RiskLevel };
/** A newcomer without activity: the account is younger than `RISK_INACTIVE_DAYS`, too early to judge. */
export type RiskNewcomer = { id: string; name: string; createdAt: IsoDateTime };
export type RiskList = {
  rows: RiskRow[];
  /** All students at risk (there may be more than the rows). */
  total: number;
  /** Inactive for longer than `RISK_GONE_DAYS` with no other reason — not in the list. */
  gone: number;
  /** Newcomers who have not started yet, oldest first, ≤ the list limit. */
  newcomers: RiskNewcomer[];
  newcomersTotal: number;
};

export type AiUsageKind = "homeworkChecks" | "lessonChecks" | "lessonPlans" | "homeworkPlans" | "homeworkEdits" | "portraits" | "other";
/** «ИИ за период» (`summarizeAiUsage`); kinds without rows are omitted, order `AI_USAGE_KINDS`. */
export type AiUsageSummary = {
  entries: { kind: AiUsageKind; runs: number; failed: number; costRub: number }[];
  totalRuns: number;
  totalCostRub: number;
};

/** `GET /developer/statistics?period=&sort=`. Teacher rows are already sorted by `sort`. */
export type PlatformStatisticsResponse = {
  period: StatsPeriod;
  sort: TeacherSort;
  ranges: { current: StatsRange; previous: StatsRange };
  pulse: {
    students: number;
    active: StatsTrend;
    active30: number;
    homeworkSent: StatsTrend;
    homeworkChecked: StatsTrend;
    homeworkIssued: StatsTrend;
    lessonsHeld: StatsTrend;
    lessonsHeldOpen: number;
    lessonsLive: number;
    liveLessons: StatsLiveLesson[];
  };
  /** `liveLeaderIds` is an array on the wire (the site's `Set`). */
  teachers: { rows: TeacherStatsRow[]; lessonsWithoutTeacher: number; liveLeaderIds: string[] };
  risk: RiskList;
  footer: { ai: AiUsageSummary; bank: { total: number; withCondition: number; withAnswer: number } };
};
