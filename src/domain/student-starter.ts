// Ported 1:1 from the site (lib/student-starter.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]. Area-only file of the student (94 R27).
/*
 * Главная нового ученика (решение владельца 09.12.2026): пока у него нет ни одного ДЗ и ни одной
 * отметки, огонёк, «Ближайшие ДЗ» и «Мой прогресс» показывали бы одни нули. Вместо них — карточка
 * «С чего начать»: ДЗ выдаст учитель, а пока можно записаться на открытое занятие. Чистая функция.
 */

export type StudentStarterInput = {
  /** Сколько ДЗ ученику выдавали за всё время (и выполненные, и текущие). */
  homeworkCount: number;
  /** Темы с отмеченными номерами («Мой прогресс»). */
  progressTopicCount: number;
  currentStreak: number;
  /** Отметки за последние 7 дней. */
  solvedThisWeek: number;
};

export function showStudentStarter(input: StudentStarterInput): boolean {
  return (
    input.homeworkCount === 0 &&
    input.progressTopicCount === 0 &&
    input.currentStreak === 0 &&
    input.solvedThisWeek === 0
  );
}
