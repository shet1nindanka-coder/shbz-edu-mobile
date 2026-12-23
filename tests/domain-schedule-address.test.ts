// Ported from the site (tests/schedule-address.test.ts): the same cases against the ported module. [MOBILE] zones are
// offset functions: fixed ones for Moscow and Vladivostok, a zone with the two switches of 2026 for New York.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { countByDay, daySpan, monthSpan, parseScheduleAddress, scheduleAddressQuery } from "@/domain/schedule-address";
import { fixedOffsetZone, SCHOOL_ZONE, type DisplayZone } from "@/domain/time-zone";

const TODAY = "2026-12-22";
const december = { year: 2026, monthIndex: 11 };
const MOSCOW = SCHOOL_ZONE;
const VLADIVOSTOK = fixedOffsetZone(10 * 60);
/** New York in 2026: summer time from 8 March 07:00 UTC to 1 November 06:00 UTC. */
const NEW_YORK: DisplayZone = {
  offsetMinutesAt: (epochMs) => (epochMs >= Date.UTC(2026, 2, 8, 7) && epochMs < Date.UTC(2026, 10, 1, 6) ? -4 : -5) * 60
};

test("адрес расписания: день и месяц из параметров, без них — сегодня", () => {
  assert.deepEqual(parseScheduleAddress({}, TODAY), { month: december, dayKey: TODAY, show: 30 });
  // Месяц показан, день в нём не выбран: выбранный день остаётся прежним.
  assert.deepEqual(parseScheduleAddress({ day: "2026-12-25", month: "2027-02" }, TODAY), {
    month: { year: 2027, monthIndex: 1 },
    dayKey: "2026-12-25",
    show: 30
  });
  assert.deepEqual(parseScheduleAddress({ day: "2027-01-05", show: "60" }, TODAY), {
    month: { year: 2027, monthIndex: 0 },
    dayKey: "2027-01-05",
    show: 60
  });
});

test("мусор в адресе расписания — сегодняшний день, а не чужой месяц", () => {
  for (const params of [{ day: "2026-02-31" }, { day: "завтра" }, { day: "9999-01-01" }, { month: "2026-13" }, { month: "2026-1" }, { day: ["x"] }]) {
    assert.deepEqual(parseScheduleAddress(params, TODAY), { month: december, dayKey: TODAY, show: 30 }, JSON.stringify(params));
  }

  assert.equal(parseScheduleAddress({ day: "2028-02-29" }, TODAY).dayKey, "2028-02-29"); // a leap day is a real one
  assert.equal(parseScheduleAddress({ show: "100000" }, TODAY).show, 300);
  assert.equal(parseScheduleAddress({ show: "-5" }, TODAY).show, 30);
});

test("параметры адреса: месяц — только если он не месяц дня; адрес читается обратно", () => {
  assert.equal(scheduleAddressQuery({ dayKey: "2026-12-25", month: december }), "day=2026-12-25");
  assert.equal(scheduleAddressQuery({ dayKey: "2026-12-25", month: december, show: 30 }), "day=2026-12-25");

  const address = { dayKey: "2026-12-25", month: { year: 2027, monthIndex: 0 }, show: 90 };
  const query = scheduleAddressQuery(address);

  assert.equal(query, "day=2026-12-25&month=2027-01&show=90");
  assert.deepEqual(parseScheduleAddress(Object.fromEntries(new URLSearchParams(query)), TODAY), address);
});

test("день и месяц — в поясе пользователя, включая перевод часов", () => {
  const iso = ({ from, to }: { from: Date; to: Date }) => [from.toISOString(), to.toISOString()];

  assert.deepEqual(iso(daySpan("2026-12-25", MOSCOW)), ["2026-12-24T21:00:00.000Z", "2026-12-25T21:00:00.000Z"]);
  assert.deepEqual(iso(daySpan("2026-12-31", VLADIVOSTOK)), ["2026-12-30T14:00:00.000Z", "2026-12-31T14:00:00.000Z"]);
  // 8 марта 2026 в Нью-Йорке 23 часа, 1 ноября — 25.
  assert.deepEqual(iso(daySpan("2026-03-08", NEW_YORK)), ["2026-03-08T05:00:00.000Z", "2026-03-09T04:00:00.000Z"]);
  assert.deepEqual(iso(daySpan("2026-11-01", NEW_YORK)), ["2026-11-01T04:00:00.000Z", "2026-11-02T05:00:00.000Z"]);
  assert.deepEqual(iso(monthSpan(december, MOSCOW)), ["2026-11-30T21:00:00.000Z", "2026-12-31T21:00:00.000Z"]);
  // The month with the switch: it begins in winter time and ends in summer time.
  assert.deepEqual(iso(monthSpan({ year: 2026, monthIndex: 2 }, NEW_YORK)), ["2026-03-01T05:00:00.000Z", "2026-04-01T04:00:00.000Z"]);
});

test("countByDay: занятия складываются по дням пользователя", () => {
  const rows = [
    { startsAt: new Date("2026-12-24T20:30:00.000Z"), count: 3 }, // 23:30 24 декабря по Москве
    { startsAt: new Date("2026-12-24T21:30:00.000Z"), count: 2 }, // 00:30 25 декабря
    { startsAt: new Date("2026-12-25T09:00:00.000Z"), count: 5 }
  ];

  assert.deepEqual(countByDay(rows, MOSCOW), { "2026-12-24": 3, "2026-12-25": 7 });
  assert.deepEqual(countByDay(rows, VLADIVOSTOK), { "2026-12-25": 10 });
});
