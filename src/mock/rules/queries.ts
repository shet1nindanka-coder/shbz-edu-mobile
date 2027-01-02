/**
 * Read helpers over the store — the "joins" every member needs, with the site's ordering rules. They return
 * stored rows (entities); building the DTO a role may see is the member's job (a row is never returned as is).
 */
import type {
  DerivedLessonStatus,
  HomeworkAssignment,
  HomeworkCheck,
  HomeworkCheckPhoto,
  HomeworkCheckResult,
  HomeworkNumberStatus,
  HomeworkSubmissionPhoto,
  Lesson,
  LessonAssignmentItem,
  LessonItemSubmission,
  LessonJoinRequest,
  LessonKind,
  LessonParticipant,
  LessonSubmissionPhoto,
  Notification,
  ParentCallLog,
  StudentProfile,
  StudentTopicNumberStatus,
  Topic,
  TopicHomeworkNumber,
} from "@/api/types";
import { activeHomeworkUntil } from "@/domain/lesson-board-notes";
import { deriveLessonStatus } from "@/domain/lesson-status";
import { assignmentTopics } from "@/domain/homework-topics";
import { compareHomeworkNumbers, normalizeHomeworkNumber } from "@/domain/numbers";
import type { TimelineStatusRow } from "@/domain/progress-timeline";
import { NEXT_LESSON_WINDOW_MS, nearestOpenHomeworkDue } from "@/domain/student-row-details";
import { isTeacherFocusLesson, teacherFocusStudentIds } from "@/domain/teacher-focus";
import { shortPersonName, shortPersonNames } from "@/domain/person-name";
import { personNameKey } from "@/domain/text";
import { arePhotosReviewed, awaitsTeacherCheck, teacherReviewOf, type TeacherMark, type TeacherReview } from "@/domain/teacher-marks";

import type { MockUser } from "../store/schema";
import type { MockCore } from "./core";
import { lastActivityAt } from "./student-activity";

/** Name order used by every list of people (the site sorts by `name asc`). */
export function compareByName(left: { name: string }, right: { name: string }): number {
  return left.name.localeCompare(right.name, "ru");
}

const byCreatedAsc = (left: { createdAt: string }, right: { createdAt: string }) => left.createdAt.localeCompare(right.createdAt);
const byCreatedDesc = (left: { createdAt: string }, right: { createdAt: string }) => right.createdAt.localeCompare(left.createdAt);

