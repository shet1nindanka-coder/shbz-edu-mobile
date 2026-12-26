// «Продолжить: Вера Гришина» (docs/qa/round-05.md): a begun lesson or homework waits for the teacher, and what of it is not true any more.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import {
  EMPTY_OPEN,
  EMPTY_SOLO,
  hasPassed,
  isBegunHomework,
  isBegunLesson,
  isBegunOpenLesson,
  isHomeworkDraft,
  isOpenDraft,
  isSoloDraft,
  sameForm,
  type HomeworkDraft,
  type SoloLessonDraft,
} from "@/screens/planner/shared/begun-forms";

const solo = (patch: Partial<SoloLessonDraft> = {}): SoloLessonDraft => ({ ...EMPTY_SOLO, studentName: "Вера Гришина", ...patch });
const homework: HomeworkDraft = { studentName: "Вера Гришина", choices: {}, deadlineAt: "", mode: null, dailyMinutes: 60, teacherNote: "", numberIds: [] };

test("sameForm: whose it is does not count, every change of a field does — a mode alone too, or the switch would jump back", () => {
  assert.equal(sameForm(solo(), EMPTY_SOLO), true);
  assert.equal(sameForm(solo({ mode: "manual" }), EMPTY_SOLO), false);
  assert.equal(sameForm(solo({ speed: null }), EMPTY_SOLO), false);
  assert.equal(sameForm(solo({ when: { ...EMPTY_SOLO.when, durationMinutes: 90 } }), EMPTY_SOLO), false);
  assert.equal(sameForm({ ...homework, choices: { b: true, a: false } }, { ...homework, choices: { a: false, b: true } }), true);
});

test("a begun one is what would have to be typed again: not a mode or a length alone", () => {
  assert.equal(isBegunLesson(solo({ mode: "manual", when: { ...EMPTY_SOLO.when, durationMinutes: 90 } })), false);
  assert.equal(isBegunLesson(solo({ when: { ...EMPTY_SOLO.when, startsAt: "2026-12-29T19:00" } })), true);
  assert.equal(isBegunLesson(solo({ when: { ...EMPTY_SOLO.when, title: "Дроби с нуля" } })), true);
  assert.equal(isBegunLesson(solo({ note: "  " })), false);
  assert.equal(isBegunLesson(solo({ numberIds: ["num_1"] })), true);
  assert.equal(isBegunOpenLesson({ ...EMPTY_OPEN, capacity: 11 }), false);
  assert.equal(isBegunOpenLesson({ ...EMPTY_OPEN, when: { ...EMPTY_OPEN.when, title: "Повторение дробей" } }), true);
  assert.equal(isBegunHomework(homework), false);
  assert.equal(isBegunHomework({ ...homework, deadlineAt: "2026-12-30T20:00" }), true);
});

test("hasPassed: an hour behind is not offered again; an empty field and a day without its hour are left alone", () => {
  const now = new Date("2026-12-29T19:01:00");
  assert.equal(hasPassed("2026-12-29T19:00", now), true);
  assert.equal(hasPassed("2026-12-29T19:30", now), false);
  assert.equal(hasPassed("", now), false);
  assert.equal(hasPassed("2026-12-30", now), false);
});

test("the guards: what the disk gives back is the form, or it is nothing", () => {
  const stored = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));
  assert.equal(isSoloDraft(stored(solo({ speed: 5, numberIds: ["num_1"] }))), true);
  assert.equal(isSoloDraft(stored(solo())), true, "a speed nobody has picked is not written");
  assert.equal(isOpenDraft(stored(EMPTY_OPEN)), true);
  assert.equal(isHomeworkDraft(stored({ ...homework, choices: { usr_1: false } })), true);
  for (const broken of [null, 5, [], {}, { ...solo(), when: null }, { ...solo(), numberIds: [1] }, { ...solo(), mode: "both" }]) assert.equal(isSoloDraft(broken), false);
  assert.equal(isHomeworkDraft({ ...homework, choices: { usr_1: "yes" } }), false);
  assert.equal(isOpenDraft({ ...EMPTY_OPEN, capacity: "10" }), false);
});
