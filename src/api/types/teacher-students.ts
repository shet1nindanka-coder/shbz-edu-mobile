/**
 * Teacher: home, students, «Об ученике», homework review / assign / AI edit, progress history (owner spec 04).
 * Source: docs/spec/00-unified-contract.md §1.4.4 as changed by 91-sync-teacher-students.md §3.2,
 * 92-sync-contract.md, 93-sync-teacher-students.md §3.1, 94 §2.2, 95-sync-teacher-students.md §3.1, 99 §3.2 and 100 §7.3. Students are shared by the platform: any
 * TEACHER sees any student; a DEVELOPER opens the same card (94 R4). Lesson titles are display titles (94 R1).
 */
import type {
  DerivedLessonStatus,
  ErrorKind,
  HomeworkNumberStatus,
  IsoDateTime,
  PlanErrorCode,
  PlanErrorRaw,
  ProgressDecisionReason,
  ProgressSource,
  SolutionCheckStatus,
  SolutionVerdict,
} from "./primitives";
import type { ComposeBoardTopic, LessonBoardItem } from "./planner";
import type { AttachedPhoto, LessonNaming, PhotoRef } from "./shared";

// ───────────────────────────── home ─────────────────────────────

/** One row of the «Ученики» pulse of the teacher home (`getTeacherStudentsPulse`). */
export type StudentPulseRow = {
  id: string;
  name: string;
  redCount: number;
  /** When the student was last active — the one definition of the platform (99 §5.1); null = never. Relative days are computed on the client (device zone). */
  lastActiveAt: IsoDateTime | null;
  /** Numbers solved in the last 7 days. */
  solved7: number;
  streak: number;
  /** A not-yet-started lesson of this student today (device day), else null. */
  lessonAt: IsoDateTime | null;
  /**
   * The nearest LESSON THIS teacher leads within 14 days (`NEXT_LESSON_WINDOW_MS`), else null (99 O3): when `lastActiveAt === null` and, [MOBILE],
   * when he was active last more than 7 days ago (`PULSE_IDLE_DAYS`) — «активность 18 дней назад» does not say that he comes tomorrow.
   */
  nextLessonAt: IsoDateTime | null;
  /** Only when `lastActiveAt === null`: the nearest open homework deadline ≥ now (`nearestOpenHomeworkDue`), else null. */
  homeworkDueAt: IsoDateTime | null;
  /** [MOBILE] The login when another student of the school has the same name (`q.namesakeLogin`), else null. Absent in an answer kept from an earlier build. */
  namesakeLogin?: string | null;
};

/** «Требует внимания» — a student row (`summarizeStudentAttention`). */
export type StudentAttentionItem = {
  kind: "student";
  id: string;
  name: string;
  level: "danger" | "warn" | "none";
  reason: "overdue" | "review" | "red";
  /** `days` = Moscow calendar days overdue (the ordering rule); `deadlineAt` lets the client show device-zone days. */
  overdue: { count: number; days: number; deadlineAt: IsoDateTime; topicTitle: string; solved: number; total: number } | null;
  review: number;
  /** Set when the doubts come from a lesson alone: the row opens that lesson board. */
  reviewLessonId: string | null;
  /**
   * [MOBILE] Solutions of a lesson that wait for a mark, whatever else waits: `reviewLessonId` is null beside a homework, and half of «на проверку · 4»
   * was then nowhere on his page. Absent in an answer kept from an earlier build.
   */
  lessonReview?: { lessonId: string; count: number } | null;
  red: number;
  inProgress: number;
  /** [MOBILE] The login when another student of the school has the same name (`q.namesakeLogin`), else null. Absent as above. */
  namesakeLogin?: string | null;
};

/** «Требует внимания» — the one parent-calls row over the focus students (absent when nothing is due). */
export type CallsAttentionItem = { kind: "calls"; level: "danger" | "warn"; due: number; overdue: number; names: string[] };

