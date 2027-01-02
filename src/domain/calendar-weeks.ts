// [MOBILE] The weeks a «Расписание» draws (102 · 4.9, 4.10), one rule for the student, the teacher and the developer. Every drawn week is whole: the
// days of the neighbour months are there, and pale — a lesson of 2 January was one press further in the last week of December, with an empty place
// where it stood. The site's own grid (`buildMonthWeeks` in `schedule-view.ts`) still leaves them out. Day keys «2026-12-27»; no React — unit-tested in
// tests/domain-calendar-weeks.test.ts.
import { addDaysToDayKey, dayKeyToDate, mskWeekdayIndex } from "./moscow-time";
import { dayKeyOf } from "./schedule-view";

/** A calendar month: `monthIndex` 0 – 11. */
export type CalendarMonth = { year: number; monthIndex: number };

/** Monday first, seven days in every week, never empty. */
export type CalendarWeeks = readonly (readonly string[])[];

export type CalendarWeeksOptions = {
  /**
   * The weeks before the one with this day are left out (the student's phone begins with the week of today). A day of another month cuts nothing:
   * that month is shown whole.
   */
  fromKey?: string | null;
  /** So many weeks at least: the next ones follow when the month has no more. */
  atLeast?: number;
};

const mondayOf = (dayKey: string) => addDaysToDayKey(dayKey, -mskWeekdayIndex(dayKeyToDate(dayKey)));

/** The week that begins with this Monday. */
const weekFrom = (mondayKey: string) => Array.from({ length: 7 }, (_, index) => addDaysToDayKey(mondayKey, index));

/** Whether a drawn day is of a neighbour month, not of the shown one. */
export function isOutsideMonth(dayKey: string, { year, monthIndex }: CalendarMonth): boolean {
  return dayKey.slice(0, 7) !== dayKeyOf(year, monthIndex, 1).slice(0, 7);
}

/** All weeks that have a day of `month`: four to six of them — none is added for the sake of a neighbour. */
export function calendarWeeks(month: CalendarMonth, { fromKey = null, atLeast = 0 }: CalendarWeeksOptions = {}): string[][] {
  const first = dayKeyOf(month.year, month.monthIndex, 1);
  const weeks: string[][] = [];
  let monday = mondayOf(fromKey !== null && !isOutsideMonth(fromKey, month) ? fromKey : first);
  // The week of the 1st begins in the month before, hence the first turn.
  while (weeks.length === 0 || !isOutsideMonth(monday, month) || weeks.length < atLeast) {
    weeks.push(weekFrom(monday));
    monday = addDaysToDayKey(monday, 7);
  }
  return weeks;
}

/** Whether `calendarWeeks(month, { fromKey })` leaves weeks out: there is a beginning of the month to come back to. */
export function foldsWeeks(month: CalendarMonth, fromKey: string): boolean {
  return !isOutsideMonth(fromKey, month) && mondayOf(fromKey) > mondayOf(dayKeyOf(month.year, month.monthIndex, 1));
}

/** The first and the last drawn day: what is marked on the days has to be known of all of them. */
export function drawnSpan(weeks: CalendarWeeks): { from: string; to: string } {
  const from = weeks[0]?.[0];
  const to = weeks.at(-1)?.at(-1);
  if (from === undefined || to === undefined) throw new RangeError("a calendar without weeks");
  return { from, to };
}

/** The one rule for the panel of the picked day: it stands under the grid while the day itself is seen in it. */
export function isDrawn(weeks: CalendarWeeks, dayKey: string): boolean {
  const { from, to } = drawnSpan(weeks);
  return dayKey >= from && dayKey <= to;
}

/**
 * The one rule for ‹ and › of the day, «Ближайшее — …» and links: the month turns only when the new day is not drawn, and then to the month of that
 * day. A tap in the grid never turns it: the day is where the finger is, and the next tap hits what it was aimed at.
 */
export function monthShowing(month: CalendarMonth, weeks: CalendarWeeks, dayKey: string): CalendarMonth {
  if (isDrawn(weeks, dayKey)) return month;
  const [year = 0, number = 1] = dayKey.split("-").map(Number);
  return { year, monthIndex: number - 1 };
}
