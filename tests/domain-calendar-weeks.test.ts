// The weeks a «Расписание» draws (src/domain/calendar-weeks.ts; 102 · 4.9, 4.10).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { calendarWeeks, drawnSpan, foldsWeeks, isDrawn, isOutsideMonth, monthShowing, type CalendarMonth } from "@/domain/calendar-weeks";
import { buildMonthWeeks, dayKeyOf } from "@/domain/schedule-view";

const month = (year: number, number: number): CalendarMonth => ({ year, monthIndex: number - 1 });
const DECEMBER = month(2026, 12);
const mondays = (weeks: readonly (readonly string[])[]) => weeks.map((week) => week[0]?.slice(5));

describe("calendarWeeks", () => {
  it("draws every week whole, Monday first, with the days of the neighbour months", () => {
    // 1 December 2026 is a Tuesday, the 31st a Thursday.
    const weeks = calendarWeeks(DECEMBER);
    assert.equal(weeks.length, 5);
    assert.ok(weeks.every((week) => week.length === 7));
    assert.deepEqual(weeks[0], ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    assert.deepEqual(weeks[4], ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    assert.deepEqual(
      weeks.flat().filter((key) => isOutsideMonth(key, DECEMBER)),
      ["2026-11-30", "2027-01-01", "2027-01-02", "2027-01-03"],
    );
  });

  it("adds no row for it: as many as the grid of the site, and the same days of the month in the same places", () => {
    for (let number = 1; number <= 48; number += 1) {
      const shown = month(2025 + Math.floor((number - 1) / 12), ((number - 1) % 12) + 1);
      const site = buildMonthWeeks(shown.year, shown.monthIndex).map((week) => week.map((day) => (day === null ? null : dayKeyOf(shown.year, shown.monthIndex, day))));
      const own = calendarWeeks(shown).map((week) => week.map((key) => (isOutsideMonth(key, shown) ? null : key)));
      assert.deepEqual(own, site);
    }
  });

  it("a month of four whole weeks has no neighbours, one that ends on a Sunday none after it, the longest six rows", () => {
    assert.deepEqual(drawnSpan(calendarWeeks(month(2027, 2))), { from: "2027-02-01", to: "2027-02-28" });
    assert.deepEqual(drawnSpan(calendarWeeks(month(2027, 1))), { from: "2026-12-28", to: "2027-01-31" });
    assert.equal(calendarWeeks(month(2027, 5)).length, 6);
  });

  it("begins with the week of a day, and is never shorter than asked", () => {
    const from = (fromKey: string) => mondays(calendarWeeks(DECEMBER, { fromKey, atLeast: 4 }));
    // The first week: nothing to fold, five rows as ever — no row is taken away from the end.
    for (const key of ["2026-12-01", "2026-12-06"]) assert.deepEqual(from(key), ["11-30", "12-07", "12-14", "12-21", "12-28"]);
    assert.deepEqual(from("2026-12-07"), ["12-07", "12-14", "12-21", "12-28"]);
    // From Sunday to Monday the first row goes.
    assert.deepEqual(from("2026-12-20"), ["12-14", "12-21", "12-28", "01-04"]);
    assert.deepEqual(from("2026-12-21"), ["12-21", "12-28", "01-04", "01-11"]);
    assert.deepEqual(from("2026-12-28"), ["12-28", "01-04", "01-11", "01-18"]);
    // Without a least number the month ends where it ends.
    assert.deepEqual(mondays(calendarWeeks(DECEMBER, { fromKey: "2026-12-28" })), ["12-28"]);
    // Four rows are four rows: none is added to February.
    assert.equal(calendarWeeks(month(2027, 2), { fromKey: "2027-02-03", atLeast: 4 }).length, 4);
  });

  it("a day of another month cuts nothing, even one that stands in the grid", () => {
    const whole = calendarWeeks(DECEMBER);
    for (const fromKey of ["2026-11-30", "2027-01-02", "2026-06-10", "2027-06-10", null]) assert.deepEqual(calendarWeeks(DECEMBER, { fromKey }), whole);
  });
});

it("foldsWeeks: from the second week of the month on, and only under that month", () => {
  assert.deepEqual(["2026-12-01", "2026-12-06", "2026-12-07", "2026-12-31", "2026-11-30", "2027-01-02"].map((key) => foldsWeeks(DECEMBER, key)), [false, false, true, true, false, false]);
  // It says exactly when the two grids begin with different days.
  for (let day = 1; day <= 31; day += 1) {
    const key = dayKeyOf(2026, 11, day);
    assert.equal(foldsWeeks(DECEMBER, key), drawnSpan(calendarWeeks(DECEMBER, { fromKey: key })).from !== drawnSpan(calendarWeeks(DECEMBER)).from, key);
  }
});

it("isDrawn: the panel of a day stands while the day is in the grid, of whichever month it is", () => {
  const weeks = calendarWeeks(DECEMBER);
  assert.deepEqual(["2026-11-29", "2026-11-30", "2026-12-16", "2027-01-03", "2027-01-04"].map((key) => isDrawn(weeks, key)), [false, true, true, true, false]);
  const folded = calendarWeeks(DECEMBER, { fromKey: "2026-12-16", atLeast: 4 });
  assert.deepEqual(["2026-12-13", "2026-12-14", "2027-01-10", "2027-01-11"].map((key) => isDrawn(folded, key)), [false, true, true, false]);
});

it("monthShowing: ‹ and › of the day turn the month only past the drawn days", () => {
  const weeks = calendarWeeks(DECEMBER);
  // The very same month: nothing is drawn anew.
  assert.equal(monthShowing(DECEMBER, weeks, "2027-01-03"), DECEMBER);
  assert.equal(monthShowing(DECEMBER, weeks, "2026-11-30"), DECEMBER);
  assert.deepEqual(monthShowing(DECEMBER, weeks, "2027-01-04"), month(2027, 1));
  assert.deepEqual(monthShowing(DECEMBER, weeks, "2026-11-29"), month(2026, 11));
  // A folded week of the same month: the month stays, the page has to unfold it.
  assert.deepEqual(monthShowing(DECEMBER, calendarWeeks(DECEMBER, { fromKey: "2026-12-16", atLeast: 4 }), "2026-12-05"), DECEMBER);
});