/** `students: "all"` — «Показать ещё»: up to 40 pulse rows (`LIMITS.pulseRowsExpanded`) instead of 8. */
export type TeacherHomeQuery = { students?: "all" };

/** `GET /teacher/home?students=all`. Focus set = favorites ∪ students of led / co-led lessons now … +7 days. */
export type TeacherHomeSummary = {
  /** `rows` ≤ 8 (`PULSE_LIMIT`), ≤ 40 with `students: "all"`; sorted by `sortStudentsPulse`; `total` = focus students. */
  pulse: { total: number; rows: StudentPulseRow[] };
  /** Sorted by `compareAttention`. */
  attention: (StudentAttentionItem | CallsAttentionItem)[];
};

// ───────────────────────────── students list (scope, search, filters, portions) ─────────────────────────────

/** «★ Избранные» | «Все ученики». Legacy `mine` reads as `favorites`. */
export type StudentListScope = "favorites" | "all";
/** `active` — active (99 §5.1) in the last 7 days; `inactive` — not in the last 14 days. */
export type StudentActivityFilter = "active" | "inactive";
/** `has` — an open homework with a deadline still ahead (`studentFiltersWhere`); `none` — no such homework. */
export type StudentHomeworkFilter = "has" | "none";
export type StudentListSort = "name" | "new";

/** Same keys as the site URL; omitted = default. A non-empty `q` searches the whole platform (scope "all"). */
export type StudentListQuery = {
  scope?: StudentListScope;
  /** ≤ 80 chars after normalisation; every word must match the name (ё → е) or the login, keyboard layouts too. */
  q?: string;
  /** Portion size: 30 by default, +30 per «Показать ещё», clamped to 30..300. */
  show?: number;
  activity?: StudentActivityFilter;
  hw?: StudentHomeworkFilter;
  sort?: StudentListSort;
};

export type StudentScopeCounts = { favorites: number; all: number };

export type TeacherStudentRow = {
  id: string;
  name: string;
  /** The login. */
  email: string;
  /** Starred by the viewer. */
  favorite: boolean;
  /** Last `ProgressStatusEvent.createdAt`. */
  lastActiveAt: IsoDateTime | null;
  /** The nearest deadline ≥ now of an OPEN homework (not all numbers GREEN / YELLOW). */
  homeworkDueAt: IsoDateTime | null;
  /** The nearest LESSON within 14 days (`startsAt ∈ (now, now + 14 d]`, not finished). */
  nextLessonAt: IsoDateTime | null;
  /** RED numbers now. */
  redCount: number;
  /**
   * [MOBILE] Another student of the SCHOOL has the same name, whether he is among these rows or not (`q.namesakeLogin`): the caption is the login then.
   * Absent in an answer kept from an earlier build.
   */
  isNamesake?: boolean;
};

/** `GET /teacher/students?scope&q&show&activity&hw&sort` (TEACHER). Search is transliterated («smirnov» finds «Смирнова»). */
export type TeacherStudentsPage = {
  /** The resolved scope. */
  scope: StudentListScope;
  counts: StudentScopeCounts;
  /** The normalised query ("" = none). */
  query: string;
  /** Rows matching scope + search + filters (before slicing). */
  total: number;
  /** ≤ show. */
  students: TeacherStudentRow[];
  /** The next `show` for «Показать ещё»; null = all shown or the 300 cap. */
  nextShow: number | null;
  /** «Родители ответили: 5 из 9», over the viewer's favourites and the pupils of his lessons of the week (without any — everybody), whatever the list shows. */
  consents: ConsentCounts | null;
};

/** Whose parents have answered about the AI (100 R17). null in a response — there is nobody to count. */
export type ConsentCounts = { answered: number; total: number };

/**
 * `POST /teacher/students`. `name` ≤ 120 («Имя Фамилия», `composeStudentName`), `login` ≤ 254, `password` per
 * the policy. `loginAuto: true` = the login was suggested, not typed: a taken login becomes `base2`, `base3`…
 */