export interface MockQueries {
  // ── people
  /** Any user by id. */
  user(id: string | null | undefined): MockUser | undefined;
  /** A user by id only if the role is STUDENT. */
  student(id: string | null | undefined): MockUser | undefined;
  /** A user by id only if the role is TEACHER. */
  teacher(id: string | null | undefined): MockUser | undefined;
  /** Every student, name asc. */
  allStudents(): MockUser[];
  /** Every teacher, name asc. */
  teachers(): MockUser[];
  /**
   * The students a staff user may see — every student (students are shared by the platform). Name asc.
   * A STUDENT sees nobody.
   */
  visibleStudents(viewer: MockUser): MockUser[];
  /**
   * The login of a student whose name somebody else at the SCHOOL has too (`personNameKey`: what the eye takes for one name), else null. The one
   * rule of every list and page of the staff (test people, round 9): a list that looked for namesakes among its own rows showed «Вера Гришина»
   * alone, and the teacher could not tell which of the two she was.
   */
  namesakeLogin(studentId: string): string | null;
  /**
   * How the OTHER pupils of a lesson read a person, «Артём К.» — the one short form of the school (101 O5; 102, call-names): the sheets and the people of the
   * whiteboard, and for a pupil the people of the video call. Made of all pupils of the lesson together, so two of them stay apart: «Анна Ко.», «Анна
   * Кр.»; who is not one of them (a leader, the crowd of «Демо-данные») is shortened alone.
   */
  shortNameIn(lessonId: string, user: Pick<MockUser, "id" | "name">): string;
  /** The `StudentProfile` of a student (a brand-new account has none). */
  profile(studentId: string): StudentProfile | undefined;
  /** Ids of the teacher's favorite students («★ Избранные»). */
  favoriteIds(teacherId: string): Set<string>;
  isFavorite(teacherId: string, studentId: string): boolean;
  /**
   * The teacher's focus set (`teacherFocusStudentsWhere`): favorites ∪ students of LESSON lessons he leads or
   * co-leads that run now or start within 7 days. A DEVELOPER's focus is every student.
   */
  focusStudentIds(viewer: MockUser): Set<string>;
  /**
   * The «★ Избранные» focus of the parent-calls page (93-sync-teacher-students §3.4 rule 9): the TEACHER focus
   * formula — the viewer's favorites ∪ students of LESSON lessons he leads or co-leads that run now or start
   * within 7 days — for BOTH staff roles. Unlike `focusStudentIds`, a DEVELOPER gets his own favorites and
   * lessons here, not every student. A STUDENT gets an empty set.
   */
  callsFocusIds(viewer: MockUser): Set<string>;
  /**
   * When the student was active last, or null — the ONE definition of the platform (99 §5.1, `rules/student-activity.ts`): the
   * lists, the filter «Активность», the teacher's overview, «Об ученике», calls and accounts read this and count nothing
   * themselves.
   */
  lastActivityAt(studentId: string): string | null;
  /**
   * Facts of the list filters (`matchesStudentListFilters`) and of the row details: `lastActivityAt`
   * (`lastActiveAt`) and the nearest deadline ≥ now of an OPEN homework (`openHomeworkDueAt`, the site's
   * `nearestOpenHomeworkDue`: a homework is done when all its numbers are GREEN or YELLOW; one without numbers
   * is never done). ISO strings or null.
   */
  filterFacts(studentId: string): { lastActiveAt: string | null; openHomeworkDueAt: string | null };
  /**
   * The start of the student's nearest LESSON (not finished, `startsAt ∈ (now, now + NEXT_LESSON_WINDOW_MS]`),
   * or null — the «занятие завтра в 17:00» part of a student row (93-sync-teacher-students §2.3). `ledBy` — only a lesson
   * this teacher leads or co-leads: on his overview «занятие сегодня в 18:00» reads as his own (99 O3); the lists of students
   * name any lesson.
   */
  nextLessonAt(studentId: string, now?: number, ledBy?: string): string | null;
  /** How many of the student's numbers are RED now («не решено: N»). */
  redCount(studentId: string): number;
  /**
   * homeworkNumberId → the nearest deadline (≥ now) of a homework of the student holding the number (the site's
   * `activeHomeworkUntil`: the chip «уже в ДЗ до …» of the lesson board, the assign board and the new-lesson form).
   */
  activeHomeworkUntil(studentId: string): Record<string, string>;

  // ── content
  /** Topics by `displayOrder`, then `createdAt`. */
  topicsOrdered(): Topic[];
  topic(id: string | null | undefined): Topic | undefined;
  /** Numbers of a topic by `displayOrder`, then numeric order of the label. */
  numbersOfTopic(topicId: string): TopicHomeworkNumber[];
  number(id: string | null | undefined): TopicHomeworkNumber | undefined;
  topicOfNumber(homeworkNumberId: string): Topic | undefined;
  /**
   * A number by its label, matched by the NORMALISED form ("010203" = "10203"). Without `topicId` the first
   * match by topic `displayOrder`, then topic `createdAt` wins — the rule of the number search.
   */
  findNumberByLabel(label: string, topicId?: string): TopicHomeworkNumber | undefined;
  /** Sorts numbers numerically by label (`compareHomeworkNumbers`). */
  sortNumbers<T extends { number: string }>(numbers: readonly T[]): T[];

