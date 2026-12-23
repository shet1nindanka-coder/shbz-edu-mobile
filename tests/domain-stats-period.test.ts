// Ported from the site (tests/stats-period.test.ts): the same cases against the ported module. [MOBILE] The site builds
// dates in the process zone (TZ=Europe/Moscow); here `msk(…)` builds the same Moscow wall-clock instants explicitly, so
// the rules are checked whatever zone the machine runs in.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import {
  boundaryDayUtc,
  dayKeyOf,
  defaultCustomDays,
  formatDayRange,
  inRange,
  journalDaysFor,
  MAX_CUSTOM_DAYS,
  parseDayKey,
  parseStatsSelection,
  rangeLastMoment,
  statsRanges,
  statsSelectionQuery,
  trendOf
} from "@/domain/stats-period";

const DAY = 24 * 60 * 60_000;
/** A Moscow wall-clock instant (UTC+3, no DST); `month` is 0-based like `new Date(…)`. */
function msk(year: number, month: number, day: number, hour = 0, minute = 0) {
  return new Date(Date.UTC(year, month, day, hour - 3, minute));
}

// Четверг, 10 декабря 2026, 14:20 по Москве.
const NOW = msk(2026, 11, 10, 14, 20);

test("parseStatsSelection: по умолчанию этот месяц, неизвестное — тоже", () => {
  assert.deepEqual(parseStatsSelection({}, NOW), { preset: "month" });
  assert.deepEqual(parseStatsSelection({ period: "30d" }, NOW), { preset: "month" });
  assert.deepEqual(parseStatsSelection({ period: "prev-week" }, NOW), { preset: "prev-week" });
  assert.deepEqual(parseStatsSelection({ period: ["week", "month"] }, NOW), { preset: "week" });
});

test("parseStatsSelection: свои даты — проверка, перестановка, будущее и длина", () => {
  assert.deepEqual(parseStatsSelection({ period: "custom", from: "2026-11-03", to: "2026-11-20" }, NOW), {
    preset: "custom",
    from: "2026-11-03",
    to: "2026-11-20"
  });
  // Без дат — с первого числа по сегодня.
  assert.deepEqual(parseStatsSelection({ period: "custom" }, NOW), { preset: "custom", ...defaultCustomDays(NOW) });
  assert.deepEqual(defaultCustomDays(NOW), { from: "2026-12-01", to: "2026-12-10" });
  // Перепутаны местами — меняем; несуществующая дата — как не указанная.
  assert.deepEqual(parseStatsSelection({ period: "custom", from: "2026-11-20", to: "2026-11-03" }, NOW), {
    preset: "custom",
    from: "2026-11-03",
    to: "2026-11-20"
  });
  assert.deepEqual(parseStatsSelection({ period: "custom", from: "2026-02-31", to: "2026-12-05" }, NOW), {
    preset: "custom",
    from: "2026-12-01",
    to: "2026-12-05"
  });
  // Конец в будущем — до сегодня; весь отрезок в будущем — один сегодняшний день.
  assert.deepEqual(parseStatsSelection({ period: "custom", from: "2026-12-01", to: "2027-01-31" }, NOW), {
    preset: "custom",
    from: "2026-12-01",
    to: "2026-12-10"
  });
  assert.deepEqual(parseStatsSelection({ period: "custom", from: "2027-01-01", to: "2027-01-31" }, NOW), {
    preset: "custom",
    from: "2026-12-10",
    to: "2026-12-10"
  });
  // Длиннее года — начало подтягивается.
  const long = parseStatsSelection({ period: "custom", from: "2020-01-01", to: "2026-12-10" }, NOW);

  assert.equal(long.preset, "custom");
  assert.equal(long.preset === "custom" && long.from, dayKeyOf(msk(2026, 11, 10 - (MAX_CUSTOM_DAYS - 1))));
});

