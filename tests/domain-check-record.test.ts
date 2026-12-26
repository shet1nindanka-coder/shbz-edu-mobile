/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { homeworkChangedAt, isLookedAt, isMissingIn, keepCheckRecord, recordOfRow, type CheckRecord } from "@/domain/check-record";
import { checkSummary, type CheckedNumber, type MarkedNumber } from "@/domain/check-summary";

import { studentWork } from "../src/i18n/mobile/student-work";

const NOON = Date.parse("2026-12-26T09:00:00.000Z");
const at = (minutes: number) => new Date(NOON + minutes * 60_000).toISOString();
type Marks = Record<string, MarkedNumber["status"]>;
const page = (id: string, minutes: number, marks: Marks, results: Record<string, CheckedNumber["verdict"]>, status: "DONE" | "FAILED" | "CHECKING" = "DONE") => ({
  totalNumbers: Object.keys(marks).length,
  solvedCount: Object.values(marks).filter((mark) => mark === "GREEN" || mark === "YELLOW").length,
  numbers: Object.entries(marks).map(([number, mark]) => ({ homeworkNumberId: `id_${number}`, number, status: mark })),
  latestCheck: { id, status, createdAt: at(minutes), checkedAt: status === "CHECKING" ? null : at(minutes + 1), results: Object.entries(results).map(([number, verdict]) => ({ homeworkNumberId: `id_${number}`, number, verdict })) },
});
const NOTHING = { changedAt: null, askedId: null };
const said = (record: CheckRecord | undefined) => record && checkSummary(record.results, record.numbers, studentWork.ru.check, record.askedId)?.text.replaceAll("\u00a0", " ");

