// The one caption of a homework row: the deadline in its shortest exact wording, in the reader's days
// (the cases below read it in Moscow; the last block checks that another zone moves the day and time).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { deadlineCaption } from "@/domain/deadline-caption";
import { lessonWhen } from "@/domain/lesson-when";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { getMobileDictionary } from "@/i18n/mobile";

const ru = getMobileDictionary("ru").common.deadline;
const en = getMobileDictionary("en").common.deadline;
// Wednesday 18 November 2026, 12:00 Moscow time.
const NOW = Date.parse("2026-11-18T09:00:00.000Z");
const at = (iso: string) => deadlineCaption(iso, false, NOW, "ru", ru, SCHOOL_ZONE);

describe("deadline caption", () => {
  it("names today and tomorrow with the time", () => {
    assert.deepEqual(at("2026-11-18T20:59:00.000Z"), { text: "сегодня, 23:59", attention: false, urgent: true });
    assert.deepEqual(at("2026-11-19T20:59:00.000Z"), { text: "завтра, 23:59", attention: false, urgent: true });
  });

  it("names the weekday within a week and the date beyond it", () => {
    assert.deepEqual(at("2026-11-20T20:59:00.000Z"), { text: "до пятницы", attention: false, urgent: false });
    assert.deepEqual(at("2026-11-24T20:59:00.000Z"), { text: "до вторника", attention: false, urgent: false });
    assert.deepEqual(at("2026-11-25T20:59:00.000Z"), { text: "до 25 ноября", attention: false, urgent: false });
  });

  it("asks for attention only when the deadline has passed", () => {
    assert.deepEqual(at("2026-11-18T08:00:00.000Z"), { text: "просрочено сегодня", attention: true, urgent: false });
    assert.deepEqual(at("2026-11-16T20:59:00.000Z"), { text: "просрочено 2 дня", attention: true, urgent: false });
    assert.deepEqual(at("2026-11-13T20:59:00.000Z"), { text: "просрочено 5 дней", attention: true, urgent: false });
    assert.deepEqual(at("2026-11-17T20:59:00.000Z"), { text: "просрочено 1 день", attention: true, urgent: false });
  });

  it("counts Moscow days: 23:59 MSK of the 19th is «завтра» even when the device is a day ahead", () => {
    // 20:59 UTC on the 19th is 23:59 in Moscow on the 19th.
    assert.equal(at("2026-11-19T20:59:00.000Z").text, "завтра, 23:59");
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
    assert.equal(deadlineCaption("2026-11-19T20:59:00.000Z", false, NOW, "en", en, SCHOOL_ZONE).text, "tomorrow, 23:59");
    assert.equal(deadlineCaption("2026-11-20T20:59:00.000Z", false, NOW, "en", en, SCHOOL_ZONE).text, "due Friday");
    assert.equal(deadlineCaption("2026-11-16T20:59:00.000Z", false, NOW, "en", en, SCHOOL_ZONE).text, "2 days overdue");
  });
});

describe("the reader's zone", () => {
  // 22:30 UTC on Wednesday is already 01:30 on Thursday in Moscow.
  const late = "2026-11-18T22:30:00.000Z";
  const utc = fixedOffsetZone(0);

  it("names the day and time of the zone it is given", () => {
    assert.equal(deadlineCaption(late, false, NOW, "en", en, SCHOOL_ZONE).text, "tomorrow, 01:30");
    assert.equal(deadlineCaption(late, false, NOW, "en", en, utc).text.includes("22:30"), true);
  });

  it("a lesson's line follows the same zone", () => {
    const copy = { lessonNow: "now", lessonToday: "today {time}", lessonTomorrow: "tomorrow {time}", lessonOn: "{date} {time}" };
    assert.equal(lessonWhen(late, false, NOW, "en", copy, SCHOOL_ZONE), "tomorrow 01:30");
    assert.equal(lessonWhen(late, false, NOW, "en", copy, utc), "today 22:30");
  });
});
