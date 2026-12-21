// Ported from the site (tests/time-zone.test.ts): the same cases against the ported module. [MOBILE] Zones
// are `DisplayZone` offset functions instead of IANA names, so the IANA-name parsing cases (isTimeZone,
// parseTimeZone, canonicalTimeZone) and the Intl formatter cache have no counterpart here; the picker
// helpers (parse/toLocalDateTimeInput, zonedDateTimeOfDay) are mobile-only and tested below.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { formatDate, formatDateTime, formatShortDate } from "@/domain/dates";
import {
  SCHOOL_ZONE,
  calendarDaysBetweenZoned,
  fixedOffsetZone,
  nextZonedMidnight,
  parseLocalDateTimeInput,
  toLocalDateTimeInput,
  zonedDateTimeOfDay,
  zonedDayKey,
  zonedDayNumber,
  zonedDayStart,
  zonedParts,
  zonedWallClock,
  zonedYear,
  zoneOffsetLabel,
  type DisplayZone
} from "@/domain/time-zone";

const MOSCOW = fixedOffsetZone(180);
const UTC = fixedOffsetZone(0);
const TOKYO = fixedOffsetZone(540);
const YEKATERINBURG = fixedOffsetZone(300);

/**
 * America/New_York for 2026: −4 from 8 March 07:00 UTC to 1 November 06:00 UTC, −5 otherwise — enough to
 * exercise the DST re-evaluation the site gets from Intl.
 */
const NEW_YORK: DisplayZone = {
  offsetMinutesAt(epochMs) {
    const dstStart = Date.UTC(2026, 2, 8, 7);
    const dstEnd = Date.UTC(2026, 10, 1, 6);

    return epochMs >= dstStart && epochMs < dstEnd ? -240 : -300;
  }
};

describe("time-zone (site cases)", () => {
  it("zonedWallClock и zonedDayKey: один момент — разные часы и дни в разных поясах", () => {
    const instant = new Date("2026-12-01T21:30:00.000Z");

    assert.equal(new Date(zonedWallClock(instant, MOSCOW)).toISOString(), "2026-12-02T00:30:00.000Z");
    assert.equal(new Date(zonedWallClock(instant, NEW_YORK)).toISOString(), "2026-12-01T16:30:00.000Z");
    assert.equal(zonedDayKey(instant, MOSCOW), "2026-12-02");
    assert.equal(zonedDayKey(instant, TOKYO), "2026-12-02");
    assert.equal(zonedDayKey(instant, NEW_YORK), "2026-12-01");
    assert.equal(zonedDayKey(instant, UTC), "2026-12-01");
    assert.equal(zonedYear(new Date("2026-12-31T22:00:00.000Z"), MOSCOW), 2027);
    assert.equal(zonedYear(new Date("2026-12-31T22:00:00.000Z"), NEW_YORK), 2026);
  });

  it("zonedDayNumber: «сегодня» и «завтра» считаются по календарю пояса", () => {
    const now = new Date("2026-12-01T20:00:00.000Z");
    const later = new Date("2026-12-01T22:00:00.000Z");

    assert.equal(zonedDayNumber(later, MOSCOW) - zonedDayNumber(now, MOSCOW), 1);
    assert.equal(zonedDayNumber(later, NEW_YORK) - zonedDayNumber(now, NEW_YORK), 0);
  });

  it("nextZonedMidnight: полночь пояса, в том числе в сутки перевода часов", () => {
    assert.equal(nextZonedMidnight(new Date("2026-12-01T12:00:00.000Z"), MOSCOW).toISOString(), "2026-12-01T21:00:00.000Z");
    assert.equal(nextZonedMidnight(new Date("2026-12-01T12:00:00.000Z"), NEW_YORK).toISOString(), "2026-12-02T05:00:00.000Z");
    assert.equal(nextZonedMidnight(new Date("2026-03-08T06:00:00.000Z"), NEW_YORK).toISOString(), "2026-03-09T04:00:00.000Z");
    assert.equal(nextZonedMidnight(new Date("2026-11-01T05:30:00.000Z"), NEW_YORK).toISOString(), "2026-11-02T05:00:00.000Z");
    assert.equal(nextZonedMidnight(new Date("2026-12-01T20:59:00.000Z"), MOSCOW).toISOString(), "2026-12-01T21:00:00.000Z");
    assert.equal(nextZonedMidnight(new Date("2026-12-01T21:00:00.000Z"), MOSCOW).toISOString(), "2026-12-02T21:00:00.000Z");
  });

  it("formatDate*: с поясом пользователя результат не зависит от пояса процесса", () => {
    const instant = new Date("2026-12-01T21:30:00.000Z");

    assert.equal(formatDateTime(instant, "ru", MOSCOW), "02.12.2026, 00:30");
    assert.equal(formatDateTime(instant, "ru", YEKATERINBURG), "02.12.2026, 02:30");
    assert.equal(formatDateTime(instant, "ru", NEW_YORK), "01.12.2026, 16:30");
    assert.equal(formatDateTime(instant, "en", NEW_YORK), "01/12/2026, 16:30");
    assert.equal(formatDate(instant, "ru", NEW_YORK), "1 декабря 2026 г.");
    assert.equal(formatDate(instant, "ru", TOKYO), "2 декабря 2026 г.");
    assert.equal(formatShortDate(instant, "ru", TOKYO), "2 декабря 2026");
  });
});

