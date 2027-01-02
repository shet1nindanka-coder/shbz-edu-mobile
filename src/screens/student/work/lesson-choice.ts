// [MOBILE] Two lessons of one pupil at the same hour (102 · 4.14): which of them «Занятие» shows, when it asks him, and what his press means.
// The server alone picked before, and a press he had never made marked him present. Pure; the table of cases — tests/student-lesson-choice.test.ts.
import type { ScheduleLessonDto } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { LESSON_OPEN_AFTER_MS } from '@/domain/lesson-status';
import { lessonPhase, pickFollowingLesson, pickNextLesson, type LessonPhase } from '@/domain/schedule-view';
import type { DisplayZone } from '@/domain/time-zone';
import { format, type Locale } from '@/lib/i18n';

type Timed = Pick<ScheduleLessonDto, 'id' | 'startsAt' | 'durationMinutes' | 'status' | 'openForWork' | 'enrolled'>;

/** A lesson of his own he can enter now: five minutes before its start, while it is on, and the twenty minutes after its end. */
export type OpenLesson<T = ScheduleLessonDto> = { lesson: T; phase: Exclude<LessonPhase, 'upcoming'> };

const startOf = (lesson: Timed) => Date.parse(lesson.startsAt);
const endOf = (lesson: Timed) => startOf(lesson) + Math.max(0, lesson.durationMinutes) * 60_000;
/** By the timetable; one that ends when the other begins is no clash. */
const goTogether = (left: Timed, right: Timed) => startOf(left) < endOf(right) && startOf(right) < endOf(left);
/** It is on, or about to begin; over its end it only takes what is left to hand in. */
const isOn = ({ phase }: OpenLesson<Timed>) => phase !== 'overtime';
const own = <T extends Timed>(lessons: readonly T[]) => lessons.filter((lesson) => lesson.enrolled);

/** His open lessons, by their start. `now` is the server's. */
export function openOwnLessons<T extends Timed>(lessons: readonly T[], now: number): OpenLesson<T>[] {
  return own(lessons)
    .flatMap((lesson): OpenLesson<T>[] => {
      const phase = lessonPhase(lesson, now);
      return phase === null || phase === 'upcoming' ? [] : [{ lesson, phase }];
    })
    .sort((left, right) => startOf(left.lesson) - startOf(right.lesson) || left.lesson.id.localeCompare(right.lesson.id));
}

/** The lesson of the tab and of the cards of «Обзор» and «Расписание»: the one he has chosen, while it is open; else the server's own pick, or the next one ahead. */
export function tabLesson<T extends Timed>(lessons: readonly T[], chosen: string | null, now: number): { lesson: T; phase: LessonPhase } | null {
  return openOwnLessons(lessons, now).find(({ lesson }) => lesson.id === chosen) ?? pickNextLesson(own(lessons), now);
}

/**
 * The row under that card: another lesson of his at the same time (`sameTime`), «В это же время: …», else the one after it, «Потом: …». Of two at once
 * the other one may have begun before the chosen one, so the time after it is not asked first.
 */
export function lessonUnderTab<T extends Timed>(lessons: readonly T[], shown: T, now: number): { lesson: T; sameTime: boolean } | null {
  const mine = own(lessons);
  const [beside] = mine
    .filter((lesson) => {
      const phase = lessonPhase(lesson, now);
      return lesson.id !== shown.id && phase !== null && phase !== 'overtime' && goTogether(lesson, shown);
    })
    .sort((left, right) => startOf(left) - startOf(right));
  if (beside) return { lesson: beside, sameTime: true };
  const following = pickFollowingLesson(mine, shown, now);
  return following && { lesson: following, sameTime: false };
}

/** Two of these are at the same time, and both are on or about to begin: one cannot be at both. */
function compete(open: readonly OpenLesson<Timed>[]): boolean {
  const on = open.filter(isOn);
  return on.some(({ lesson }, index) => on.slice(index + 1).some((other) => goTogether(lesson, other.lesson)));
}

