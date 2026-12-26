// Ported from the site (lib/teacher-home.ts): which lesson the overview shows and what stands under it. The rest of that file
// (names, the state of the sets, the overdue homework) belongs to parts of the site's card the app does not have (99 §12).
// [MOBILE] A candidate is a row of `planner.listLessons`: `participantsCount` stands for `participants.length`, and a row that came
// as FINISHED is dropped first — an early finish has no `finishedAt` on the wire. Import by path: `schedule-view` has another
// `pickNextLesson`.
import { deriveScheduledLessonStatus } from "./lesson-status";
import { zonedDayKey, type DisplayZone } from "./time-zone";

type LessonTiming = {
  startsAt: Date | string | null;
  durationMinutes: number;
  status: string;
  finishedAt?: Date | string | null;
};

/** [MOBILE] The same row, its start known: a lesson without a time is never shown here. */
export type TimedLessonOf<T extends LessonTiming> = T & { startsAt: NonNullable<T["startsAt"]> };

/** later — предстоящие занятия после показанного, по порядку: из них строки «Дальше». */
export type NextLessonPick<T extends LessonTiming> = { lesson: TimedLessonOf<T>; live: boolean; later: TimedLessonOf<T>[] };

/** Сколько занятий «Дальше сегодня» помещается под ближайшим; остальные — числом со ссылкой в расписание. */
export const LATER_LESSONS_LIMIT = 4;

/** Урок-кандидат: его время и сколько на нём учеников. */
export type NextLessonCandidate = LessonTiming & { participantsCount: number };

function startTime(lesson: LessonTiming) {
  return lesson.startsAt ? new Date(lesson.startsAt).getTime() : Number.NaN;
}

/**
 * Следующее занятие: сначала тот, что идёт сейчас по расписанию, иначе ближайший предстоящий. Уроки без времени
 * (ручные сборки) «следующими» не бывают: у них нет ни начала, ни минут урока.
 * Урок без участников (участие сняли, на открытое занятие ещё никто не записался) — тоже:
 * кнопка карточки вела бы на пустую доску, а настоящий урок пропал бы с главной.
 * later — предстоящие уроки после показанного: какие из них станут строками «Дальше», решает laterLessonRows.
 */
export function pickNextLesson<T extends NextLessonCandidate>(lessons: readonly T[], now: number): NextLessonPick<T> | null {
  const timed = lessons
    .filter(
      (lesson): lesson is TimedLessonOf<T> =>
        lesson.status !== "FINISHED" && lesson.participantsCount > 0 && Number.isFinite(startTime(lesson))
    )
    .sort((left, right) => startTime(left) - startTime(right));
  const live = timed.find((lesson) => deriveScheduledLessonStatus(lesson, now) === "ACTIVE");
  const upcoming = timed.filter((lesson) => deriveScheduledLessonStatus(lesson, now) === "PLANNED" && startTime(lesson) > now);

  if (live) {
    return { lesson: live, live: true, later: upcoming };
  }

  const [next, ...later] = upcoming;

  return next ? { lesson: next, live: false, later } : null;
}

/**
 * Строки «Дальше» под ближайшим занятием: остальные занятия сегодняшнего дня по календарю учителя — на главной
 * виден весь день, а не одно занятие (отзывы тестировщиков 24.12.2026). Сегодня больше ничего нет, а урок
 * идёт — одно ближайшее, хоть завтра: учителю в уроке важно, что потом. hidden — сколько сегодняшних не поместилось.
 * [MOBILE] a `DisplayZone` instead of an IANA name.
 */
export function laterLessonRows<T extends { startsAt: Date | string }>(
  later: readonly T[],
  { live, now, zone }: { live: boolean; now: Date | number; zone: DisplayZone }
): { rows: T[]; today: boolean; hidden: number } {
  const todayKey = zonedDayKey(now, zone);
  const today = later.filter((lesson) => zonedDayKey(lesson.startsAt, zone) === todayKey);

  if (today.length > 0) {
    const rows = today.slice(0, LATER_LESSONS_LIMIT);

    return { rows, today: true, hidden: today.length - rows.length };
  }

  return { rows: live ? later.slice(0, 1) : [], today: false, hidden: 0 };
}
