// «Новое ДЗ» for more than one student (docs/spec/102-owner-list.md 2.1): who stands in the form, what the sheet «Кому ДЗ» changes, which rows it has.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import {
  MAX_DRAFT_STUDENTS,
  begunStudentNames,
  rowsOfSheet,
  sheetTicks,
  studentOfEnter,
  studentsOfForm,
  topOfSheet,
  withSheetClosed,
  withTick,
  withoutStudents,
} from "@/screens/planner/drafts/draft-students";
import { sameForm, type AddedStudent, type HomeworkDraft } from "@/screens/planner/shared/begun-forms";

const student = (key: string, name = key): AddedStudent => ({ id: `usr_${key}`, name, login: null });
const VERA = student("vera", "Вера Гришина");
const KIRILL = student("kirill", "Кирилл Зайцев");
const SASHA = student("sasha", "Саша Ким");
const TIMUR = student("timur", "Тимур Новиков");

const EMPTY: HomeworkDraft = { studentName: VERA.name, choices: {}, deadlineAt: "", mode: null, dailyMinutes: 30, teacherNote: "", numberIds: [] };
const form = (patch: Partial<HomeworkDraft> = {}): HomeworkDraft => ({ ...EMPTY, ...patch });
const tick = (draft: HomeworkDraft, who: AddedStudent, checked = true) => withTick(draft, VERA.id, who, checked);
const ids = (people: readonly AddedStudent[]) => people.map(({ id }) => id.replace("usr_", ""));
const ticks = (draft: HomeworkDraft) => ids(sheetTicks(draft, VERA));

test("studentsOfForm: the student of the address first, then the added ones in their order, each once", () => {
  assert.deepEqual(ids(studentsOfForm([VERA])), ["vera"]);
  assert.deepEqual(ids(studentsOfForm([VERA], [SASHA, KIRILL])), ["vera", "sasha", "kirill"]);
  assert.deepEqual(ids(studentsOfForm([VERA], [VERA, KIRILL])), ["vera", "kirill"]);
  // Of a lesson its participants, and nobody is added to them.
  assert.deepEqual(ids(studentsOfForm([VERA, TIMUR], undefined)), ["vera", "timur"]);
});

test("withTick: a tick adds, taken away it leaves the form; the rest of the form stays as it was typed", () => {
  const typed = form({ teacherNote: "логарифмы", deadlineAt: "2027-01-08T20:00", numberIds: ["num_1"] });
  const two = tick(tick(typed, KIRILL), SASHA);
  assert.deepEqual(two.others, [KIRILL, SASHA]);
  assert.deepEqual(ticks(two), ["vera", "kirill", "sasha"]);
  assert.deepEqual([two.teacherNote, two.deadlineAt, two.numberIds], ["логарифмы", "2027-01-08T20:00", ["num_1"]]);
  // A second tick of the same changes nothing.
  assert.deepEqual(tick(two, KIRILL).others, [KIRILL, SASHA]);
  assert.deepEqual(tick(two, KIRILL, false).others, [SASHA]);
  // Only what a row needs is kept: the star of the chooser is none of the form's business.
  assert.deepEqual(tick(EMPTY, { ...TIMUR, favorite: true } as AddedStudent).others, [TIMUR]);
});

test("withTick: everybody taken away — the form is untouched again", () => {
  const back = tick(tick(EMPTY, KIRILL), KIRILL, false);
  assert.equal("others" in back && back.others !== undefined, false);
  assert.equal(sameForm(back, EMPTY), true);
});

test("withTick: one student is changed for another inside the sheet — the first leaves his tick, not his row", () => {
  const nobody = tick(EMPTY, VERA, false);
  assert.deepEqual(ticks(nobody), []);
  const kirill = tick(nobody, KIRILL);
  assert.deepEqual([ticks(kirill), kirill.choices], [["kirill"], { usr_vera: false }]);
  // Ticked again, nothing of it is remembered.
  assert.deepEqual(tick(kirill, VERA).choices, {});
});

