/**
 * Student study: deadlines, theory, number detail, note, schedule, «Мой прогресс» (owner spec 02).
 * Source: docs/spec/00-unified-contract.md §1.4.2; changed by 93-sync-student §3.1, 94 §2.2, 96 §2.2 and 99 §3.2 and 100 §7.3.
 *
 * Exam info (`student.info`) has no endpoint: the scale tables and texts are bundled.
 */
import type { AiMode, DateKey, DerivedLessonStatus, HomeworkNumberStatus, IsoDateTime } from "./primitives";
import type { LessonManageAccess } from "./planner";
import type { LessonNaming, StoredFileRef } from "./shared";

/**
 * Light homework list item (home, calendar).
 * Label (client, `src/domain/homework-label.ts`): list rows `homeworkAssignmentLabelWithTopics`, a detail title
 * `homeworkAssignmentLabel`, a separate topics line `homeworkLabelTopics` — own title, else «ДЗ N · Тема»
 * («ДЗ · Тема» for the first of a topic, 102 · 1.10).
 */
export type HomeworkDeadlineSummary = {
  id: string;
  /** Custom title, or null. */
  title: string | null;
  /** 1-based ordinal of the homework among this student's homeworks of the same MAIN topic (`createdAt` asc). */
  orderInTopic: number;
  /** Title of the main topic (the topic of most numbers). */
  mainTopicTitle: string;
  /** All topics of the homework's numbers, main first, joined with ", " (`assignmentTopicsTitle`). */
  topicTitle: string;
  deadlineAt: IsoDateTime | null;
  totalNumbers: number;
  /** GREEN + YELLOW. */
  solvedCount: number;
  /** YELLOW numbers of the homework (part of `solvedCount`; 93-sync-student §3.1). */
  mistakesCount: number;
  /**
   * Some photo was attached by the deadline and no teacher has marked a number since (site `awaitsTeacherCheck`). Raw: whether the word
   * «сдано, ждёт проверки» is said depends on the clock, on the AI and on how many numbers the photos can hold — `homeworkWait` of
   * `@/domain/homework-wait` (100 §3.2, 102 · 9.13).
   */
  handedIn: boolean;
};

/** `GET /student/homework-deadlines`. `items` sorted by `createdAt` asc. */
export type HomeworkDeadlinesResponse = {
  serverNow: IsoDateTime;
  /** Moscow calendar day of `serverNow` — a RULE value; screens compute "today" in the device zone. */
  today: DateKey;
  /** Of homework. */
  aiMode: AiMode;
  items: HomeworkDeadlineSummary[];
};

/** `GET /student/theory`. Only topics that have a theory file. */
export type TheoryLibraryResponse = {
  topics: { id: string; title: string; description: string; theoryFile: StoredFileRef }[];
};

/** `GET /student/numbers/{number}`. Never contains answers. */
export type StudentNumberDetailResponse = {
  topic: {
    id: string;
    title: string;
    description: string;
    /** The topic's tasks file (`Topic.homeworkFileId`); null → no «Условие — в PDF заданий темы» line. */
    tasksFile: StoredFileRef | null;
  };
  number: {
    /** `homeworkNumberId` — what `saveNumberNote` takes. */
    id: string;
    number: string;
    conditionLatex: string | null;
    status: HomeworkNumberStatus | null;
    /** "" when none. */
    note: string;
    deadlineAt: IsoDateTime | null;
    statusUpdatedAt: IsoDateTime | null;
  };
  /** false hides the note field (the `note` column is missing on the server). */
  notesEnabled: boolean;
  /** Of homework. */
  aiMode: AiMode;
};

/** `PUT /student/numbers/{homeworkNumberId}/note`. Server trims and cuts to 240; "" clears. A `status` key → `403 statusReadOnly`. */
export type SaveNoteRequest = { note: string };
/** Wire body; the typed method resolves to it without `ok`. */
export type SaveNoteResponse = { ok: true; status: HomeworkNumberStatus | null; note: string; notesEnabled: boolean };

// ───────────────────────────── schedule (open lessons) — 92 R9 ─────────────────────────────