describe("the checks a device remembers", () => {
  it("a check that has ended keeps its numbers after the next one; the newest one follows the marks", () => {
    const first = keepCheckRecord([], page("c1", 0, { "211": "YELLOW", "215": "RED", "218": null }, { "211": "CORRECT" }), NOTHING);
    assert.equal(said(first[0]), "Засчитано не с первого раза: 211 · На фото не нашли: 215, 218");
    // The next hand-in runs, and ends: the first one is as it was read.
    assert.equal(keepCheckRecord(first, page("c2", 10, { "211": "YELLOW", "215": "RED", "218": null }, {}, "CHECKING"), NOTHING), first);
    const second = keepCheckRecord(first, page("c2", 10, { "211": "YELLOW", "215": "GREEN", "218": "GREEN" }, { "215": "CORRECT", "218": "CORRECT" }), NOTHING);
    assert.deepEqual(second.map((record) => [record.id, said(record), record.completed]), [
      ["c2", "Верно: 215, 218", true],
      ["c1", "Засчитано не с первого раза: 211 · На фото не нашли: 215, 218", false],
    ]);
    // The teacher has corrected 215 since.
    const corrected = keepCheckRecord(second, page("c2", 10, { "211": "YELLOW", "215": "YELLOW", "218": "GREEN" }, { "215": "CORRECT", "218": "CORRECT" }), NOTHING);
    assert.equal(said(corrected[0]), "Верно: 218 · Засчитано не с первого раза: 215");
    assert.equal(said(corrected[1]), said(second[1]));
  });

  it("nothing new is the same object; a check that broke off or runs is no record", () => {
    const done = page("c1", 0, { "113": "GREEN" }, { "113": "CORRECT" });
    const kept = keepCheckRecord([], done, NOTHING);
    assert.equal(keepCheckRecord(kept, done, { changedAt: at(500), askedId: "id_113" }), kept);
    assert.equal(keepCheckRecord(kept, undefined, NOTHING), kept);
    assert.equal(keepCheckRecord(kept, page("c2", 5, { "113": "GREEN" }, {}, "FAILED"), NOTHING), kept);
  });

  // The teacher adds № 121 on Tuesday; on Thursday the page said «На фото не нашли: 121» about the photos of Monday.
  it("a number that came after the check is never missing in its photos, however long ago it came", () => {
    const monday = keepCheckRecord([], page("c1", 0, { "112": null, "113": "GREEN" }, { "113": "CORRECT" }), NOTHING);
    const grown = page("c1", 0, { "112": null, "113": "GREEN", "121": null }, { "113": "CORRECT" });
    // The bell has let its row about the change go: the record knows without it.
    const thursday = keepCheckRecord(monday, grown, NOTHING);
    assert.equal(said(thursday[0]), "Верно: 113 · На фото не нашли: 112");
    assert.deepEqual([isMissingIn(thursday[0], "id_112"), isMissingIn(thursday[0], "id_121"), isMissingIn(thursday[0], "id_113")], [true, false, false]);
    // Another phone sees that check for the first time after the change: which number is new it cannot know.
    const [late] = keepCheckRecord([], grown, { changedAt: at(60), askedId: null });
    assert.equal(said(late), "Верно: 113");
    assert.equal(isMissingIn(late, "id_112"), false);
    assert.equal(said(keepCheckRecord([], grown, { changedAt: at(-60), askedId: null })[0]), "Верно: 113 · На фото не нашли: 112, 121");
  });

  // Саша: 218 is with the teacher, he hands in 215 alone — and read that 218 was in no photo.
  it("a number the teacher is to look at stays with him after the next hand-in", () => {
    const first = keepCheckRecord([], page("c1", 0, { "211": "GREEN", "215": "RED", "218": "RED" }, { "211": "CORRECT", "218": "UNCERTAIN" }), NOTHING);
    assert.equal(said(first[0]), "Верно: 211 · Проверит учитель: 218 · На фото не нашли: 215");
    const another = page("c2", 10, { "211": "GREEN", "215": "RED", "218": "RED" }, { "211": "CORRECT" });
    const second = keepCheckRecord(first, another, NOTHING);
    assert.equal(said(second[0]), "Верно: 211 · Проверит учитель: 218 · На фото не нашли: 215");
    assert.equal(isMissingIn(second[0], "id_218"), false);
    assert.equal(isMissingIn(second[0], "id_215"), true);
    // Seen again it is the same record, and through a third check it goes on.
    assert.equal(keepCheckRecord(second, another, NOTHING), second);
    const third = keepCheckRecord(second, page("c3", 20, { "211": "GREEN", "215": "GREEN", "218": "RED" }, { "215": "CORRECT" }), { changedAt: at(30), askedId: null });
    assert.equal(said(third[0]), "Верно: 215 · Проверит учитель: 218");
    // The teacher has marked it: solved, or — unmarked before — not solved. Then his answer is there and nothing is waited for.
    const solved = keepCheckRecord(second, page("c2", 10, { "211": "GREEN", "215": "RED", "218": "YELLOW" }, { "211": "CORRECT" }), NOTHING);
    assert.equal(said(solved[0]), "Верно: 211 · На фото не нашли: 215");
    const unmarked = keepCheckRecord([], page("c1", 0, { "218": null }, { "218": "UNCERTAIN" }), NOTHING);
    assert.equal(isMissingIn(keepCheckRecord(unmarked, page("c2", 10, { "218": "RED" }, {}), NOTHING)[0], "id_218"), true);
    // A later verdict ends it as well.
    const judged = keepCheckRecord(second, page("c3", 20, { "211": "GREEN", "215": "RED", "218": "RED" }, { "218": "INCORRECT" }), NOTHING);
    assert.equal(said(keepCheckRecord(judged, page("c4", 30, { "211": "GREEN", "215": "RED", "218": "RED" }, { "211": "CORRECT" }), NOTHING)[0]), "Верно: 211 · На фото не нашли: 215, 218");
  });

  // The record follows the marks at every look: once it had been read as «не решено», the carried verdict compared RED with RED.
  it("«не решено» of the teacher is his answer, whether or not the page was opened in between", () => {
    const left = keepCheckRecord([], page("c1", 0, { "215": null, "218": null }, { "218": "UNCERTAIN" }), NOTHING);
    assert.equal(said(left[0]), "Проверит учитель: 218 · На фото не нашли: 215");
    assert.equal(isLookedAt(left, "id_218", null), false);
    const looked = keepCheckRecord(left, page("c1", 0, { "215": null, "218": "RED" }, { "218": "UNCERTAIN" }), NOTHING);
    assert.equal(said(looked[0]), "На фото не нашли: 215");
    const next = page("c2", 10, { "215": "GREEN", "218": "RED" }, { "215": "CORRECT" });
    for (const kept of [left, looked]) {
      assert.equal(said(keepCheckRecord(kept, next, NOTHING)[0]), "Верно: 215 · На фото не нашли: 218");
      assert.equal(isLookedAt(kept, "id_218", "RED"), true);
    }
    // Marked after the next check was recorded: the carried verdict ends as well.
    const carried = keepCheckRecord(left, page("c2", 10, { "215": "GREEN", "218": null }, { "215": "CORRECT" }), NOTHING);
    assert.equal(said(carried[0]), "Верно: 215 · Проверит учитель: 218");
    assert.equal(said(keepCheckRecord(carried, next, NOTHING)[0]), "Верно: 215");
    assert.equal(isLookedAt(carried, "id_218", "RED"), true);
    // Red from before the verdict: nothing tells that he has looked.
    const red = keepCheckRecord([], page("c1", 0, { "218": "RED" }, { "218": "UNCERTAIN" }), NOTHING);
    assert.equal(isLookedAt(red, "id_218", "RED"), false);
    assert.equal(isLookedAt([], "id_218", "RED"), false);
  });

  it("the number that was open at the hand-in is answered about on every visit", () => {
    const marks: Marks = Object.fromEntries(Array.from({ length: 20 }, (_, index) => [String(100 + index), index === 0 ? "GREEN" : null]));
    const [record] = keepCheckRecord([], page("c1", 0, marks, { "100": "CORRECT" }), { changedAt: null, askedId: "id_110" });
    assert.equal(said(record), "Верно: 100 · На фото не нашли: 110");
    assert.equal(said(keepCheckRecord([record!], page("c1", 0, marks, { "100": "CORRECT" }), { changedAt: null, askedId: "id_115" })[0]), "Верно: 100 · На фото не нашли: 110");
  });
});

