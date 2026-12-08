// Ported 1:1 from the site (lib/lesson-leaders.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
/*
 * Ведущие занятия. Lesson.teacherId — основной ведущий (создал занятие или взял его
 * первым), LessonCoTeacher — учителя, присоединившиеся к занятию. Права на доску урока
 * у всех ведущих одинаковые, поэтому доступ учителя к уроку везде проверяется одним
 * условием lessonLedBy, а не сравнением с teacherId.
 */

/** Больше ведущих на одном занятии не бывает; предел защищает от случайного «все учителя школы». */
export const MAX_LESSON_LEADERS = 10;

/**
 * Занятия, которые ведёт учитель: основным ведущим или соведущим.
 * [MOBILE] a predicate instead of the site's Prisma `where`: the mock passes the lesson's co-leader ids.
 */
export function isLessonLedBy(lesson: { teacherId: string | null; coTeacherIds: readonly string[] }, teacherId: string): boolean {
  return lesson.teacherId === teacherId || lesson.coTeacherIds.includes(teacherId);
}

/** Все ведущие занятия по порядку: основной первым, дальше соведущие в порядке присоединения. */
export function lessonLeaderIds(lesson: { teacherId: string | null; coTeacherIds: readonly string[] }): string[] {
  const ids = lesson.teacherId ? [lesson.teacherId, ...lesson.coTeacherIds] : [...lesson.coTeacherIds];

  return Array.from(new Set(ids));
}