test("withTick: who was unticked in the form leaves it with the next press in the sheet — its ticks are the list", () => {
  const unticked = form({ others: [KIRILL, SASHA], choices: { usr_kirill: false } });
  assert.deepEqual(ticks(unticked), ["vera", "sasha"]);
  assert.deepEqual(tick(unticked, TIMUR).others, [SASHA, TIMUR]);
  // Ticked there himself, he keeps his place.
  assert.deepEqual([tick(unticked, KIRILL).others, tick(unticked, KIRILL).choices], [[KIRILL, SASHA], {}]);
});

test("withSheetClosed: with nobody added the homework is for the first again; with somebody his untick stands", () => {
  assert.deepEqual(withSheetClosed(tick(EMPTY, VERA, false)).choices, {});
  const kirill = tick(tick(EMPTY, KIRILL), VERA, false);
  assert.equal(withSheetClosed(kirill), kirill);
  // Nothing to write: the same form, or the last begun one would change with a look at the sheet.
  assert.equal(withSheetClosed(EMPTY), EMPTY);
});

test("withoutStudents: a deleted one leaves the list, and alone the first is ticked by himself", () => {
  const two = form({ others: [KIRILL, SASHA], choices: { usr_vera: false } });
  assert.deepEqual([withoutStudents(two, ["usr_sasha"]).others, withoutStudents(two, ["usr_sasha"]).choices], [[KIRILL], { usr_vera: false }]);
  const none = withoutStudents(two, ["usr_sasha", "usr_kirill"]);
  assert.deepEqual([none.others, none.choices], [undefined, {}]);
});

test("begunStudentNames: «Продолжить: …» names who is ticked; with nobody ticked — everybody of the form", () => {
  const names = (patch: Partial<HomeworkDraft>) => begunStudentNames(form(patch), VERA.id);
  assert.deepEqual(names({}), ["Вера Гришина"]);
  assert.deepEqual(names({ others: [KIRILL, SASHA] }), ["Вера Гришина", "Кирилл Зайцев", "Саша Ким"]);
  assert.deepEqual(names({ others: [KIRILL, SASHA], choices: { usr_vera: false, usr_sasha: false } }), ["Кирилл Зайцев"]);
  assert.deepEqual(names({ others: [KIRILL], choices: { usr_vera: false, usr_kirill: false } }), ["Вера Гришина", "Кирилл Зайцев"]);
  // The app was closed with the sheet open and nobody ticked in it.
  assert.deepEqual(names({ choices: { usr_vera: false } }), ["Вера Гришина"]);
});

test("rowsOfSheet: whoever was ticked when the list came stands first, also one the tab does not have; a tick moves nobody", () => {
  const favorites = [KIRILL, SASHA, TIMUR];
  const top = topOfSheet([], [VERA, TIMUR]);
  assert.deepEqual(ids(rowsOfSheet(top, favorites, false)), ["vera", "timur", "kirill", "sasha"]);
  // Another list: those ticked meanwhile come up, and one who is unticked now keeps the place where he was.
  assert.deepEqual(ids(topOfSheet(top, [VERA, KIRILL])), ["vera", "timur", "kirill"]);
  // A search shows whom it has found and nobody else.
  assert.deepEqual(ids(rowsOfSheet(top, [SASHA, TIMUR], true)), ["timur", "sasha"]);
  assert.deepEqual(rowsOfSheet(top, [], true), []);
});

test("studentOfEnter: the only one found who is not ticked; nobody over thirty", () => {
  assert.equal(studentOfEnter([KIRILL], [VERA])?.id, "usr_kirill");
  assert.equal(studentOfEnter([KIRILL], [VERA, KIRILL]), null);
  assert.equal(studentOfEnter([KIRILL, SASHA], [VERA]), null);
  assert.equal(studentOfEnter([], [VERA]), null);
  assert.equal(MAX_DRAFT_STUDENTS, 30);
  assert.equal(studentOfEnter([KIRILL], Array.from({ length: MAX_DRAFT_STUDENTS }, (_, index) => student(String(index)))), null);
});
