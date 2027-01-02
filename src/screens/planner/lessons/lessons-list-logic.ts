// Pure rules of the lessons list (93-sync-lessons §2.4; 98 §3.5): which section a lesson belongs to and in which order — the
// sections have no captions, they are one list and the fold under it. What a row shows is shared: `@/components/lesson-row`. No
// React, no RN imports — unit-tested in tests/planner-lessons.test.ts.
import type { DerivedLessonStatus, LessonListItem, LessonListQuery } from '@/api/types';
import { isUntimedLesson, lessonRunning } from '@/components/lesson-row/logic';
import { LESSON_LIST_STEP } from '@/domain/lesson-list';
import { deriveLessonStatus } from '@/domain/lesson-status';
import { toEpochMs } from '@/domain/moscow-time';
import { todayOrder } from '@/domain/schedule-days';
import { DEVICE_ZONE, zonedDayKey, type DisplayZone } from '@/domain/time-zone';
import { whiteboardWindow } from '@/domain/whiteboard';

export type LessonSectionKey = 'untimed' | 'today' | 'upcoming' | 'past';

export type LessonSection = { key: LessonSectionKey; lessons: LessonListItem[] };

/** "Lesson date" of the site: the scheduled start, or the creation time of an unscheduled lesson. */
export function lessonDateOf(lesson: Pick<LessonListItem, 'startsAt' | 'createdAt'>): string {
  return lesson.startsAt ?? lesson.createdAt;
}

/**
 * The site's sections, empty ones dropped (93-sync-lessons §2.4): «Без времени» (no start, not finished,
 * newest first) → «Сегодня» (the day of the start in the device zone is today) → «Ближайшие» (not today, not finished,
 * ascending: a lesson that runs over midnight heads it) → «Прошедшие» (not today, finished, descending; one that never had a time
 * by its creation, and never among today's: the server counts it with the earlier ones). The
 * server reads past lessons only when they are asked for (95-sync-lessons §2.1), so «Прошедшие» holds just the portion
 * on the screen. [MOBILE] Today begins with what is on and what is still ahead (`todayOrder`), what is over stands after it, the last one
 * first: the site has them by time, and in the evening the running lesson was the fourth row of a phone. Today's is told by the clock: a
 * phone taken out hours later shows the old answer first, and the places given out by it would stay (`useStableGroups`).
 */
export function groupLessons(lessons: readonly LessonListItem[], now: number, zone: DisplayZone = DEVICE_ZONE): LessonSection[] {
  const todayKey = zonedDayKey(now, zone);
  const untimed: LessonListItem[] = [];
  const today: LessonListItem[] = [];
  const upcoming: LessonListItem[] = [];
  const past: LessonListItem[] = [];

  for (const lesson of lessons) {
    if (isUntimedLesson(lesson)) untimed.push(lesson);
    else if (lesson.startsAt !== null && zonedDayKey(lesson.startsAt, zone) === todayKey) today.push(lesson);
    else if (lesson.status === 'FINISHED') past.push(lesson);
    else upcoming.push(lesson);
  }

  const ascending = (left: LessonListItem, right: LessonListItem) =>
    toEpochMs(lessonDateOf(left)) - toEpochMs(lessonDateOf(right)) || left.id.localeCompare(right.id);

  untimed.sort((left, right) => toEpochMs(right.createdAt) - toEpochMs(left.createdAt) || left.id.localeCompare(right.id));
  const { ahead, over } = todayOrder(today.sort(ascending).map((lesson) => ({ lesson, startsAt: lesson.startsAt, status: statusNow(lesson, now) })));
  upcoming.sort(ascending);
  past.sort((left, right) => ascending(right, left));

  const sections: LessonSection[] = [
    { key: 'untimed', lessons: untimed },
    { key: 'today', lessons: [...ahead.map((entry) => entry.lesson), ...over.map((entry) => entry.lesson).sort((left, right) => ascending(right, left))] },
    { key: 'upcoming', lessons: upcoming },
    { key: 'past', lessons: past },
  ];
  return sections.filter((section) => section.lessons.length > 0);
}

/** The status of a lesson at this moment: the answer it came with may be hours old. One the teacher has finished early stays finished. */
function statusNow(lesson: Pick<LessonListItem, 'startsAt' | 'durationMinutes' | 'status'>, now: number): DerivedLessonStatus {
  return lesson.status === 'FINISHED' ? 'FINISHED' : deriveLessonStatus(lesson, now);
}

/**
 * [MOBILE] (102 · 4.5) Where a lesson of today stands in «Занятия»: with what is ahead; after it, with «Завершено», while its whiteboard is still
 * open — in the hour after the end its homework is given and its marks are corrected, and behind thirty coming lessons and a fold it would be
 * lost; else under «Прошедшие занятия», as every other lesson that is over. It keeps the place it was first seen in for the whole visit
 * (`useStableGroups`, `useVisit`).
 */
