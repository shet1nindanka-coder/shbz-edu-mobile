// The one caption of a homework row: the deadline in its shortest exact wording, in the reader's days
// (the cases below read it in Moscow; the last block checks that another zone moves the day and time).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { deadlineCaption } from "@/domain/deadline-caption";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { getMobileDictionary } from "@/i18n/mobile";

const ru = getMobileDictionary("ru").common.deadline;
const en = getMobileDictionary("en").common.deadline;
// Wednesday 18 November 2026, 12:00 Moscow time.
const NOW = Date.parse("2026-11-18T09:00:00.000Z");
const at = (iso: string) => deadlineCaption(iso, false, NOW, "ru", ru, SCHOOL_ZONE);

describe("deadline caption", () => {
  it("names today and tomorrow with the time", () => {
    assert.deepEqual(at("2026-11-18T20:59:00.000Z"), { text: "сегодня до 23:59", attention: false, urgent: true });
    assert.deepEqual(at("2026-11-19T20:59:00.000Z"), { text: "завтра до 23:59", attention: false, urgent: true });
  });

  it("names the weekday within a week and the date beyond it", () => {
    assert.deepEqual(at("2026-11-20T20:59:00.000Z"), { text: "до пятницы", attention: false, urgent: false });
    assert.deepEqual(at("2026-11-24T20:59:00.000Z"), { text: "до вторника", attention: false, urgent: false });
    assert.deepEqual(at("2026-11-25T20:59:00.000Z"), { text: "до 25 ноября", attention: false, urgent: false });
  });

  it("says when exactly on the page of the homework (`withTime`)", () => {
    const exact = (iso: string, locale: "ru" | "en" = "ru") =>
      deadlineCaption(iso, false, NOW, locale, locale === "ru" ? ru : en, SCHOOL_ZONE, { withTime: true }).text;
    // Monday 23 November and Saturday 16 January, 20:00 Moscow time.
    assert.equal(exact("2026-11-23T17:00:00.000Z"), "до понедельника, 20:00");
    assert.equal(exact("2027-01-16T17:00:00.000Z"), "до 16 января, 20:00");
    assert.equal(exact("2026-11-23T17:00:00.000Z", "en"), "due Monday, 20:00");
    // These have it already, a passed deadline does not need it, and a row stays short.
    assert.equal(exact("2026-11-19T20:59:00.000Z"), "завтра до 23:59");
    assert.equal(exact("2026-11-13T20:59:00.000Z"), "просрочено 5 дней");
    assert.equal(at("2026-11-23T17:00:00.000Z").text, "до понедельника");
  });

  it("asks for attention only when the deadline has passed", () => {
    assert.deepEqual(at("2026-11-18T08:00:00.000Z"), { text: "просрочено сегодня", attention: true, urgent: false });
    assert.deepEqual(at("2026-11-16T20:59:00.000Z"), { text: "просрочено 2 дня", attention: true, urgent: false });
    assert.deepEqual(at("2026-11-13T20:59:00.000Z"), { text: "просрочено 5 дней", attention: true, urgent: false });
    assert.deepEqual(at("2026-11-17T20:59:00.000Z"), { text: "просрочено 1 день", attention: true, urgent: false });
  });

  it("counts Moscow days: 23:59 MSK of the 19th is «завтра» even when the device is a day ahead", () => {
    // 20:59 UTC on the 19th is 23:59 in Moscow on the 19th.
    assert.equal(at("2026-11-19T20:59:00.000Z").text, "завтра до 23:59");
  });

  it("a finished homework and a homework without a deadline are plain facts", () => {
    assert.deepEqual(deadlineCaption("2026-11-10T20:59:00.000Z", true, NOW, "ru", ru, SCHOOL_ZONE), { text: "выполнено", attention: false, urgent: false });
    assert.deepEqual(deadlineCaption(null, false, NOW, "ru", ru, SCHOOL_ZONE), { text: "без срока", attention: false, urgent: false });
    assert.deepEqual(deadlineCaption("not a date", false, NOW, "ru", ru, SCHOOL_ZONE), { text: "без срока", attention: false, urgent: false });
  });

  it("is urgent with a day or less left (93-sync-student §2.4), never when done or overdue", () => {
    assert.equal(at("2026-11-18T20:59:00.000Z").urgent, true);
    assert.equal(at("2026-11-19T20:59:00.000Z").urgent, true);
    assert.equal(at("2026-11-20T20:59:00.000Z").urgent, false);
    assert.equal(at("2026-11-18T08:00:00.000Z").urgent, false);
    assert.equal(deadlineCaption("2026-11-18T20:59:00.000Z", true, NOW, "ru", ru, SCHOOL_ZONE).urgent, false);
  });

  it("has an English wording", () => {
    assert.equal(deadlineCaption("2026-11-19T20:59:00.000Z", false, NOW, "en", en, SCHOOL_ZONE).text, "tomorrow by 23:59");
    assert.equal(deadlineCaption("2026-11-20T20:59:00.000Z", false, NOW, "en", en, SCHOOL_ZONE).text, "due Friday");
    assert.equal(deadlineCaption("2026-11-16T20:59:00.000Z", false, NOW, "en", en, SCHOOL_ZONE).text, "2 days overdue");
  });
});

describe("the reader's zone", () => {
  // 22:30 UTC on Wednesday is already 01:30 on Thursday in Moscow.
  const late = "2026-11-18T22:30:00.000Z";
  const utc = fixedOffsetZone(0);

  it("a deadline more than 300 days away has its year (98 §3.6)", () => {
    assert.equal(deadlineCaption("2027-10-15T09:00:00.000Z", false, NOW, "ru", ru, SCHOOL_ZONE).text, "до 15 октября 2027");
    // The next calendar year is not enough.
    assert.equal(deadlineCaption("2027-01-15T09:00:00.000Z", false, NOW, "ru", ru, SCHOOL_ZONE).text, "до 15 января");
  });

  it("names the day and time of the zone it is given", () => {
    assert.equal(deadlineCaption(late, false, NOW, "en", en, SCHOOL_ZONE).text, "tomorrow by 01:30");
    assert.equal(deadlineCaption(late, false, NOW, "en", en, utc).text.includes("22:30"), true);
  });
});
