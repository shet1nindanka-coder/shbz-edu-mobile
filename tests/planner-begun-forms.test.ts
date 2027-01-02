// «Продолжить: Вера Гришина» (docs/qa/round-05.md): a begun lesson or homework waits for the teacher, and what of it is not true any more.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import {
  EMPTY_OPEN,
  EMPTY_SOLO,
  emptyFor,
  hasPassed,
  isBegunHomework,
  isBegunLesson,
  isBegunOpenLesson,
  isHomeworkDraft,
  isOpenDraft,
  isSoloDraft,
  reopened,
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
  // Whoever was added would have to be looked for again (102 · 2.1).
  assert.equal(isBegunHomework({ ...homework, others: [{ id: "usr_kirill", name: "Кирилл Зайцев", login: null }] }), true);
  assert.equal(isBegunHomework({ ...homework, others: undefined }), false);
});

test("hasPassed: an hour behind is not offered again; an empty field and a day without its hour are left alone", () => {
  const now = new Date("2026-12-29T19:01:00");
  assert.equal(hasPassed("2026-12-29T19:00", now), true);
  assert.equal(hasPassed("2026-12-29T19:30", now), false);
  assert.equal(hasPassed("", now), false);
  assert.equal(hasPassed("2026-12-30", now), false);
  // A bare day passes at midnight: the picker would not let it be picked again.
  assert.deepEqual([hasPassed("2026-12-29", now), hasPassed("2026-12-28", now)], [false, true]);
});

// ───────────────────────────── «Составить» under an empty day (102 · 4.3) ─────────────────────────────

const on = (startsAt: string, patch: Partial<SoloLessonDraft> = {}) => solo({ ...patch, when: { ...EMPTY_SOLO.when, ...patch.when, startsAt } });

test("emptyFor: the day the lesson is asked for, without an hour; it is no begun form", () => {
  const empty = emptyFor(EMPTY_SOLO, "2027-01-08");
  assert.deepEqual([empty.when.startsAt, empty.when.durationMinutes, empty.askedDay], ["2027-01-08", 60, "2027-01-08"]);
  assert.equal(emptyFor(EMPTY_SOLO, undefined), EMPTY_SOLO);
  assert.equal(isBegunLesson(empty), false);
  assert.equal(isBegunOpenLesson(emptyFor(EMPTY_OPEN, "2027-01-08")), false);
  // A mode picked over it is no begun form either, as of a form without a day; an hour, another day or a word is.
  assert.equal(isBegunLesson({ ...empty, mode: "manual" }), false);
  assert.equal(isBegunLesson({ ...empty, when: { ...empty.when, startsAt: "2027-01-08T18:00" } }), true);
  assert.equal(isBegunLesson({ ...empty, when: { ...empty.when, startsAt: "2027-01-09" } }), true);
  assert.equal(isBegunLesson({ ...empty, note: "повторить проценты" }), true);
  // What is typed and deleted again leaves nothing to keep; the field that is emptied stays empty.
  assert.equal(sameForm({ ...empty, studentName: "Вера Гришина" }, empty), true);
  assert.equal(sameForm({ ...empty, when: { ...empty.when, startsAt: "" } }, empty), false);
  assert.equal(isSoloDraft(JSON.parse(JSON.stringify(empty))), true);
  assert.equal(isOpenDraft(JSON.parse(JSON.stringify(emptyFor(EMPTY_OPEN, "2027-01-08")))), true);
  assert.equal(isSoloDraft({ ...empty, askedDay: 8 }), false);
});

test("reopened: a begun form moves to the asked day, and keeps its hour on that very day", () => {
  const now = new Date("2027-01-02T12:00:00");
  const open = (draft: SoloLessonDraft, day?: string) => reopened(draft, { day, now, isBegun: isBegunLesson });
  const begun = on("2027-01-05T19:00", { note: "повторить проценты", numberIds: ["num_1"], when: { startsAt: "", durationMinutes: 90, title: "Дроби" } });

  const moved = open(begun, "2027-01-08");
  assert.deepEqual(moved.when, { startsAt: "2027-01-08", durationMinutes: 90, title: "Дроби" });
  assert.deepEqual([moved.note, moved.numberIds], ["повторить проценты", ["num_1"]]);
  assert.equal(open(begun, "2027-01-05"), begun, "the same day, and nothing to write");
  assert.equal(open(begun), begun, "«Продолжить» keeps its own time");
  assert.equal(open(on(""), "2027-01-08").when.startsAt, "2027-01-08");

  // A time that has passed goes, whoever opens the form; on the asked day the day is left of it.
  const late = on("2027-01-02T10:00", { note: "повторить" });
  assert.equal(open(late).when.startsAt, "");
  assert.equal(open(late, "2027-01-02").when.startsAt, "2027-01-02");
  assert.equal(open(on("2027-01-01", { note: "повторить" })).when.startsAt, "");

  // The day of an earlier «Составить» does not come back with a form in which nothing was begun; with a begun one it does.
  const switched = { ...emptyFor(EMPTY_SOLO, "2027-01-08"), mode: "manual" as const };
  assert.deepEqual([open(switched).when.startsAt, open(switched).askedDay], ["", undefined]);
  const typed = { ...switched, note: "повторить" };
  assert.equal(open(typed), typed);
});

test("the guards: what the disk gives back is the form, or it is nothing", () => {
  const stored = <T>(value: T): unknown => JSON.parse(JSON.stringify(value));
  assert.equal(isSoloDraft(stored(solo({ speed: 5, numberIds: ["num_1"] }))), true);
  assert.equal(isSoloDraft(stored(solo())), true, "a speed nobody has picked is not written");
  assert.equal(isOpenDraft(stored(EMPTY_OPEN)), true);
  assert.equal(isHomeworkDraft(stored({ ...homework, choices: { usr_1: false } })), true);
  for (const broken of [null, 5, [], {}, { ...solo(), when: null }, { ...solo(), numberIds: [1] }, { ...solo(), mode: "both" }]) assert.equal(isSoloDraft(broken), false);
  assert.equal(isHomeworkDraft({ ...homework, choices: { usr_1: "yes" } }), false);
  // `homework` itself has no `others`, as a form of an older build: it is one still.
  assert.equal(isHomeworkDraft(stored({ ...homework, others: [{ id: "usr_egor2", name: "Егор Лис", login: "egor2" }, { id: "usr_kirill", name: "Кирилл", login: null }] })), true);
  for (const others of [null, "usr_kirill", ["usr_kirill"], [{ id: "usr_kirill", name: "Кирилл" }], [{ id: 1, name: "Кирилл", login: null }]]) assert.equal(isHomeworkDraft({ ...homework, others }), false);
  assert.equal(isOpenDraft({ ...EMPTY_OPEN, capacity: "10" }), false);
});
