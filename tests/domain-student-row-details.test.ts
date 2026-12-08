// Mobile test for the ported src/domain/student-row-details.ts (the site has no test for it).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { formatInZone } from "@/domain/dates";
import { studentRowDetails, studentRowRelativeDay } from "@/domain/student-row-details";
import { SCHOOL_ZONE } from "@/domain/time-zone";
import { en } from "@/lib/i18n/dictionaries/en";
import { ru } from "@/lib/i18n/dictionaries/ru";

// Вторник, 8 декабря 2026, 10:00 по Москве.
const NOW = new Date("2026-12-08T10:00:00+03:00");
const ruDate = formatInZone("2026-12-10T20:00:00+03:00", "dayMonthShort", "ru", SCHOOL_ZONE);

test("studentRowRelativeDay: today, yesterday, N days ago by the calendar", () => {
  const t = ru.students.row;

  assert.equal(studentRowRelativeDay(new Date("2026-12-08T00:10:00+03:00"), NOW, "ru", t, SCHOOL_ZONE), t.today);
  assert.equal(studentRowRelativeDay(new Date("2026-12-07T23:50:00+03:00"), NOW, "ru", t, SCHOOL_ZONE), t.yesterday);
  assert.equal(studentRowRelativeDay(new Date("2026-12-03T12:00:00+03:00"), NOW, "ru", t, SCHOOL_ZONE), "5 дней назад");
  assert.equal(studentRowRelativeDay(new Date("2026-12-07T12:00:00+03:00"), NOW, "en", en.students.row, SCHOOL_ZONE), "yesterday");
});

test("studentRowDetails: no facts — no details; both facts in ru and en", () => {
  const empty = studentRowDetails({ homeworkDueAt: null, lastActiveAt: null }, NOW, "ru", ru.students.row, SCHOOL_ZONE);
  const facts = { homeworkDueAt: new Date("2026-12-10T20:00:00+03:00"), lastActiveAt: new Date("2026-12-07T18:00:00+03:00") };
  assert.equal(empty, "");
  assert.equal(studentRowDetails(facts, NOW, "ru", ru.students.row, SCHOOL_ZONE), `ДЗ до ${ruDate} · занимался вчера`);
  assert.equal(studentRowDetails({ ...facts, homeworkDueAt: null }, NOW, "en", en.students.row, SCHOOL_ZONE), "active yesterday");
});