export type StudentCreateInput = { name: string; login: string; password: string; loginAuto?: boolean };
/** `email` = the FINAL login (possibly numbered). The student lands in the creator's favorites. */
export type CreatedStudent = {
  id: string;
  name: string;
  email: string;
  /**
   * The personal link of his parent; the message is built on the device (`parentMessage`, 100 R24). THE LINK IS THE RIGHT TO ANSWER FOR THE
   * PARENT: in memory only, never logged, never on the disk, never in a title or a journal row.
   */
  parentLink: string | null;
};

export type TeacherStudentHeader = {
  id: string;
  name: string;
  email: string;
  createdAt: IsoDateTime;
  /** [MOBILE] The login when another student of the school has the same name (`q.namesakeLogin`), else null. Absent in an answer kept from an earlier build. */
  namesakeLogin?: string | null;
};
/** What a deletion erases and what it keeps — for the confirmation dialog (site `lib/student-delete.ts`, 96 R30). */
export type StudentDeletionFacts = {
  homeworks: number;
  /** Files uploaded by the student. */
  photos: number;
  /** Upcoming one-to-one lessons: deleted with the student. */
  upcomingLessons: number;
  /** Started and past lessons: they stay, the teachers' hours do not change. */
  heldLessons: number;
};
/**
 * `GET /teacher/students/{studentId}` — header of the student card. `deletion` — for a DEVELOPER (the only one who
 * deletes); null for a TEACHER.
 */
export type StudentCardResponse = { student: TeacherStudentHeader; activeHomeworksCount: number; deletion: StudentDeletionFacts | null };

/** Body of the two password-reset endpoints (student, teacher). */
export type ResetPasswordRequest = { password: string };

/** `PATCH /teacher/students/{studentId}/ai-profile`. Full overwrite: speed integer 1..10 or null; aiNote ≤ 300 or null. */
export type AiProfileRequest = { speed: number | null; aiNote: string | null };
export type AiProfileResponse = { studentId: string; speed: number | null; aiNote: string | null };

// ───────────────────────────── «Об ученике» ─────────────────────────────

export type OverviewHomeworkState = "done" | "partial" | "untouched";

/** Facts of `buildStudentOverview` (instants instead of "N days ago"; `weak.notes` is never sent). */
export type StudentOverviewDto = {
  isEmpty: boolean;
  /** `marked > 0 || markedLessons > 0 || attendance.total > 0 || started-or-overdue homework`. Gates the portrait. */
  hasWorkFacts: boolean;
  current: {
    /** ≤ 4 */
    topics: {
      id: string;
      title: string;
      total: number;
      green: number;
      yellow: number;
      red: number;
      solvedPercent: number;
      lastActivityAt: IsoDateTime | null;
      workingLevel: number | null;
      maxSolvedLevel: number | null;
    }[];
    /** ≤ 3; `total: 0` — the student was at the lesson, but got no numbers there («без номеров»). */
    lessons: {
      /** Display title (94 R1); null only for a lesson without a stored title. */
      title: string | null;
      /** The name beside the day (`LessonNaming.nameNearTime`): «Математика», or the own title; null with `title: null`. */
      nameNearTime: string | null;
      /** `lessonHistoryDate`: `startsAt` (started lessons only), or `createdAt` for an unscheduled lesson with activity. */
      date: IsoDateTime;
      topics: string[];
      total: number;
      solved: number;
      partial: number;
      notSolved: number;
      skipped: number;
      unmarked: number;
    }[];
    /** ≤ 3 */
    homeworks: {
      topic: string | null;
      issuedAt: IsoDateTime;
      deadlineAt: IsoDateTime | null;
      total: number;
      green: number;
      yellow: number;
      red: number;
      untouched: number;
      state: OverviewHomeworkState;
      overdue: boolean;
      /** [MOBILE] Sent in time and not looked at: it is not `overdue`, and after its deadline waits for the teacher (100 R22). */
      handedIn: boolean;
    }[];
  };
  level: {
    /** [MOBILE] not sent by the site since 353c6d2b. */
    speed: number | null;
    green: number;
    yellow: number;
    red: number;
    cleanPercent: number | null;
    /** 4 weeks, old → current (Moscow week buckets). */
    solvedByWeek: number[];
    /** [MOBILE] not sent by the site since 353c6d2b. */
    weekStarts: IsoDateTime[];
    solvedLast7Days: number;
    solvedLast30Days: number;
    lessonAverage: { total: number; solved: number; lessons: number } | null;
  };
  weak: {
    /** ≤ 4; the photo group (UNREADABLE, NOT_FOUND, CROPPED) is never a mistake. */
    mistakes: { kind: ErrorKind; count: number }[];
    /** ≤ 3 */
    errorTopics: { topic: string; count: number }[];
    /** ≤ 5 */
    redTopics: { id: string; title: string; red: number }[];
    lessonNotSolved: number;
  };
  discipline: {
    attendance: { present: number; late: number; absent: number; excused: number; total: number };
    homework: { total: number; done: number; partial: number; untouched: number; overdue: number };
    /** Moscow days with activity (99 §5.1) among the last 30. */
    activeDays30: number;
    /** As in the lists of students (99 §5.1); null = never. */
    lastActivityAt: IsoDateTime | null;
  };
};