  // ── progress
  /** The status row of (student, number), if any. */
  status(studentId: string, homeworkNumberId: string): StudentTopicNumberStatus | undefined;
  /** Every status row of a student. */
  statusesOfStudent(studentId: string): StudentTopicNumberStatus[];
  /** `homeworkNumberId → colour` of a student (numbers without a row are absent). */
  statusMap(studentId: string): Map<string, HomeworkNumberStatus | null>;
  /** The student's rows as input of `buildProgressTimelineEntries` / `computeStudentStreak`. */
  timelineRows(studentId: string): TimelineStatusRow[];
  /** The teachers' own marks on these numbers of the student, newest first (`loadTeacherMarks`; input of `teacherReviewOf`). */
  teacherMarks(studentId: string, homeworkNumberIds: readonly string[]): TeacherMark[];
  /** What the teachers have seen of the homework, by their marks on its numbers; null — nobody has looked (`teacherReviewOf`). */
  homeworkReview(assignmentId: string): TeacherReview | null;
  /**
   * «Сдано, ждёт проверки» (`awaitsTeacherCheck`, 100 §3): some photo attached now came by the deadline, and no teacher has marked a number
   * since. The ONE judge — such a homework is overdue in no list, count or report of any role (R22); no member counts it itself.
   */
  isHandedIn(assignmentId: string): boolean;
  /** Every photo attached now was before a teacher when he marked (`arePhotosReviewed`): none of them waits. */
  arePhotosReviewed(assignmentId: string): boolean;
  /**
   * The «не решено» at a number of the homework is OLDER than the homework (`markedBefore`, 102 · 2.9): nobody has judged the number since it was given —
   * neither a check of this homework —, and no teacher has looked at photos of this homework — a red he leaves then is his word about it. Green and yellow are counted and are never «before».
   */
  isMarkedBefore(assignmentId: string, homeworkNumberId: string): boolean;

  // ── homework
  homework(id: string | null | undefined): HomeworkAssignment | undefined;
  /** Assignments of a student, `createdAt` asc. */
  homeworksOfStudent(studentId: string): HomeworkAssignment[];
  /** Numbers of an assignment in numeric order. */
  homeworkNumbers(assignmentId: string): TopicHomeworkNumber[];
  /** Photos attached to an assignment right now, `createdAt` asc. */
  homeworkPhotos(assignmentId: string): HomeworkSubmissionPhoto[];
  /** Checks of an assignment, newest first. */
  homeworkChecks(assignmentId: string): HomeworkCheck[];
  latestHomeworkCheck(assignmentId: string): HomeworkCheck | undefined;
  /** The PENDING / CHECKING check of an assignment (at most one). */
  activeHomeworkCheck(assignmentId: string): HomeworkCheck | undefined;
  checkResults(checkId: string): HomeworkCheckResult[];
  /** Snapshot photos of a check by `order`. */
  checkPhotos(checkId: string): HomeworkCheckPhoto[];
  /**
   * N of «ДЗ N» (1 is not said, 102 · 1.10): 1-based position by `createdAt` among the student's assignments of the same topic (titled
   * ones count too). Pass it to `homeworkAssignmentLabel({ title, orderInTopic }, locale)`.
   */
  homeworkOrderInTopic(assignment: HomeworkAssignment): number;
  /**
   * Topics of an assignment: the main one (`HomeworkAssignment.topicId`) first, then the topics of its numbers
   * (`assignmentTopics`). `topicTitle` = all titles joined with ", " (`assignmentTopicsTitle`).
   */
  homeworkTopics(assignment: HomeworkAssignment): { mainTopicTitle: string; topicTitle: string; topics: { id: string; title: string }[] };
  /** True when every number of the assignment is GREEN or YELLOW (and there is at least one). */
  isHomeworkCompleted(assignmentId: string): boolean;