describe("time-zone (mobile helpers)", () => {
  it("SCHOOL_ZONE is Moscow", () => {
    assert.equal(zonedDayKey("2026-12-01T21:30:00.000Z", SCHOOL_ZONE), "2026-12-02");
  });

  it("zonedParts: weekday Monday = 0, NaN for an invalid instant", () => {
    const parts = zonedParts("2026-12-07T09:05:00.000Z", MOSCOW);

    assert.deepEqual(
      [parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.weekday],
      [2026, 12, 7, 12, 5, 0]
    );
    assert.ok(Number.isNaN(zonedParts("garbage", MOSCOW).year));
    assert.equal(zonedDayKey("garbage", MOSCOW), "");
  });

  it("picker value round-trips through the zone", () => {
    const instant = parseLocalDateTimeInput("2026-12-01T18:00", YEKATERINBURG);

    assert.equal(instant?.toISOString(), "2026-12-01T13:00:00.000Z");
    assert.equal(toLocalDateTimeInput(instant, YEKATERINBURG), "2026-12-01T18:00");
    assert.equal(toLocalDateTimeInput(instant, MOSCOW), "2026-12-01T16:00");
    assert.equal(parseLocalDateTimeInput("2026-07-01T12:00", NEW_YORK)?.toISOString(), "2026-07-01T16:00:00.000Z");
    assert.equal(parseLocalDateTimeInput("2026-12-01T12:00", NEW_YORK)?.toISOString(), "2026-12-01T17:00:00.000Z");
  });

  it("picker rejects malformed values; empty instant → empty value", () => {
    assert.equal(parseLocalDateTimeInput("", MOSCOW), null);
    assert.equal(parseLocalDateTimeInput("2026-12-01 18:00", MOSCOW), null);
    assert.equal(parseLocalDateTimeInput("2026-02-30T10:00", MOSCOW), null);
    assert.equal(parseLocalDateTimeInput("2026-12-01T24:00", MOSCOW), null);
    assert.equal(toLocalDateTimeInput(null, MOSCOW), "");
    assert.equal(toLocalDateTimeInput("", MOSCOW), "");
    assert.equal(toLocalDateTimeInput("garbage", MOSCOW), "");
  });

  it("zonedDateTimeOfDay / zonedDayStart: end and start of a picked day", () => {
    assert.equal(zonedDateTimeOfDay("2026-12-01", undefined, MOSCOW).toISOString(), "2026-12-01T20:59:00.000Z");
    assert.equal(zonedDateTimeOfDay("2026-12-01", { hour: 9, minute: 30 }, TOKYO).toISOString(), "2026-12-01T00:30:00.000Z");
    assert.equal(zonedDayStart("2026-12-01", MOSCOW).toISOString(), "2026-11-30T21:00:00.000Z");
    assert.ok(Number.isNaN(zonedDayStart("nope", MOSCOW).getTime()));
  });

  it("calendarDaysBetweenZoned counts calendar days, not 24-hour spans", () => {
    assert.equal(calendarDaysBetweenZoned("2026-12-01T20:50:00.000Z", "2026-12-01T21:10:00.000Z", MOSCOW), 1);
    assert.equal(calendarDaysBetweenZoned("2026-12-01T20:50:00.000Z", "2026-12-01T21:10:00.000Z", UTC), 0);
  });

  it("zoneOffsetLabel: the offset part of the site's timeZoneLabel («GMT+3», «GMT+5:30», «GMT+0»)", () => {
    const winter = Date.parse("2026-12-09T10:00:00Z");
    const summer = Date.parse("2026-07-09T10:00:00Z");

    assert.equal(zoneOffsetLabel(MOSCOW, winter), "GMT+3");
    assert.equal(zoneOffsetLabel(UTC, winter), "GMT+0");
    assert.equal(zoneOffsetLabel(fixedOffsetZone(330), winter), "GMT+5:30");
    assert.equal(zoneOffsetLabel(fixedOffsetZone(-210), winter), "GMT-3:30");
    assert.equal(zoneOffsetLabel(fixedOffsetZone(345), winter), "GMT+5:45");
    // DST is read at the given instant.
    assert.equal(zoneOffsetLabel(NEW_YORK, winter), "GMT-5");
    assert.equal(zoneOffsetLabel(NEW_YORK, summer), "GMT-4");
    assert.equal(zoneOffsetLabel(SCHOOL_ZONE), "GMT+3");
  });
});