export type TodayPlace = 'ahead' | 'recent' | 'past';

export function todayPlace(lesson: Pick<LessonListItem, 'startsAt' | 'durationMinutes' | 'status'>, now: number): TodayPlace {
  if (statusNow(lesson, now) !== 'FINISHED') return 'ahead';
  const board = whiteboardWindow(lesson);
  return board !== null && now < board.closesAt.getTime() ? 'recent' : 'past';
}

/**
 * Whether the server has counted this lesson in `pastTotal`, which it does of everything that was over before the day of its answer began. Today's
 * ones are in the answer whole and in no figure: «Прошедшие занятия (19)» adds them up.
 */
export function isCountedAsPast(lesson: Pick<LessonListItem, 'startsAt' | 'status'>, serverNow: string, zone: DisplayZone = DEVICE_ZONE): boolean {
  return lesson.status === 'FINISHED' && (lesson.startsAt === null || zonedDayKey(lesson.startsAt, zone) < zonedDayKey(serverNow, zone));
}

/**
 * The lesson the panel of a tablet opens on: the one that runs, else the next that has a time, else the first row. An untimed lesson
 * heads the list, and the panel showed it while another one was on.
 */
export function openedLesson<T extends Pick<LessonListItem, 'status' | 'startsAt' | 'durationMinutes'>>(ordered: readonly T[], now: number): T | null {
  return (
    ordered.find((lesson) => lessonRunning(lesson, now)) ??
    ordered.find((lesson) => lesson.startsAt !== null && lesson.status !== 'FINISHED') ??
    ordered[0] ??
    null
  );
}

/** Portions of the list on the screen; `past: 0` — the past lessons are folded and are not read at all (owner 23.12.2026). */
export type LessonPortions = { upcoming: number; past: number };

/** The query of `listLessons` for these portions. */
export function lessonListQuery(show: LessonPortions): LessonListQuery {
  return show.past > 0 ? { upcoming: show.upcoming, past: show.past } : { upcoming: show.upcoming };
}

/** What is left when no lesson is ahead and none has just ended: past ones, those of today among them or not; null — something is, or nothing at all. */
export type OnlyPast = 'today' | 'earlier' | null;

/**
 * How many past lessons to show: what the teacher has chosen, else folded — but without a single current lesson the section opens by
 * itself: on a tablet always, or the second panel would stand empty (design §1 rule 7), on a phone when it holds lessons of today (102 · 4.5),
 * or the page of an evening would be one closed row.
 */
export function pastPortion(chosen: number | null, tablet: boolean, onlyPast: OnlyPast): number {
  if (chosen !== null) return chosen;
  return onlyPast === 'today' || (tablet && onlyPast !== null) ? LESSON_LIST_STEP : 0;
}

/** `current` — so many rows stand over the fold, `today` — so many lessons of today are under it, `earlier` — so many of the days before. */
export type PastAnswer = { current: number; today: number; earlier: number };

export function onlyPastOf({ current, today, earlier }: PastAnswer): OnlyPast {
  if (current > 0) return null;
  return today > 0 ? 'today' : earlier > 0 ? 'earlier' : null;
}

/**
 * Whether the past section opens by itself (`onlyPast` of `pastPortion`). Only an answer that was read WITHOUT
 * the past lessons decides — `answer` is null for any other, and the decision stands. A past portion may hold a lesson that
 * is not over yet (the site's server counts a lesson that runs over midnight as a past one): read from it, «there is a
 * current lesson after all» folded the section, the answer without it opened the section again, and so without end.
 */
export function nextOnlyPast(before: OnlyPast, answer: PastAnswer | null): OnlyPast {
  return answer === null ? before : onlyPastOf(answer);
}

const STATUS_RANK: Record<DerivedLessonStatus, number> = { PLANNED: 0, ACTIVE: 1, FINISHED: 2 };

/**
 * True when the schedule has moved a lesson past the status it arrived with (a planned lesson has
 * started, a running one has ended): the list is then re-read. Only forward moves count — a lesson the
 * teacher finished early stays FINISHED although its scheduled time is not over.
 */
export function hasScheduleAdvanced(
  lessons: readonly Pick<LessonListItem, 'startsAt' | 'durationMinutes' | 'status'>[],
  now: number,
): boolean {
  return lessons.some((lesson) => {
    if (!lesson.startsAt) return false;
    const scheduled = deriveLessonStatus({ startsAt: lesson.startsAt, durationMinutes: lesson.durationMinutes, status: lesson.status }, now);
    return STATUS_RANK[scheduled] > STATUS_RANK[lesson.status];
  });
}
