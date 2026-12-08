/**
 * Developer statistics (owner spec 06 §1.6 as changed by 91-sync-developer.md C9, §3.1). Member `stats`
 * (92-sync-contract.md R1); the screen lives inside the developer panel (`/developer/panel/statistics`).
 */
import type { DerivedLessonStatus, HomeworkNumberStatus, IsoDateTime } from "./primitives";
import type { TimelineEntry } from "./shared";

/** One student of the statistics overview (progress counters). */
export type StatsStudent = {
  id: string;
  name: string;
  /** The login. */
  email: string;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  /** green + yellow + red */
  markedCount: number;
  /** green + yellow */
  solvedCount: number;
};

export type StatsTopic = {
  id: string;
  title: string;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  markedCount: number;
  totalStudents: number;
  totalNumbers: number;
  totalSlots: number;
  studentsWithActivity: number;
  progressPercent: number;
};

export type TeacherTopicsOverview = {
  students: StatsStudent[];
  topics: StatsTopic[];
  stats: { totalTopics: number; totalStudents: number; totalFiles: number; totalNumbers: number; totalMarked: number };
};

export type DeveloperStatistics = {
  homework: {
    total: number;
    completedCount: number;
    overdueCount: number;
    inProgressCount: number;
    withPhotosCount: number;
    photosTotal: number;
    issuedNumbersTotal: number;
    issuedNumbersSolved: number;
    issuedNumbersGreen: number;
    issuedNumbersYellow: number;
    issuedNumbersRed: number;
    issuedNumbersUnmarked: number;
  };
  content: {
    totalTopics: number;
    totalNumbers: number;
    numbersWithCondition: number;
    numbersWithAnswer: number;
    topicsWithTheory: number;
    topicsWithHomeworkFile: number;
    gaps: {
      topicId: string;
      title: string;
      noTheoryFile: boolean;
      noHomeworkFile: boolean;
      missingConditions: number;
      missingAnswers: number;
    }[];
  };
};

/** «Занятия за 30 дней» (`summarizeLessonActivity`, LESSON kind, `startsAt` in the last 30 days). */
export type LessonActivity = {
  /** Lessons whose SCHEDULED status is FINISHED; `heldOpen` of them open lessons. */
  held: number;
  heldOpen: number;
  /** `percent` = attended / (attended + absent), attended = PRESENT + LATE; null = nothing counted. */
  attendance: { attended: number; late: number; absent: number; excused: number; percent: number | null };
  items: { total: number; solved: number; partial: number; notSolved: number; skipped: number; solvedPercent: number | null };
  lessonSubmissions: number;
  homeworkChecks: number;
};

export type AiUsageKind = "homeworkChecks" | "lessonChecks" | "lessonPlans" | "homeworkPlans" | "homeworkEdits" | "portraits" | "other";
/** «ИИ за 30 дней» (`summarizeAiUsage`); kinds without rows are omitted, order `AI_USAGE_KINDS`. */
export type AiUsageSummary = {
  entries: { kind: AiUsageKind; runs: number; failed: number; costRub: number }[];
  totalRuns: number;
  totalCostRub: number;
};

/** «Номера по уровням» (`countNumbersByLevel`); `other` = codes that are not six digits. */
export type BankLevels = { levels: { level: number; count: number }[]; other: number };

/** `GET /developer/statistics/progress?studentId=`. */
export type StatisticsProgressResponse = {
  overview: TeacherTopicsOverview;
  homework: DeveloperStatistics["homework"];
  lessons: LessonActivity;
  /** 112 days. */
  timeline: TimelineEntry[];
  /** The student the timeline is filtered by, or null = everyone. */
  timelineStudentId: string | null;
};

/** `GET /developer/statistics/platform`. */
export type StatisticsPlatformResponse = {
  overview: TeacherTopicsOverview;
  homework: DeveloperStatistics["homework"];
  content: DeveloperStatistics["content"];
  aiUsage: AiUsageSummary;
  bankLevels: BankLevels;
};

/** `GET /developer/statistics/drilldown?topicId=&studentId=` — one entry per number of the topic. */
export type DrilldownResponse = {
  numbers: { status: HomeworkNumberStatus | null; deadlineAt: IsoDateTime | null }[];
};

export type TeacherLessonEntry = {
  id: string;
  title: string;
  topicTitle: string | null;
  participantsCount: number;
  startsAt: IsoDateTime | null;
  createdAt: IsoDateTime;
  /** `deriveScheduledLessonStatus`. */
  status: DerivedLessonStatus;
};

export type TeacherStatsEntry = {
  teacherId: string;
  teacherName: string;
  teacherEmail: string;
  /** Distinct students of LESSON lessons he leads or co-leads («Ученики на занятиях»). */
  studentsCount: number;
  /** His favorites («в избранном: {n}»). */
  favoritesCount: number;
  /** Homework he issued (`issuedById`). */
  homeworkTotal: number;
  homework30d: number;
  callsReached: number;
  callsNoAnswer: number;
  /** Lessons he leads or co-leads. */
  lessonsTotal: number;
  /** By `deriveScheduledLessonStatus`. */
  lessonsFinished: number;
  lessonsOpen: number;
  /** 12 entries, aligned with `StatisticsTeachersResponse.weekStarts`. */
  lessonsByWeek: number[];
  /** ≤ 8 */
  recentLessons: TeacherLessonEntry[];
  /** ≤ 5 */
  topTopics: { title: string; count: number }[];
};

/** `GET /developer/statistics/teachers`. */
export type StatisticsTeachersResponse = {
  teachers: TeacherStatsEntry[];
  /** 12 entries. */
  weekStarts: IsoDateTime[];
  /** Students never in a lesson; homework without an issuer; calls without a teacher; lessons with no TEACHER leader. */
  unattributed: { students: number; homework: number; calls: number; lessons: number };
};