test("parseDayKey и statsSelectionQuery", () => {
  assert.deepEqual(parseDayKey("2026-12-01"), msk(2026, 11, 1));
  assert.equal(parseDayKey("2026-13-01"), null);
  assert.equal(parseDayKey("01.12.2026"), null);
  assert.equal(parseDayKey(undefined), null);
  assert.deepEqual(statsSelectionQuery({ preset: "month" }), {});
  assert.deepEqual(statsSelectionQuery({ preset: "week" }), { period: "week" });
  assert.deepEqual(statsSelectionQuery({ preset: "custom", from: "2026-12-01", to: "2026-12-05" }), {
    period: "custom",
    from: "2026-12-01",
    to: "2026-12-05"
  });
});

test("statsRanges: этот месяц — к тому же отрезку прошлого месяца, а не к целому", () => {
  const ranges = statsRanges({ preset: "month" }, NOW);

  assert.equal(ranges.running, true);
  assert.deepEqual(ranges.current, { from: msk(2026, 11, 1), to: NOW });
  assert.deepEqual(ranges.previous, { from: msk(2026, 10, 1), to: msk(2026, 10, 10, 14, 20) });
});

test("statsRanges: 31 марта сравнивается с февралём только до его конца", () => {
  const now = msk(2027, 2, 31, 9, 0);
  const { previous } = statsRanges({ preset: "month" }, now);

  assert.deepEqual(previous, { from: msk(2027, 1, 1), to: msk(2027, 1, 28, 9, 0) });
});

test("statsRanges: прошлый месяц и прошлая неделя — целиком, к таким же целым до них", () => {
  const month = statsRanges({ preset: "prev-month" }, NOW);

  assert.equal(month.running, false);
  assert.deepEqual(month.current, { from: msk(2026, 10, 1), to: msk(2026, 11, 1) });
  assert.deepEqual(month.previous, { from: msk(2026, 9, 1), to: msk(2026, 10, 1) });

  const week = statsRanges({ preset: "prev-week" }, NOW);

  assert.deepEqual(week.current, { from: msk(2026, 10, 30), to: msk(2026, 11, 7) });
  assert.deepEqual(week.previous, { from: msk(2026, 10, 23), to: msk(2026, 10, 30) });
});

test("statsRanges: эта неделя — с понедельника, прошлая — тот же отрезок", () => {
  const { current, previous } = statsRanges({ preset: "week" }, NOW);

  assert.deepEqual(current, { from: msk(2026, 11, 7), to: NOW });
  assert.deepEqual(previous, { from: msk(2026, 10, 30), to: msk(2026, 11, 3, 14, 20) });
  assert.equal(inRange(msk(2026, 11, 3, 14, 19), previous), true);
  assert.equal(inRange(msk(2026, 11, 3, 14, 20), previous), false);
  assert.equal(inRange(null, current), false);
});

test("statsRanges: свои даты — включительно, прошлый отрезок той же длины; идущий — до сейчас", () => {
  const closed = statsRanges({ preset: "custom", from: "2026-11-01", to: "2026-11-10" }, NOW);

  assert.equal(closed.running, false);
  assert.deepEqual(closed.current, { from: msk(2026, 10, 1), to: msk(2026, 10, 11) });
  assert.deepEqual(closed.previous, { from: msk(2026, 9, 22), to: msk(2026, 10, 1) });
  assert.equal(dayKeyOf(rangeLastMoment(closed.current)), "2026-11-10");

  const running = statsRanges({ preset: "custom", from: "2026-12-08", to: "2026-12-10" }, NOW);

  assert.equal(running.running, true);
  assert.deepEqual(running.current, { from: msk(2026, 11, 8), to: NOW });
  assert.equal(running.previous.from.getTime(), msk(2026, 11, 5).getTime());
  assert.equal(
    running.previous.to.getTime() - running.previous.from.getTime(),
    running.current.to.getTime() - running.current.from.getTime()
  );
});

test("journalDaysFor и trendOf", () => {
  assert.equal(journalDaysFor(statsRanges({ preset: "week" }, NOW), NOW), 4);
  assert.equal(journalDaysFor(statsRanges({ preset: "month" }, NOW), NOW), 10);
  assert.equal(journalDaysFor({ current: { from: new Date(NOW.getTime() - 900 * DAY), to: NOW }, previous: { from: NOW, to: NOW }, running: true }, NOW), 365);
  assert.deepEqual(trendOf(12, 9), { current: 12, previous: 9, delta: 3, direction: "up" });
  assert.equal(trendOf(3, 3).direction, "same");
});