/** AI summary state. An outdated portrait (written before `PORTRAIT_RULES_SINCE`) arrives as nulls. */
export type StudentPortraitStatus = { portrait: string | null; updatedAt: IsoDateTime | null; pending: boolean; failed: boolean };

/** `GET /teacher/students/{studentId}/overview` (TEACHER · DEVELOPER). */
export type StudentOverviewResponse = {
  student: { id: string; name: string };
  overview: StudentOverviewDto;
  speed: number | null;
  aiNote: string | null;
  portrait: StudentPortraitStatus;
  /** `aiAvailable && portraitNeedsRefresh({ …, hasWorkFacts })` — the screen requests one automatic refresh. */
  portraitNeedsRefresh: boolean;
  /** `SiteSettings.aiEnabled` and the pupil's consent: «Обновить» works (100 R38). */
  aiAvailable: boolean;
  /** `hasAiConsent`: false — an old summary stays readable, «Обновить» is grey with `about.portrait.noConsent`. */
  aiConsent: boolean;
};

// ───────────────────────────── homework review ─────────────────────────────

export type TeacherHomeworkCheckResult = {
  number: string;
  verdict: SolutionVerdict;
  recognizedAnswer: string | null;
  comment: string | null;
  copySuspected: boolean;
  copyReason: string | null;
  injectionSuspected: boolean;
  injectionNote: string | null;
};

export type TeacherHomeworkCheck = {
  id: string;
  status: SolutionCheckStatus;
  /** Raw text, staff only. */
  error: string | null;
  createdAt: IsoDateTime;
  checkedAt: IsoDateTime | null;
  /** Snapshot of the photos this check consumed. */
  photos: PhotoRef[];
  results: TeacherHomeworkCheckResult[];
};

export type TeacherHomeworkNumber = {
  homeworkNumberId: string;
  number: string;
  /** The number's own topic (notes and statuses are keyed by it). */
  topicId: string;
  topicTitle: string;
  /** [MOBILE] not sent by the site since 353c6d2b (the answer neither). */
  conditionLatex: string | null;
  answerLatex: string | null;
  status: HomeworkNumberStatus | null;
  /** The student's note; "" when none. */
  note: string;
};

/** A photo of the homework gallery. */
export type HomeworkPhotoRef = { fileId: string; originalName: string };

/** `buildHomeworkPhotoGallery`: `pending` = attached now; `checked` = batches per check (newest first); `total` = all. */
export type HomeworkPhotoGallery = {
  pending: HomeworkPhotoRef[];
  /** When the newest of the attached photos was attached: goes with a mark made on this card (`HomeworkMarkSeen`). */
  newestAt: IsoDateTime | null;
  /** The teacher's last mark when every attached photo was before him: «Проверены учителем». */
  reviewedAt: IsoDateTime | null;
  checked: { checkId: string; sentAt: IsoDateTime; status: SolutionCheckStatus; photos: HomeworkPhotoRef[] }[];
  total: number;
};