/**
 * Whether the tab asks «Какое занятие открыть?» in the place of a lesson. `active` — what the server would open. Not when he has chosen (a choice of a lesson that
 * is over is none), not when he has entered that lesson already, and never over a page that stands in front of him (`standing`): what he has
 * on the screen stays. One lesson after another needs no question. A lesson the schedule does not know cannot be named in it — then it opens.
 */
export function asksWhichLesson(
  open: readonly OpenLesson<Timed>[],
  { active, chosen, standing }: { active: { lessonId: string; joinedAt: string | null }; chosen: string | null; standing: string | null },
): boolean {
  const isOpen = (id: string | null) => open.some(({ lesson }) => lesson.id === id);
  return active.joinedAt === null && active.lessonId !== standing && !isOpen(chosen) && isOpen(active.lessonId) && compete(open);
}

/**
 * The page in front of him would be followed by the question: two others compete, and when this lesson ends the server picks one of them, which he has not
 * entered. So this page is kept as if he had chosen it, until it closes.
 */
export function keepsOpenPage(open: readonly OpenLesson<Timed>[], lessonId: string): boolean {
  return compete(open.filter(({ lesson }) => lesson.id !== lessonId));
}

/**
 * Whether his press on a lesson — a row, «Перейти к занятию», a link — is a choice that is kept until it closes. It is none where the server opens that very
 * lesson anyway and nothing goes on beside it: with lessons one after another the next one takes the tab at its start, and whoever had come by the button
 * would have missed its first twenty minutes.
 */
export function isKeptChoice(open: readonly OpenLesson<Timed>[], lessonId: string, now: number): boolean {
  const pressed = open.find(({ lesson }) => lesson.id === lessonId);
  if (!pressed) return true;
  if (open.some((other) => other !== pressed && isOn(other) && goTogether(other.lesson, pressed.lesson))) return true;
  return pickNextLesson(
    open.map(({ lesson }) => lesson),
    now,
  )?.lesson.id !== lessonId;
}

/**
 * When the server's own pick goes over from this lesson to another one: at the start of the next one while this one is over, or at its end while
 * another one is on. Null — not by the schedule. `since` — when the server gave this lesson.
 */
export function tabTurnsAt(lessons: readonly Timed[], lessonId: string, since: number): number | null {
  const mine = own(lessons);
  const moments = mine.flatMap((lesson) => [startOf(lesson), endOf(lesson)]).filter((moment) => moment > since);
  return moments.sort((left, right) => left - right).find((moment) => (pickNextLesson(mine, moment)?.lesson.id ?? lessonId) !== lessonId) ?? null;
}

/**
 * What to do with `?lesson=` of a link: `open` — that lesson is open for him, it is what he has come for; `wait` — the schedule is being read (`reading`)
 * and may bring it; `ignore` — it is not open now, or the schedule could not be read: the plain tab.
 */
export function linkedLesson(lessons: readonly Timed[], lessonId: string | undefined, now: number, reading: boolean): 'open' | 'wait' | 'ignore' {
  if (lessonId === undefined) return 'ignore';
  if (openOwnLessons(lessons, now).some(({ lesson }) => lesson.id === lessonId)) return 'open';
  // «Занятие через 10 минут», pressed at once: it is his and not open yet, and the read that is on its way will not change that.
  return reading && !own(lessons).some(({ id }) => id === lessonId) ? 'wait' : 'ignore';
}

/** «Идёт до 17:40», «Начнётся в 16:40», and in its last twenty minutes «Можно досдать до 18:00». `texts` — `m.studentWork.lesson`. */
export function openLessonState(
  { lesson, phase }: OpenLesson<Timed>,
  locale: Locale,
  zone: DisplayZone,
  texts: { liveUntil: string; starts: string; handInUntil: string },
): string {
  const [text, moment] =
    phase === 'entry' ? [texts.starts, startOf(lesson)] : phase === 'live' ? [texts.liveUntil, endOf(lesson)] : [texts.handInUntil, endOf(lesson) + LESSON_OPEN_AFTER_MS];
  return format(text, { time: formatInZone(new Date(moment), 'time', locale, zone) ?? '' });
}