/** What a STUDENT can do with an open lesson (`resolveSignupState`, lib/open-lesson.ts). */
export type SignupState = "enrolled" | "available" | "full" | "request" | "requested" | "declined" | "locked" | "closed";
/** What a TEACHER can do with an open lesson's lead (`resolveLeadState`). */
export type LeadState = "claim" | "join" | "release" | "own" | "taken" | "none";
/** Phase of a lesson for the next-up card (lib/schedule-view.ts). */
export type LessonPhase = "upcoming" | "entry" | "live" | "overtime";

/**
 * One row of the schedule — the same shape for both `studentStudy.getSchedule` and `planner.getSchedule`
 * (92 R9, 94 R2). Student: `lead: null`, `canOpenBoard: false`. Staff: `signup: null`.
 */
export type ScheduleLessonDto = LessonNaming & {
  id: string;
  startsAt: IsoDateTime;
  durationMinutes: number;
  /** `deriveScheduledLessonStatus` — strictly by schedule. */
  status: DerivedLessonStatus;
  /** `deriveLessonStatus === "ACTIVE"` (the 5-min-before … 20-min-after window) at response time. */
  openForWork: boolean;
  /** false = an individual lesson the viewer leads / takes part in. */
  isOpen: boolean;
  /** The lesson has a primary leader (`Lesson.teacherId !== null`). */
  hasTeacher: boolean;
  /** Primary first, then co-leaders by join order; only users with role TEACHER are named. */
  teacherNames: string[];
  /** null = unlimited. */
  capacity: number | null;
  /** Participants. */
  taken: number;
  /**
   * An open lesson takes more people than its video call has seats, and calls are on for one of its leaders (`seatsExceedCall` of
   * `@/domain/lesson-call`): said in the sheet of the lesson, never in its row (100 §7.3).
   */
  callSeatsShort: boolean;
  /** STUDENT viewer and an open lesson only. */
  signup: SignupState | null;
  /** The viewer is a participant (student). */
  enrolled: boolean;
  /** TEACHER viewer and an open lesson only. */
  lead: LeadState | null;
  /** DEVELOPER, or a TEACHER who leads / co-leads it. */
  canOpenBoard: boolean;
  /** TEACHER viewer: leaders except himself (`leaderNamesExceptViewer`); STUDENT / DEVELOPER viewer: = `teacherNames`. */
  otherTeacherNames: string[];
  /** Staff viewer, not an open lesson: its students (`findLessonStudentNames`); [] for a STUDENT viewer and for open lessons. */
  studentNames: string[];
  /** STUDENT viewer, enrolled lesson: `lessonTopicTitles(lesson topic, own item topics)`; [] otherwise. */
  topicTitles: string[];
  /**
   * Until when the PDF of a FINISHED lesson's whiteboard is kept; null = no PDF, or the viewer may not download it.
   * STUDENT: his own lessons; TEACHER: rows with `canOpenBoard`; DEVELOPER: every row (96 R27).
   */
  boardPdfUntil: IsoDateTime | null;
  /** What the lesson menu may offer (99 §6.3); null — a STUDENT viewer, or a TEACHER who does not lead it (`canOpenBoard: false`). */
  manage: LessonManageAccess | null;
};

/**
 * `GET /student/schedule` and `GET /teacher/schedule`. `startsAt` asc; LESSON kind with `startsAt`; past 45 days
 * (≤ 150 newest) + upcoming (≤ 300). Student: open lessons + own; teacher: open + led; developer: all.
 */
export type ScheduleResponse = { serverNow: IsoDateTime; lessons: ScheduleLessonDto[] };

// ───────────────────────────── «Мой прогресс» — 93-sync-student §3.1, 94 R22 ─────────────────────────────

/** Counts of one topic's numbers by status (site `lib/student-progress.ts`). `total` = all numbers of the topic. */
export type StudentProgressCountsDto = { green: number; yellow: number; red: number; none: number; total: number };
/** [MOBILE] `id` is not sent by the site since 353c6d2b: the app opens the number by it. */
export type StudentProgressNumberDto = { id: string; number: string; status: HomeworkNumberStatus | null };
export type StudentProgressTopicDto = {
  id: string;
  title: string;
  counts: StudentProgressCountsDto;
  /** Every number of the topic in bank order, marked or not. */
  numbers: StudentProgressNumberDto[];
};
/** `GET /student/progress-topics`: bank topics (bank order) with at least one marked number; [] when none. */
export type StudentProgressTopicsResponse = { topics: StudentProgressTopicDto[] };
