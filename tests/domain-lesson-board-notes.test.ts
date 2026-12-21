// Ported from the site (tests/lesson-board-notes.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { activeHomeworkUntil, editedAfterPlan, lessonNumberMarks, withManualEdit } from "@/domain/lesson-board-notes";

const generatedAt = new Date("2026-12-09T10:00:00.000Z");

test("ручная правка после подбора — приписка к резюме; до подбора и без резюме — нет", () => {
  const participant = { id: "p1", planSummary: "Есть только один номер.", planGeneratedAt: generatedAt };
  const lessonParams = { title: "Математика", teacherNote: "логарифмы" };

  assert.equal(editedAfterPlan(lessonParams, participant), false);

  const edited = withManualEdit(lessonParams, "p1", new Date("2026-12-09T10:05:00.000Z"));

  // Остальные параметры урока не теряются.
  assert.equal(edited.teacherNote, "логарифмы");
  assert.equal(editedAfterPlan(edited, participant), true);
  // Чужой участник не помечается.
  assert.equal(editedAfterPlan(edited, { ...participant, id: "p2" }), false);
  // Новый подбор после правки — резюме снова свежее.
  assert.equal(editedAfterPlan(edited, { ...participant, planGeneratedAt: "2026-12-09T10:06:00.000Z" }), false);
  // Набор собран вручную, резюме ИИ нет — приписывать не к чему.
  assert.equal(editedAfterPlan(edited, { ...participant, planSummary: null }), false);
});

test("отметка правки переживает мусор в planParams", () => {
  const edited = withManualEdit({ manualEdits: { p0: 5, p2: "2026-12-01T00:00:00.000Z" } }, "p1", generatedAt);

  assert.deepEqual(edited.manualEdits, { p2: "2026-12-01T00:00:00.000Z", p1: generatedAt.toISOString() });
  assert.deepEqual(withManualEdit(null, "p1", generatedAt), { manualEdits: { p1: generatedAt.toISOString() } });
});

test("номера активных ДЗ: прошедший срок не считается, из двух ДЗ — ближайший срок", () => {
  const now = new Date("2026-12-09T12:00:00.000Z");
  const until = activeHomeworkUntil(
    [
      { deadlineAt: new Date("2026-12-12T20:59:00.000Z"), numberIds: ["n112", "n113"] },
      { deadlineAt: new Date("2026-12-10T20:59:00.000Z"), numberIds: ["n113"] },
      { deadlineAt: new Date("2026-12-08T20:59:00.000Z"), numberIds: ["n200"] },
      { deadlineAt: null, numberIds: ["n300"] }
    ],
    now
  );

  assert.deepEqual(until, {
    n112: "2026-12-12T20:59:00.000Z",
    n113: "2026-12-10T20:59:00.000Z"
  });
});

test("lessonNumberMarks: «был на занятии» — только у начавшихся занятий (QA 10.12.2026)", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const marks = lessonNumberMarks(
    [
      { homeworkNumberId: "future", startsAt: new Date("2026-12-10T14:00:00Z") },
      { homeworkNumberId: "noTime", startsAt: null },
      { homeworkNumberId: "past", startsAt: new Date("2026-12-09T14:00:00Z") },
      { homeworkNumberId: "both", startsAt: new Date("2026-12-11T14:00:00Z") },
      { homeworkNumberId: "both", startsAt: new Date("2026-12-01T14:00:00Z") }
    ],
    now
  );

  assert.deepEqual(marks, { future: "planned", noTime: "planned", past: "past", both: "past" });
});
