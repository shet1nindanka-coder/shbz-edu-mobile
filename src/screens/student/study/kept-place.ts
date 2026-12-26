// Where the student is on «Расписание», for a window that becomes another layout: a tablet that is split has one page in the place of two
// panels, and back. No React: unit-tested in tests/student-schedule-model.test.ts.

/** A part of the page: the panel of the picked day, «Можно записаться», «Мои прошедшие занятия». */
export type SchedulePart = "day" | "signUp" | "past";

export type SchedulePlace = SchedulePart | "top";

/** Something that scrolls: the page of a phone, or one of the two panels; `parts` — with their top edges in the window. */
export type ScheduleScroller = { top: number; height: number; scrolled: number; parts: readonly { part: SchedulePart; top: number }[] };

/** Less than this is a page that stands at its beginning. */
const AT_TOP = 8;

/**
 * What he was at: the last part whose beginning has come over the middle of a scroller that he has scrolled — the lists of a tablet are
 * asked before its month, which shows the picked day by itself. Else the day, when he has picked one or unfolded something in it.
 */
export function schedulePlaceOf(scrollers: readonly ScheduleScroller[], dayTouched: boolean): SchedulePlace {
  for (const { top, height, scrolled, parts } of scrollers) {
    if (scrolled <= AT_TOP) continue;
    const seen = parts.filter((entry) => entry.top <= top + height / 2).sort((left, right) => left.top - right.top);
    const last = seen.at(-1);
    if (last) return last.part;
  }
  return dayTouched ? "day" : "top";
}
