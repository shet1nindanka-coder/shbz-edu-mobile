// Ported 1:1 from the site (tests/lesson-when.test.ts) — the imports differ and a zone is a `DisplayZone`; [MOBILE] marks the
// cases of the app's own functions.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { getDictionary } from "@/i18n/get-dictionary";
import { endedEarly, formatLessonWhen, formatPastMoment, lessonRowDay, lessonUntil, lessonUntilText, pastMomentInWords } from "@/domain/lesson-when";
import { fixedOffsetZone } from "@/domain/time-zone";

import { common } from "../src/i18n/mobile/common";

const ru = getDictionary("ru").planner.common.days;
const en = getDictionary("en").planner.common.days;
const MSK = fixedOffsetZone(180);
// Среда, 16 декабря 2026, 17:30 по Москве.
const now = new Date("2026-12-16T14:30:00Z");
const at = (iso: string) => new Date(iso);

test("formatLessonWhen: ближние дни — словом, остальные — днём недели и датой", () => {
  assert.equal(formatLessonWhen(at("2026-12-16T14:00:00Z"), now, "ru", ru, MSK), "сегодня, 17:00");
  assert.equal(formatLessonWhen(at("2026-12-17T14:00:00Z"), now, "ru", ru, MSK), "завтра, 17:00");
  assert.equal(formatLessonWhen(at("2026-12-15T16:00:00Z"), now, "ru", ru, MSK), "вчера, 19:00");
  assert.equal(formatLessonWhen(at("2026-12-18T15:30:00Z"), now, "ru", ru, MSK), "пт, 18 декабря, 18:30");
  assert.equal(formatLessonWhen(at("2026-12-18T15:30:00Z"), now, "en", en, MSK), "Fri 18 December, 18:30");
});

test("formatLessonWhen: день — по поясу пользователя, давнее занятие — с годом", () => {
  // 22:30 UTC 16 декабря — в Москве уже завтра, в Нью-Йорке ещё сегодня.
  assert.equal(formatLessonWhen(at("2026-12-16T22:30:00Z"), now, "ru", ru, MSK), "завтра, 01:30");
  assert.equal(formatLessonWhen(at("2026-12-16T22:30:00Z"), now, "en", en, fixedOffsetZone(-300)), "today, 17:30");
  assert.equal(formatLessonWhen(at("2025-11-15T15:30:00Z"), now, "ru", ru, MSK), "сб, 15 ноября 2025, 18:30");
});

test("formatPastMoment: сегодня — только время, вчера и раньше — с днём", () => {
  assert.equal(formatPastMoment(at("2026-12-16T13:37:00Z"), now, "ru", ru, MSK), "16:37");
  assert.equal(formatPastMoment(at("2026-12-15T12:30:00Z"), now, "ru", ru, MSK), "вчера, 15:30");
  assert.equal(formatPastMoment(at("2026-12-14T08:20:00Z"), now, "ru", ru, MSK), "14 дек., 11:20");
  assert.equal(formatPastMoment(at("2026-12-14T08:20:00Z"), now, "en", en, MSK), "14 Dec, 11:20");
  // 21:30 UTC 15 декабря — в Москве уже сегодня.
  assert.equal(formatPastMoment(at("2026-12-15T21:30:00Z"), now, "ru", ru, MSK), "00:30");
});

test("[MOBILE] a far date has its year in both languages", () => {
  const later = at("2026-12-16T14:30:00Z");
  assert.equal(formatPastMoment(at("2025-12-14T08:20:00Z"), later, "ru", ru, MSK), "14 дек. 2025, 11:20");
  assert.equal(formatLessonWhen(at("2025-12-14T08:20:00Z"), later, "en", en, MSK), "Sun, 14 December 2025, 11:20");
  // Another calendar year is not enough: 3 января is clear on 31 December.
  assert.equal(formatLessonWhen(at("2027-01-03T14:00:00Z"), at("2026-12-31T09:00:00Z"), "ru", ru, MSK), "вс, 3 января, 17:00");
});

test("[MOBILE] pastMomentInWords: a moment that stands alone says today too, and has no seconds", () => {
  assert.equal(pastMomentInWords(at("2026-12-16T13:30:48Z"), now, "ru", ru, MSK), "сегодня, 16:30");
  assert.equal(pastMomentInWords(at("2026-12-16T13:30:48Z"), now, "en", en, MSK), "today, 16:30");
  assert.equal(pastMomentInWords(at("2026-12-15T13:30:00Z"), now, "ru", ru, MSK), "вчера, 16:30");
  assert.equal(pastMomentInWords(at("2026-12-10T10:01:00Z"), now, "ru", ru, MSK), "10 дек., 13:01");
  assert.equal(pastMomentInWords(at("2025-12-14T08:20:00Z"), now, "ru", ru, MSK), "14 дек. 2025, 11:20");
  // The device is a minute behind the server, over midnight.
  assert.equal(pastMomentInWords(at("2026-12-16T21:00:10Z"), at("2026-12-16T20:59:50Z"), "ru", ru, MSK), "сегодня, 00:00");
});