/** `toHomeworkAiEditView` — the last AI edit as the card shows it (hidden an hour after it finished). */
export type HomeworkAiEditView = {
  status: "pending" | "done" | "failed";
  requestedAt: IsoDateTime;
  instruction: string;
  error: PlanErrorCode | null;
  summary: string | null;
  removed: number;
  added: number;
  /** A pending edit is suspiciously old: a new request is accepted. */
  canRetry: boolean;
};

export type TeacherHomeworkAssignment = {
  id: string;
  title: string | null;
  /** Order among the student's homeworks of the MAIN topic. */
  orderInTopic: number;
  /** Main topic. */
  topicId: string;
  mainTopicTitle: string;
  /** All topics, main first, joined with ", ". */
  topicTitle: string;
  deadlineAt: IsoDateTime | null;
  createdAt: IsoDateTime;
  numbers: TeacherHomeworkNumber[];
  /** Attached now, not yet consumed by a DONE check. Show `photoGallery`, never `photos` alone. */
  photos: AttachedPhoto[];
  photoGallery: HomeworkPhotoGallery;
  /** DEVELOPER: true; TEACHER: he issued it, or nobody is recorded as the issuer. Gates cancel and AI edit; the «⋯» is shown anyway. */
  canCancel: boolean;
  /** The issuer's name; null = no recorded issuer (or the teacher was deleted). */
  issuedByName: string | null;
  /** The viewer issued it (→ `review.issuedBy.self`). */
  issuedByViewer: boolean;
  aiEdit: HomeworkAiEditView | null;
  /** Newest first, ≤ 15. */
  checks: TeacherHomeworkCheck[];
  latestCheck: TeacherHomeworkCheck | null;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  markedCount: number;
  totalNumbers: number;
  progressPercent: number;
  solvedCount: number;
  solvedPercent: number;
  /** Sent in time and not looked at (`awaitsTeacherCheck`): «на проверку · N номеров», overdue in no count (100 §3). */
  handedIn: boolean;
};

/** `GET /teacher/students/{studentId}/homeworks`. `assignments` are attention-sorted. */
export type TeacherStudentHomeworks = {
  assignmentsEnabled: boolean;
  notesEnabled: boolean;
  /** `aiEnabled && homeworkPlanEnabled` — «Изменить с ИИ» is offered. */
  aiEditAvailable: boolean;
  /** `hasAiConsent` of the pupil: false — «Изменить с ИИ» works by the wish alone (100 §6.5), and no AI has looked at his photos. */
  aiConsent: boolean;
  assignments: TeacherHomeworkAssignment[];
};

// ───────────────────────────── assign board ─────────────────────────────

/**
 * A compose topic without the lesson mark (94 R13): `inHomeworkUntil` = the nearest deadline ≥ now of an active
 * homework of this student containing the number (`activeHomeworkUntil`).
 */
export type AssignBoardTopic = Omit<ComposeBoardTopic, "numbers"> & {
  numbers: Omit<ComposeBoardTopic["numbers"][number], "lessonMark">[];
};

/** `GET /teacher/students/{studentId}/assign-board`. */
export type AssignBoardResponse = { deadlinesEnabled: boolean; topics: AssignBoardTopic[] };

/** `POST /teacher/homeworks`. Numbers may span topics; the server picks the main topic. */
export type IssueHomeworkRequest = {
  studentId: string;
  /** Legacy; ignored (the app never sends it). */
  topicId?: string;
  homeworkNumberIds: string[];
  deadlineAt: IsoDateTime;
  title?: string;
};
export type IssueHomeworkResponse = { assignmentId: string; deadlineAt: IsoDateTime; homeworkNumberIds: string[] };