  // ── lessons and drafts
  lesson(id: string | null | undefined): Lesson | undefined;
  /** Lessons (or drafts) a teacher leads or co-leads (`lessonLedBy`), `createdAt` desc. */
  lessonsOfTeacher(teacherId: string, kind: LessonKind): Lesson[];
  /** Co-leader ids of a lesson in join order (`createdAt` asc, then id). */
  coTeacherIds(lessonId: string): string[];
  /** Primary first, then co-leaders in join order. */
  leaderIds(lesson: Pick<Lesson, "id" | "teacherId">): string[];
  /**
   * The people shown as a lesson's teachers (site `lessonLeaderNames`): the primary leader only when his role is
   * TEACHER (a developer leading a lesson is not named), then the co-leaders in join order. Map to `.name` for
   * `teacherNames`; pass to `leaderNamesExceptViewer` for `otherTeacherNames`.
   */
  lessonLeaders(lesson: Pick<Lesson, "id" | "teacherId">): MockUser[];
  /** `lessonLedBy(teacherId)`: the primary leader or a co-leader. */
  isLessonLedBy(lesson: Pick<Lesson, "id" | "teacherId">, teacherId: string): boolean;
  /** Join requests of a lesson, oldest first. */
  joinRequests(lessonId: string): LessonJoinRequest[];
  /** The request of a student for a lesson, if any. */
  joinRequestOf(lessonId: string, studentId: string): LessonJoinRequest | undefined;
  /** Lessons (or drafts) a student takes part in, `createdAt` desc. */
  lessonsOfStudent(studentId: string, kind: LessonKind): Lesson[];
  /** Participants of a lesson / draft ordered by student name. */
  participants(lessonId: string): LessonParticipant[];
  participant(id: string | null | undefined): LessonParticipant | undefined;
  /** The participation of a student in a lesson, if any. */
  participantOf(lessonId: string, studentId: string): LessonParticipant | undefined;
  /** Items of a participant by `order` (main part first, then the extra part). */
  items(participantId: string): LessonAssignmentItem[];
  item(id: string | null | undefined): LessonAssignmentItem | undefined;
  /** Submissions of an item, `submittedAt` asc. */
  submissions(itemId: string): LessonItemSubmission[];
  /** The newest submission of an item. */
  latestSubmission(itemId: string): LessonItemSubmission | undefined;
  submissionPhotos(submissionId: string): LessonSubmissionPhoto[];
  /** COMPUTED status of a lesson at "now" (`deriveLessonStatus`) — what every response carries. */
  lessonStatus(lesson: Pick<Lesson, "startsAt" | "durationMinutes" | "status" | "finishedAt">): DerivedLessonStatus;
  /** A participant whose plan is neither ready nor failed (`planGeneratedAt` and `planError` both null). */
  isPlanPending(participant: LessonParticipant): boolean;

  // ── calls and notifications
  /** Call journal of a student, newest first (`calledAt` desc, then `createdAt` desc). */
  callsOfStudent(studentId: string): ParentCallLog[];
  /** Notifications of a user, newest first. */
  notificationsOfUser(userId: string): Notification[];
}