test("[MOBILE] lessonRowDay: the day of a schedule row starts with a capital", () => {
  const labels = { ru: getDictionary("ru").schedule.calendar, en: getDictionary("en").schedule.calendar };
  assert.equal(lessonRowDay(at("2026-12-16T14:00:00Z"), now, "ru", labels.ru, MSK), "Сегодня");
  assert.equal(lessonRowDay(at("2026-12-17T14:00:00Z"), now, "ru", labels.ru, MSK), "Завтра");
  assert.equal(lessonRowDay(at("2026-12-18T15:30:00Z"), now, "ru", labels.ru, MSK), "Пт, 18 дек.");
  assert.equal(lessonRowDay(at("2026-12-18T15:30:00Z"), now, "en", labels.en, MSK), "Fri 18 Dec");
  assert.equal(lessonRowDay(at("2027-11-20T15:30:00Z"), now, "ru", labels.ru, MSK), "Сб, 20 ноября 2027");
  // The day is the reader's: 22:30 UTC is tomorrow in Moscow and today in New York.
  assert.equal(lessonRowDay(at("2026-12-16T22:30:00Z"), now, "ru", labels.ru, MSK), "Завтра");
  assert.equal(lessonRowDay(at("2026-12-16T22:30:00Z"), now, "ru", labels.ru, fixedOffsetZone(-300)), "Сегодня");
});

// 102 · 3.3: «60 мин» left everybody to count until when it is.
test("[MOBILE] lessonUntil: the end by the timetable, null where there is none to say", () => {
  const ms = now.getTime();
  const lesson = { startsAt: "2026-12-17T14:25:00.000Z", durationMinutes: 60, status: "PLANNED" };
  const ends = (patch: Partial<typeof lesson> & { finishedAt?: string | null } = {}, clock = ms) => lessonUntil({ ...lesson, ...patch }, clock)?.toISOString() ?? null;
  assert.equal(ends(), "2026-12-17T15:25:00.000Z");
  assert.equal(ends({ durationMinutes: -5 }), "2026-12-17T14:25:00.000Z");
  assert.equal(lessonUntil({ startsAt: null, durationMinutes: 60, status: "PLANNED" }, ms), null);
  // What runs says until when, also while the server takes solutions after it.
  assert.equal(ends({ status: "ACTIVE", startsAt: "2026-12-16T14:00:00.000Z" }), "2026-12-16T15:00:00.000Z");
  assert.equal(ends({ status: "ACTIVE", startsAt: "2026-12-16T13:20:00.000Z" }), "2026-12-16T14:20:00.000Z");
});

// Кирилл, round 10: «Сегодня, 16:05–17:35» at 16:42, of a lesson that was over.
test("[MOBILE] a lesson finished before its time has no end as long as that end is ahead — a list knows its state, its page when it was", () => {
  const ended = { startsAt: "2026-12-16T13:30:00.000Z", durationMinutes: 90 };
  const before = now.getTime();
  const after = Date.parse("2026-12-16T15:00:00.000Z");
  for (const known of [{ status: "FINISHED" }, { finishedAt: "2026-12-16T14:10:00.000Z" }, { status: "FINISHED", finishedAt: "2026-12-16T14:10:00.000Z" }]) {
    assert.equal(endedEarly({ ...ended, ...known }, before), true);
    assert.equal(lessonUntil({ ...ended, ...known }, before), null);
    // After it nothing tells it from another lesson: everywhere the same words.
    assert.equal(endedEarly({ ...ended, ...known }, after), false);
    assert.equal(lessonUntil({ ...ended, ...known }, after)?.toISOString(), "2026-12-16T15:00:00.000Z");
  }
  assert.equal(endedEarly({ ...ended, status: "ACTIVE", finishedAt: null }, before), false);
});

test("[MOBILE] lessonUntilText: «до 18:25», in the zone of the reader", () => {
  const lesson = { startsAt: "2026-12-16T14:25:00.000Z", durationMinutes: 60, status: "PLANNED" };
  const said = (patch: object = {}, zone = MSK) => lessonUntilText({ ...lesson, ...patch }, now.getTime(), "ru", common.ru.schedule.until, zone);
  assert.equal(said(), "до 18:25");
  assert.equal(said({}, fixedOffsetZone(-300)), "до 10:25");
  assert.equal(lessonUntilText(lesson, now.getTime(), "en", common.en.schedule.until, MSK), "to 18:25");
  // Over midnight it is less than the start, and is understood.
  assert.equal(said({ startsAt: "2026-12-16T20:30:00.000Z", durationMinutes: 90 }), "до 01:00");
  assert.equal(said({ startsAt: "2026-12-16T14:00:00.000Z", status: "FINISHED" }), null);
});