// ───────────────────────────── statuses and deadlines ─────────────────────────────

/**
 * On which homework's card a mark was made, and the newest photo shown there (`photoGallery.newestAt` as drawn at the
 * press): the mark closes only the photos the teacher had before him (99 O10).
 */
export type HomeworkMarkSeen = { assignmentId: string; photosSeenAt: IsoDateTime | null };

/** `PUT /teacher/students/{studentId}/numbers/{homeworkNumberId}/status`. `null` clears the mark. */
export type SetNumberStatusRequest = { status: HomeworkNumberStatus | null } & Partial<HomeworkMarkSeen>;
/** Wire body; the typed method resolves to it without `ok`. A repeated mark is recorded as "reaffirmed". */
export type SetNumberStatusResponse = {
  ok: true;
  status: HomeworkNumberStatus | null;
  statusChangedAt: IsoDateTime;
  decision: "changed" | "reaffirmed";
};

/** `PUT /teacher/students/{studentId}/deadlines`. `deadlineAt: null` clears. No screen calls it in v1. */
export type SetDeadlinesRequest = { topicId: string; homeworkNumberIds: string[]; deadlineAt: IsoDateTime | null };
export type SetDeadlinesResponse = { deadlineAt: IsoDateTime | null; homeworkNumberIds: string[] };

// ───────────────────────────── progress history ─────────────────────────────

/** Where a history entry came from. `lesson` only when the viewer leads / co-leads it (DEVELOPER: any); `homework` never to a DEVELOPER. */
export type ProgressHistoryReference =
  | { kind: "lesson"; lessonId: string }
  | { kind: "homework"; assignmentId: string };

export type ProgressHistoryEntry = {
  id: string;
  createdAt: IsoDateTime;
  source: ProgressSource;
  actorName: string | null;
  previousStatus: HomeworkNumberStatus | null;
  requestedStatus: HomeworkNumberStatus | null;
  status: HomeworkNumberStatus | null;
  decision: ProgressDecisionReason;
  reference: ProgressHistoryReference | null;
};

/** `GET /progress-history?studentId=&homeworkNumberId=&cursor=`. Codes, not labels. */
export type ProgressHistoryPage = {
  studentName: string;
  number: string;
  topicTitle: string;
  currentStatus: HomeworkNumberStatus | null;
  /** `createdAt` desc; page size 20. */
  entries: ProgressHistoryEntry[];
  /** Pass to the next call; null = last page. */
  nextCursor: string | null;
  /** `historyMayMissEarlier(status.createdAt, historySince)` — show `topics.history.notRecorded` only when true. */
  notRecordedBefore: boolean;
};

// ───────────────────────────── student card: lessons tab ─────────────────────────────

/**
 * One lesson of `GET /teacher/students/{studentId}/lessons` (`createdAt` desc) — TEACHER: lessons he leads or
 * co-leads; DEVELOPER: every LESSON lesson of the student (94 R4).
 */
export type TeacherStudentLesson = LessonNaming & {
  /** `lessonId` */
  id: string;
  /** This student's participant row in the lesson. */
  participantId: string;
  status: DerivedLessonStatus;
  durationMinutes: number;
  createdAt: IsoDateTime;
  startsAt: IsoDateTime | null;
  /** `!planGeneratedAt && !planError` — AI plan generation is still running for this participant. */
  planPending: boolean;
  planError: PlanErrorRaw;
  items: Pick<LessonBoardItem, "id" | "homeworkNumberId" | "number" | "topicTitle" | "isExtra" | "result">[];
};

// ───────────────────────────── homework drafts at the student (98 R12) ─────────────────────────────

/** `GET /teacher/students/{studentId}/homework-drafts`: a homework prepared for this student and not issued to him. */
export type StudentHomeworkDraft = {
  /** `planId`. */
  id: string;
  title: string;
  deadlineAt: IsoDateTime | null;
  /** The size of this student's set. */
  numbersCount: number;
  /** The AI is still selecting his set. */
  selecting: boolean;
};