test("boundaryDayUtc: день границы как полночь UTC — подпись не съезжает в поясе читателя", () => {
  assert.equal(boundaryDayUtc(msk(2026, 11, 1)).toISOString(), "2026-12-01T00:00:00.000Z");
  assert.equal(boundaryDayUtc(rangeLastMoment({ from: msk(2026, 10, 1), to: msk(2026, 11, 1) })).toISOString(), "2026-11-30T00:00:00.000Z");
});

test("[MOBILE] границы — московские сутки в любом поясе устройства", () => {
  // Понедельник, 7 декабря, 00:30 по Москве — в UTC ещё воскресенье, 6 декабря.
  const monday = msk(2026, 11, 7, 0, 30);

  assert.deepEqual(statsRanges({ preset: "week" }, monday).current, { from: msk(2026, 11, 7), to: monday });
  // 1 января, 01:00 по Москве — в UTC ещё 31 декабря прошлого года.
  const newYear = msk(2027, 0, 1, 1, 0);

  assert.deepEqual(statsRanges({ preset: "month" }, newYear), {
    current: { from: msk(2027, 0, 1), to: newYear },
    previous: { from: msk(2026, 11, 1), to: msk(2026, 11, 1, 1, 0) },
    running: true
  });
  assert.deepEqual(statsRanges({ preset: "prev-month" }, newYear).previous, { from: msk(2026, 10, 1), to: msk(2026, 11, 1) });
  assert.equal(dayKeyOf(newYear), "2027-01-01");
});

/** Half-open range of the whole Moscow days `from` … `to` («2026-12-01»). */
function days(from: string, to: string) {
  const last = parseDayKey(to);
  const first = parseDayKey(from);

  assert.ok(first && last);

  return { from: first, to: new Date(last.getTime() + DAY) };
}

test("[MOBILE] formatDayRange: строки Intl formatRange из Node 22 для ru-RU и en-GB", () => {
  const dec = days("2026-12-01", "2026-12-21");
  const week = days("2026-11-30", "2026-12-06");
  const single = days("2026-12-10", "2026-12-10");
  const newYear = days("2025-12-28", "2026-01-03");
  const twelveMonths = days("2025-05-01", "2026-05-01");

  assert.equal(formatDayRange(dec, "short", "ru"), "1–21 дек.");
  assert.equal(formatDayRange(week, "short", "ru"), "30 нояб. – 6 дек.");
  assert.equal(formatDayRange(single, "short", "ru"), "10 дек.");
  assert.equal(formatDayRange(newYear, "short", "ru"), "28 дек. 2025\u202fг. – 3 янв. 2026\u202fг.");
  assert.equal(formatDayRange(twelveMonths, "short", "ru"), "1 мая 2025\u202fг. – 1 мая 2026\u202fг.");
  assert.equal(formatDayRange(dec, "shortYear", "ru"), "1–21 дек. 2026\u202fг.");
  assert.equal(formatDayRange(single, "shortYear", "ru"), "10 дек. 2026 г.");
  assert.equal(formatDayRange(dec, "longYear", "ru"), "1–21 декабря 2026\u202fг.");
  assert.equal(formatDayRange(week, "longYear", "ru"), "30 ноября – 6 декабря 2026\u202fг.");
  assert.equal(formatDayRange(single, "longYear", "ru"), "10 декабря 2026 г.");
  assert.equal(formatDayRange(dec, "short", "en"), "1\u2009–\u200921 Dec");
  assert.equal(formatDayRange(week, "short", "en"), "30 Nov\u2009–\u20096 Dec");
  assert.equal(formatDayRange(single, "shortYear", "en"), "10 Dec 2026");
  assert.equal(formatDayRange(newYear, "short", "en"), "28 Dec 2025\u2009–\u20093 Jan 2026");
  assert.equal(formatDayRange(week, "longYear", "en"), "30 November\u2009–\u20096 December 2026");
  // Идущий период кончается «сейчас»: его последний день — сегодня, а не завтра.
  assert.equal(formatDayRange({ from: msk(2026, 11, 1), to: NOW }, "short", "ru"), "1–10 дек.");
});