describe("the record of a row of the bell", () => {
  const row = (minutes: number, type = "homework-checked", id = "hw_1") => ({ type, params: { variant: "edited" }, target: { screen: "student.homework", assignmentId: id }, createdAt: at(minutes) });
  const record = (id: string, minutes: number) => ({ id, at: at(minutes) });

  it("is the one that ended when the row was written", () => {
    const rows = [row(10), row(0), row(10, "homework-checked", "hw_2")];
    const records = [record("c2", 10), record("c1", 0)];
    assert.equal(recordOfRow(rows[0]!, rows, "hw_1", records)?.id, "c2");
    assert.equal(recordOfRow(rows[1]!, rows, "hw_1", records)?.id, "c1");
    assert.equal(recordOfRow(rows[1]!, rows, "hw_1", [record("c2", 10)]), null);
    assert.equal(recordOfRow(rows[1]!, rows, "hw_1", []), null);
  });

  it("two checks within a minute do not take each other's row", () => {
    const rows = [row(0.5), row(0)];
    assert.equal(recordOfRow(rows[1]!, rows, "hw_1", [record("c2", 0.5)]), null);
    assert.equal(recordOfRow(rows[0]!, rows, "hw_1", [record("c2", 0.5)])?.id, "c2");
  });

  it("the last change of a homework is the newest one of its own", () => {
    const edit = (minutes: number, id = "hw_1") => row(minutes, "homework-assigned", id);
    assert.equal(homeworkChangedAt([edit(5), edit(90, "hw_2"), edit(30), row(60)], "hw_1"), at(30));
    assert.equal(homeworkChangedAt([row(60)], "hw_1"), null);
  });
});
