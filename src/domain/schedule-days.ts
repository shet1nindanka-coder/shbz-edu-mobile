// The days of a «Расписание», one set of rules for the student and the staff (test people, round 4): where the button of an empty
// day leads, in what order the lessons of today stand, which rows of a list of many days say their day. Days are
// day keys «2026-12-27» of the device zone. No React — tests/domain-schedule-days.test.ts.
import type { DerivedLessonStatus } from "./lesson-status";
import { DAY_MS, addDaysToDayKey } from "./moscow-time";
import { zonedDayKey, type DisplayZone } from "./time-zone";

/**
 * The day «Ближайшее — …» of an empty day leads to. From a day that is not over: the first one with something AFTER it, else the
 * last one before it, but not earlier than today — counted from today alone, it led from 31 December back to the 26th past the
 * lesson of tomorrow. From a day that is over: the nearest from today on. Null: nothing is ahead. Never the picked day itself.
 */
export function jumpDay(dayKeys: Iterable<string>, pickedKey: string, todayKey: string): string | null {
  const days = [...dayKeys].filter((key) => key >= todayKey && key !== pickedKey).sort();
  return days.find((key) => key > pickedKey) ?? days.at(-1) ?? null;
}

/** The past a schedule of the server holds: 45 days, and the 150 newest lessons that have begun (`getSchedule` of a student and of a teacher). */
const HELD_PAST_MS = 45 * DAY_MS;
const HELD_PAST_LESSONS = 150;

/**
 * The first day whose lessons are all in the schedule: the one it begins in may have had others in its morning. «В этот день ничего нет» was said
 * of every day of June, and «Мои прошедшие занятия» simply ended (Полина, Саша, round 9). `lessons` — as the server has sent them: a running one takes
 * a place among the 150, and with two of them on the days the server had cut off were called empty.
 */
export function scheduleReach(lessons: readonly LessonOfToday[], now: number, zone: DisplayZone): string {
  const begun = lessons.flatMap((lesson) => (lesson.startsAt !== null && Date.parse(lesson.startsAt) < now ? [Date.parse(lesson.startsAt)] : []));
  return addDaysToDayKey(zonedDayKey(begun.length < HELD_PAST_LESSONS ? now - HELD_PAST_MS : Math.min(...begun), zone), 1);
}

/** So many lessons that are over are worth a fold: one row in its place says more than «Прошедшие занятия (1)». */
const FOLDED_FROM = 2;

type LessonOfToday = { status: DerivedLessonStatus; startsAt: string | null };

export type TodayOrder<T> = {
  /** What is on — the viewer's own before the others' — then what is still ahead; each by time. */
  ahead: T[];
  /** What is over, by time. */
  over: T[];
  /** What is over stands behind one fold: there are several of them, and something else to look at. */
  folds: boolean;
};

/**
 * THE order of every list of today: what is on → what is ahead → what is over. By time alone the running lesson stood under the
 * finished ones of the morning; and on two pages of the app the same day began with different lessons.
 */
export function todayOrder<T extends LessonOfToday>(lessons: readonly T[], isOwn: (lesson: T) => boolean = () => false): TodayOrder<T> {
  // A lesson without a time has no place among the hours: after all that have one.
  const at = (lesson: T) => (lesson.startsAt === null ? Number.POSITIVE_INFINITY : new Date(lesson.startsAt).getTime());
  const byTime = (left: T, right: T) => (at(left) === at(right) ? 0 : at(left) - at(right));
  const running = lessons.filter((lesson) => lesson.status === "ACTIVE").sort((left, right) => Number(isOwn(right)) - Number(isOwn(left)) || byTime(left, right));
  const coming = lessons.filter((lesson) => lesson.status === "PLANNED").sort(byTime);
  const over = lessons.filter((lesson) => lesson.status === "FINISHED").sort(byTime);
  const ahead = [...running, ...coming];
  return { ahead, over, folds: over.length >= FOLDED_FROM && ahead.length > 0 };
}

/**
 * Which rows of a list of many days say their day (102 · 6.1): the first one, and every one whose neighbour right above is of another day — «Сегодня»
 * stood seven times in a list of seven (Игорь). Only that one row is asked, so a list that goes back to an earlier day («Можно вести») writes it again.
 * Called once per PART of a list: under a new title the day is said anew. The spoken name of a row begins with its day always.
 */
export function dayOnce<T>(rows: readonly T[], dayKeyOf: (row: T) => string): boolean[] {
  const keys = rows.map(dayKeyOf);
  return keys.map((key, index) => index === 0 || key !== keys[index - 1]);
}