export function createQueries(core: MockCore): MockQueries {
  const { store } = core;

  const topicsOrdered = () =>
    store.topics.all().sort((left, right) => left.displayOrder - right.displayOrder || left.createdAt.localeCompare(right.createdAt));

  const numbersOfTopic = (topicId: string) =>
    store.numbers.by("topicId", topicId).sort((left, right) => left.displayOrder - right.displayOrder || compareHomeworkNumbers(left.number, right.number));

  const homeworkNumbers = (assignmentId: string) => {
    const numbers: TopicHomeworkNumber[] = [];
    for (const link of store.homeworkNumbers.by("assignmentId", assignmentId)) {
      const number = store.numbers.get(link.homeworkNumberId);
      if (number) numbers.push(number);
    }
    return numbers.sort((left, right) => compareHomeworkNumbers(left.number, right.number));
  };

  const homeworkChecks = (assignmentId: string) => store.homeworkChecks.by("assignmentId", assignmentId).sort(byCreatedDesc);

  const submissions = (itemId: string) =>
    store.submissions.by("itemId", itemId).sort((left, right) => left.submittedAt.localeCompare(right.submittedAt));

  const lessonsWhere = (rows: Lesson[], kind: LessonKind) => rows.filter((lesson) => lesson.kind === kind).sort(byCreatedDesc);

  const favoriteIds = (teacherId: string) => new Set(store.favorites.by("teacherId", teacherId).map((row) => row.studentId));

  const coTeacherIds = (lessonId: string) =>
    store.coTeachers
      .by("lessonId", lessonId)
      .sort((left, right) => byCreatedAsc(left, right) || left.teacherId.localeCompare(right.teacherId))
      .map((row) => row.teacherId);

  /** Asked for every row of a list against every student: a key is made once per name. */
  const nameKeys = new Map<string, string>();
  const nameKey = (name: string) => {
    const known = nameKeys.get(name);
    if (known !== undefined) return known;
    const key = personNameKey(name);
    nameKeys.set(name, key);
    return key;
  };

  const studentById = (id: string | null | undefined) => {
    const user = store.users.get(id);
    return user && user.role === "STUDENT" ? user : undefined;
  };

  /** `teacherFocusStudentsWhere` for any staff user: favorites ∪ students of his upcoming led lessons. */
  const teacherFocus = (viewerId: string): Set<string> => {
    const now = core.now();
    const ledLessonIds = new Set([
      ...store.lessons.by("teacherId", viewerId).map((lesson) => lesson.id),
      ...store.coTeachers.by("teacherId", viewerId).map((row) => row.lessonId),
    ]);
    const lessons = [];
    for (const lessonId of ledLessonIds) {
      const lesson = store.lessons.get(lessonId);
      if (!lesson) continue;
      const coIds = coTeacherIds(lesson.id);
      if (!isTeacherFocusLesson(lesson, coIds, viewerId, now)) continue;
      lessons.push({ ...lesson, coTeacherIds: coIds, studentIds: store.participants.by("lessonId", lesson.id).map((row) => row.studentId) });
    }
    return new Set(teacherFocusStudentIds(viewerId, favoriteIds(viewerId), lessons, now));
  };

  const teacherMarks = (studentId: string, homeworkNumberIds: readonly string[]): TeacherMark[] => {
    const numbers = new Set(homeworkNumberIds);
    return (
      store.progressEvents
        .by("studentId", studentId)
        .filter((event) => event.source === "teacher" && numbers.has(event.homeworkNumberId))
        // Of two marks at one instant the one written later is newer: a clock of tests does not move by itself.
        .reverse()
        .sort(byCreatedDesc)
        .map((event) => ({
          homeworkNumberId: event.homeworkNumberId,
          createdAt: new Date(event.createdAt),
          status: event.status,
          context: { assignmentId: event.context.assignmentId, photosSeenAt: event.context.photosSeenAt },
        }))
    );
  };

  const attachedAt = (assignmentId: string) => store.homeworkPhotos.by("assignmentId", assignmentId).map((photo) => new Date(photo.createdAt));

  const homeworkReview = (assignmentId: string): TeacherReview | null => {
    const assignment = store.homeworks.get(assignmentId);
    if (!assignment) return null;
    const numberIds = store.homeworkNumbers.by("assignmentId", assignmentId).map((link) => link.homeworkNumberId);
    return teacherReviewOf(teacherMarks(assignment.studentId, numberIds), assignmentId, numberIds);
  };

  /**
   * When the number was judged last, ms: 0 — not known, which is old. «Неверно» over a red that stands already writes nothing (`unchanged` of the
   * policy), so `statusChangedAt` alone would call the verdict of today's check an old mark; the history has it.
   */
  const judgedAt = (studentId: string, homeworkNumberId: string): number => {
    const changedAt = store.statuses.findUnique("studentNumber", `${studentId}|${homeworkNumberId}`)?.statusChangedAt;
    const verdicts = store.progressEvents
      .by("studentId", studentId)
      .filter((event) => event.homeworkNumberId === homeworkNumberId && event.requestedStatus !== null)
      .map((event) => Date.parse(event.createdAt));
    return Math.max(0, changedAt ? Date.parse(changedAt) : 0, ...verdicts);
  };

  /**
   * A teacher has looked at photos of THIS homework. Not `homeworkReview(…) !== null`: a mark he made from no card counts for every homework with the
   * number, one of last month, too, and a mark from the card of a homework nobody has sent anything for has seen nothing (`seenUntil` is zero).
   */
  const hasTeacherSeenPhotos = (assignment: HomeworkAssignment): boolean => {
    const review = homeworkReview(assignment.id);
    if (review === null || review.seenUntil.getTime() <= Date.parse(assignment.createdAt)) return false;
    return (
      attachedAt(assignment.id).some((at) => at <= review.seenUntil) ||
      // A finished check has taken its photos along (they lie in its history).
      store.homeworkChecks.by("assignmentId", assignment.id).some((check) => Date.parse(check.createdAt) <= review.markedAt.getTime())
    );
  };

  /**
   * A check of THIS homework has said «неверно» of the number. Asked of the check itself and not of the history alone: the verdict on a red that stands
   * already may have left no row there.
   */
  const isFoundWrong = (assignmentId: string, homeworkNumberId: string): boolean =>
    store.homeworkChecks
      .by("assignmentId", assignmentId)
      .some(
        (check) =>
          check.status === "DONE" &&
          store.homeworkCheckResults.by("checkId", check.id).some((result) => result.homeworkNumberId === homeworkNumberId && result.verdict === "INCORRECT")
      );

  return {
    user: (id) => store.users.get(id),
    student: studentById,
    teacher(id) {
      const user = store.users.get(id);
      return user && user.role === "TEACHER" ? user : undefined;
    },
    allStudents: () => store.users.by("role", "STUDENT").sort(compareByName),
    teachers: () => store.users.by("role", "TEACHER").sort(compareByName),
    visibleStudents(viewer) {
      if (viewer.role === "STUDENT") return [];
      return store.users.by("role", "STUDENT").sort(compareByName);
    },
    namesakeLogin(studentId) {
      const student = studentById(studentId);
      if (!student) return null;
      const key = nameKey(student.name);
      return store.users.by("role", "STUDENT").some((user) => user.id !== student.id && nameKey(user.name) === key) ? student.email : null;
    },
    shortNameIn(lessonId, { id, name }) {
      const pupils = store.participants.by("lessonId", lessonId).flatMap(({ studentId }) => store.users.get(studentId) ?? []);
      const at = pupils.findIndex((pupil) => pupil.id === id);
      return at < 0 ? shortPersonName(name) : shortPersonNames(pupils.map((pupil) => pupil.name))[at]!;
    },
    profile: (studentId) => store.profiles.findUnique("userId", studentId),
    favoriteIds,
    isFavorite: (teacherId, studentId) => store.favorites.findUnique("teacherStudent", `${teacherId}|${studentId}`) !== undefined,
    focusStudentIds(viewer) {
      if (viewer.role === "DEVELOPER") return new Set(store.users.by("role", "STUDENT").map((user) => user.id));
      if (viewer.role !== "TEACHER") return new Set();
      return teacherFocus(viewer.id);
    },
    callsFocusIds(viewer) {
      if (viewer.role !== "TEACHER" && viewer.role !== "DEVELOPER") return new Set();
      return teacherFocus(viewer.id);
    },

    topicsOrdered,
    topic: (id) => store.topics.get(id),
    numbersOfTopic,
    number: (id) => store.numbers.get(id),
    topicOfNumber: (homeworkNumberId) => store.topics.get(store.numbers.get(homeworkNumberId)?.topicId),
    findNumberByLabel(label, topicId) {
      const candidates = store.numbers.by("normalized", normalizeHomeworkNumber(label));
      if (topicId !== undefined) return candidates.find((number) => number.topicId === topicId);
      const order = new Map(topicsOrdered().map((topic, index) => [topic.id, index] as const));
      return candidates.sort((left, right) => (order.get(left.topicId) ?? 0) - (order.get(right.topicId) ?? 0))[0];
    },
    sortNumbers: (numbers) => [...numbers].sort((left, right) => compareHomeworkNumbers(left.number, right.number)),

    status: (studentId, homeworkNumberId) => store.statuses.findUnique("studentNumber", `${studentId}|${homeworkNumberId}`),
    statusesOfStudent: (studentId) => store.statuses.by("studentId", studentId),
    statusMap(studentId) {
      const map = new Map<string, HomeworkNumberStatus | null>();
      for (const row of store.statuses.by("studentId", studentId)) map.set(row.homeworkNumberId, row.status);
      return map;
    },
    timelineRows: (studentId) =>
      store.statuses.by("studentId", studentId).map((row) => ({ status: row.status, statusChangedAt: row.statusChangedAt, updatedAt: row.updatedAt })),
    teacherMarks,
    homeworkReview,
    isHandedIn(assignmentId) {
      const assignment = store.homeworks.get(assignmentId);
      const photos = attachedAt(assignmentId);
      if (!assignment || photos.length === 0) return false;
      return awaitsTeacherCheck(photos, assignment.deadlineAt === null ? null : new Date(assignment.deadlineAt), homeworkReview(assignmentId));
    },
    arePhotosReviewed: (assignmentId) => arePhotosReviewed(attachedAt(assignmentId), homeworkReview(assignmentId)),
    isMarkedBefore(assignmentId, homeworkNumberId) {
      const assignment = store.homeworks.get(assignmentId);
      if (!assignment) return false;
      if (store.statuses.findUnique("studentNumber", `${assignment.studentId}|${homeworkNumberId}`)?.status !== "RED") return false;
      if (judgedAt(assignment.studentId, homeworkNumberId) >= Date.parse(assignment.createdAt)) return false;
      if (isFoundWrong(assignmentId, homeworkNumberId)) return false;
      return !hasTeacherSeenPhotos(assignment);
    },

    homework: (id) => store.homeworks.get(id),
    homeworksOfStudent: (studentId) => store.homeworks.by("studentId", studentId).sort(byCreatedAsc),
    homeworkNumbers,
    homeworkPhotos: (assignmentId) => store.homeworkPhotos.by("assignmentId", assignmentId).sort(byCreatedAsc),
    homeworkChecks,
    latestHomeworkCheck: (assignmentId) => homeworkChecks(assignmentId)[0],
    activeHomeworkCheck: (assignmentId) => store.homeworkChecks.findUnique("activeSlot", `${assignmentId}|1`),
    checkResults: (checkId) => store.homeworkCheckResults.by("checkId", checkId),
    checkPhotos: (checkId) => store.homeworkCheckPhotos.by("checkId", checkId).sort((left, right) => left.order - right.order),
    homeworkOrderInTopic(assignment) {
      const sameTopic = store.homeworks
        .by("studentId", assignment.studentId)
        .filter((row) => row.topicId === assignment.topicId)
        .sort((left, right) => byCreatedAsc(left, right) || left.id.localeCompare(right.id));
      return Math.max(1, sameTopic.findIndex((row) => row.id === assignment.id) + 1);
    },
    homeworkTopics(assignment) {
      const ref = (topicId: string) => {
        const topic = store.topics.get(topicId);
        return topic ? { id: topic.id, title: topic.title } : null;
      };
      const main = ref(assignment.topicId);
      const topics = assignmentTopics(
        main,
        homeworkNumbers(assignment.id)
          .map((number) => ref(number.topicId))
          .filter((topic) => topic !== null),
      );
      return { mainTopicTitle: main?.title ?? "", topicTitle: topics.map((topic) => topic.title).join(", "), topics };
    },
    isHomeworkCompleted(assignmentId) {
      const assignment = store.homeworks.get(assignmentId);
      if (!assignment) return false;
      const links = store.homeworkNumbers.by("assignmentId", assignmentId);
      if (links.length === 0) return false;
      return links.every((link) => {
        const status = store.statuses.findUnique("studentNumber", `${assignment.studentId}|${link.homeworkNumberId}`)?.status;
        return status === "GREEN" || status === "YELLOW";
      });
    },

    lesson: (id) => store.lessons.get(id),
    lastActivityAt: (studentId) => lastActivityAt(store, studentId, core.now()),
    filterFacts(studentId) {
      const nowIso = core.nowIso();
      const solvedKeys = new Set(
        store.statuses
          .by("studentId", studentId)
          .filter((row) => row.status === "GREEN" || row.status === "YELLOW")
          .map((row) => `${studentId}:${row.homeworkNumberId}`),
      );
      // The site loads only the assignments whose deadline is still ahead (`deadlineAt ≥ now`).
      const assignments = store.homeworks
        .by("studentId", studentId)
        .filter((row) => row.deadlineAt !== null && row.deadlineAt >= nowIso)
        .map((row) => ({
          studentId,
          deadlineAt: row.deadlineAt ? new Date(row.deadlineAt) : null,
          numberIds: store.homeworkNumbers.by("assignmentId", row.id).map((link) => link.homeworkNumberId),
        }));
      const due = nearestOpenHomeworkDue(assignments, solvedKeys).get(studentId);
      return { lastActiveAt: lastActivityAt(store, studentId, core.now()), openHomeworkDueAt: due ? due.toISOString() : null };
    },
    nextLessonAt(studentId, now = core.now(), ledBy) {
      const until = now + NEXT_LESSON_WINDOW_MS;
      let earliest: number | null = null;
      for (const participant of store.participants.by("studentId", studentId)) {
        const lesson = store.lessons.get(participant.lessonId);
        if (!lesson || lesson.kind !== "LESSON" || lesson.finishedAt !== null || lesson.startsAt === null) continue;
        if (ledBy !== undefined && lesson.teacherId !== ledBy && !coTeacherIds(lesson.id).includes(ledBy)) continue;
        const start = new Date(lesson.startsAt).getTime();
        if (!Number.isFinite(start) || start <= now || start > until) continue;
        if (earliest === null || start < earliest) earliest = start;
      }
      return earliest === null ? null : new Date(earliest).toISOString();
    },
    redCount: (studentId) => store.statuses.by("studentId", studentId).filter((row) => row.status === "RED").length,
    activeHomeworkUntil: (studentId) =>
      activeHomeworkUntil(
        store.homeworks.by("studentId", studentId).map((row) => ({
          deadlineAt: row.deadlineAt ? new Date(row.deadlineAt) : null,
          numberIds: store.homeworkNumbers.by("assignmentId", row.id).map((link) => link.homeworkNumberId),
        })),
        core.nowDate(),
      ),
    lessonsOfTeacher(teacherId, kind) {
      const rows = new Map(store.lessons.by("teacherId", teacherId).map((lesson) => [lesson.id, lesson] as const));
      for (const row of store.coTeachers.by("teacherId", teacherId)) {
        const lesson = store.lessons.get(row.lessonId);
        if (lesson) rows.set(lesson.id, lesson);
      }
      return lessonsWhere([...rows.values()], kind);
    },
    coTeacherIds,
    leaderIds: (lesson) => [...(lesson.teacherId ? [lesson.teacherId] : []), ...coTeacherIds(lesson.id).filter((id) => id !== lesson.teacherId)],
    lessonLeaders(lesson) {
      const primary = lesson.teacherId ? store.users.get(lesson.teacherId) : undefined;
      const leaders = primary && primary.role === "TEACHER" ? [primary] : [];
      for (const id of coTeacherIds(lesson.id)) {
        if (id === lesson.teacherId) continue;
        const teacher = store.users.get(id);
        if (teacher) leaders.push(teacher);
      }
      return leaders;
    },
    isLessonLedBy: (lesson, teacherId) => lesson.teacherId === teacherId || coTeacherIds(lesson.id).includes(teacherId),
    joinRequests: (lessonId) => store.joinRequests.by("lessonId", lessonId).sort((left, right) => byCreatedAsc(left, right) || left.id.localeCompare(right.id)),
    joinRequestOf: (lessonId, studentId) => store.joinRequests.findUnique("lessonStudent", `${lessonId}|${studentId}`),
    lessonsOfStudent(studentId, kind) {
      const lessons: Lesson[] = [];
      for (const participant of store.participants.by("studentId", studentId)) {
        const lesson = store.lessons.get(participant.lessonId);
        if (lesson) lessons.push(lesson);
      }
      return lessonsWhere(lessons, kind);
    },
    participants(lessonId) {
      const name = (participant: LessonParticipant) => store.users.get(participant.studentId)?.name ?? "";
      return store.participants.by("lessonId", lessonId).sort((left, right) => name(left).localeCompare(name(right), "ru"));
    },
    participant: (id) => store.participants.get(id),
    participantOf: (lessonId, studentId) => store.participants.findUnique("lessonStudent", `${lessonId}|${studentId}`),
    items: (participantId) => store.lessonItems.by("participantId", participantId).sort((left, right) => left.order - right.order),
    item: (id) => store.lessonItems.get(id),
    submissions,
    latestSubmission(itemId) {
      const rows = submissions(itemId);
      return rows[rows.length - 1];
    },
    submissionPhotos: (submissionId) => store.submissionPhotos.by("submissionId", submissionId).sort((left, right) => left.order - right.order),
    lessonStatus: (lesson) => deriveLessonStatus(lesson, core.now()),
    isPlanPending: (participant) => participant.planGeneratedAt === null && participant.planError === null,

    callsOfStudent: (studentId) =>
      store.parentCalls.by("studentId", studentId).sort((left, right) => right.calledAt.localeCompare(left.calledAt) || right.createdAt.localeCompare(left.createdAt)),
    notificationsOfUser: (userId) => store.notifications.by("userId", userId).sort(byCreatedDesc),
  };
}
