// Ported from the site (tests/lesson-schedule-notice.test.ts): the same cases against the ported module. [MOBILE] Zones are
// `DisplayZone`s: Europe/Moscow is SCHOOL_ZONE, Asia/Yekaterinburg a fixed UTC+5 zone.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { lessonScheduleNotice } from "@/domain/lesson-schedule-notice";
import { renderNotificationText } from "@/domain/notification-text";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";

const now = Date.parse("2026-12-09T12:00:00.000Z");
const tomorrow = new Date("2026-12-10T15:00:00.000Z");
const base = { kind: "LESSON" as const, isOpen: false, durationMinutes: 60, previousStartsAt: null, startsAt: tomorrow };

test("lessonScheduleNotice announces a new individual lesson with a time", () => {
  assert.equal(lessonScheduleNotice(base, now), "scheduled");
  // Урок уже идёт по расписанию — всё равно сообщаем, его можно открыть.
  assert.equal(lessonScheduleNotice({ ...base, startsAt: new Date(now - 10 * 60_000) }, now), "scheduled");
});

test("lessonScheduleNotice stays silent for drafts, open lessons, no time and past time", () => {
  assert.equal(lessonScheduleNotice({ ...base, kind: "HOMEWORK" }, now), null);
  assert.equal(lessonScheduleNotice({ ...base, isOpen: true }, now), null);
  assert.equal(lessonScheduleNotice({ ...base, startsAt: null }, now), null);
  assert.equal(lessonScheduleNotice({ ...base, startsAt: new Date("2026-12-08T10:00:00.000Z") }, now), null);
});

test("lessonScheduleNotice reports a move only when the time really changed", () => {
  const previous = new Date("2026-12-10T14:00:00.000Z");

  assert.equal(lessonScheduleNotice({ ...base, previousStartsAt: previous }, now), "moved");
  assert.equal(lessonScheduleNotice({ ...base, isOpen: true, previousStartsAt: previous }, now), "moved");
  assert.equal(lessonScheduleNotice({ ...base, previousStartsAt: new Date(tomorrow) }, now), null);
});

test("lesson-scheduled notification shows the time in the reader's time zone", () => {
  const params = { title: "Математика, четверг 18:00", startsAt: tomorrow.toISOString() };
  const ru = renderNotificationText("lesson-scheduled", params, "ru", SCHOOL_ZONE);
  const en = renderNotificationText("lesson-scheduled", { ...params, variant: "moved" }, "en", fixedOffsetZone(300));

  assert.equal(ru?.title, "Назначено занятие: Математика, четверг 18:00");
  assert.match(ru?.body ?? "", /^Когда: четверг, 10 декабря.*18:00\. Подробности — в расписании\.$/);
  assert.equal(en?.title, "The lesson “Математика, четверг 18:00” was rescheduled");
  assert.match(en?.body ?? "", /^New time: Thursday.*10 December.*20:00\.$/);
});
