// [MOBILE] Pure predicates of lib/teacher-students.ts (`upcomingLessonStudentsWhere`,
// `teacherFocusStudentsWhere`, `teacherLessonsFilterWhere`): the site builds Prisma conditions, the mock
// filters store rows with these. The window and its constants live in ./student-list (as on the site).
//
// «Фокус» учителя — избранные и ученики его занятий (основным ведущим или соведущим), которые идут
// сейчас или начнутся в ближайшие 7 дней. Это не право доступа, а область по умолчанию.
import { upcomingLessonStartWindow } from "./student-list";

/** The fields of a stored lesson the focus rules read. */
export type FocusLesson = {
  kind: string;
  teacherId: string | null;
  startsAt: Date | string | null;
  finishedAt: Date | string | null;
};

/** `lessonLedBy(teacherId)`: the primary leader or one of the co-leaders. */
export function lessonLedByTeacher(
  lesson: { teacherId: string | null },
  coTeacherIds: readonly string[],
  teacherId: string
): boolean {
  return lesson.teacherId === teacherId || coTeacherIds.includes(teacherId);
}

/** A not finished LESSON whose start lies in `upcomingLessonStartWindow(now)` (leader not checked). */
export function isUpcomingFocusLesson(lesson: FocusLesson, now: number = Date.now()): boolean {
  if (lesson.kind !== "LESSON" || lesson.finishedAt !== null || lesson.startsAt === null) {
    return false;
  }

  const start = new Date(lesson.startsAt).getTime();

  if (!Number.isFinite(start)) {
    return false;
  }

  const window = upcomingLessonStartWindow(now);

  return start >= window.from.getTime() && start <= window.to.getTime();
}

/** The lesson counts for the teacher's focus: led or co-led by him and upcoming (see above). */
export function isTeacherFocusLesson(
  lesson: FocusLesson,
  coTeacherIds: readonly string[],
  teacherId: string,
  now: number = Date.now()
): boolean {
  return lessonLedByTeacher(lesson, coTeacherIds, teacherId) && isUpcomingFocusLesson(lesson, now);
}

/**
 * `teacherFocusStudentsWhere` over plain data: favourites ∪ participants of the teacher's focus lessons.
 * `lessons` carry their co-leader ids and participant student ids.
 */
export function teacherFocusStudentIds(
  teacherId: string,
  favoriteStudentIds: Iterable<string>,
  lessons: Iterable<FocusLesson & { coTeacherIds: readonly string[]; studentIds: readonly string[] }>,
  now: number = Date.now()
): Set<string> {
  const ids = new Set(favoriteStudentIds);

  for (const lesson of lessons) {
    if (isTeacherFocusLesson(lesson, lesson.coTeacherIds, teacherId, now)) {
      lesson.studentIds.forEach((id) => ids.add(id));
    }
  }

  return ids;
}

/** `teacherLessonsFilterWhere` as a predicate: "has" — leads (or co-leads) a focus lesson; "none" — the opposite. */
export function matchesTeacherLessonsFilter(
  filter: "has" | "none" | null | undefined,
  teacherId: string,
  lessons: Iterable<FocusLesson & { coTeacherIds: readonly string[] }>,
  now: number = Date.now()
): boolean {
  if (!filter) {
    return true;
  }

  let leadsSoon = false;

  for (const lesson of lessons) {
    if (isTeacherFocusLesson(lesson, lesson.coTeacherIds, teacherId, now)) {
      leadsSoon = true;
      break;
    }
  }

  return filter === "has" ? leadsSoon : !leadsSoon;
}
