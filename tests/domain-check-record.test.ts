/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { homeworkChangedAt, homeworkTimes, isLookedAt, isMarkOfOtherWork, isMissingIn, keepCheckRecord, numbersToAsk, recordOfRow, type CheckRecord } from "@/domain/check-record";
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
const words = studentWork.ru.check;
const said = (record: CheckRecord | undefined) => record && checkSummary(record.results, record.numbers, words, record.askedId)?.text.replaceAll("\u00a0", " ");

describe("the checks a device remembers", () => {
  // Даша, round 7: 127 came red and was not on the photo.
  it("tells the mark a number came with from one that is of this homework", () => {
    const first = keepCheckRecord([], page("c1", 0, { "121": "GREEN", "127": "RED" }, { "121": "CORRECT" }), NOTHING);
    assert.equal(isMarkOfOtherWork(first, "id_127", "RED"), true);
    assert.equal(isMarkOfOtherWork(first, "id_121", "GREEN"), false, "the check has judged it");
    // Handed in later and judged wrong; and after that a third photo without it.
    const second = keepCheckRecord(first, page("c2", 10, { "121": "GREEN", "127": "RED" }, { "127": "INCORRECT" }), NOTHING);
    assert.equal(isMarkOfOtherWork(second, "id_127", "RED"), false);
    const third = keepCheckRecord(second, page("c3", 20, { "121": "GREEN", "127": "RED" }, { "121": "CORRECT" }), NOTHING);
    assert.equal(isMarkOfOtherWork(third, "id_127", "RED"), false);
    // The teacher has marked it himself since: known before the homework is read again, and after it.
    const unmarked = keepCheckRecord([], page("c1", 0, { "121": "GREEN", "127": null }, { "121": "CORRECT" }), NOTHING);
    assert.equal(isMarkOfOtherWork(unmarked, "id_127", "RED"), false);
    const marked = keepCheckRecord(unmarked, page("c1", 0, { "121": "GREEN", "127": "RED" }, { "121": "CORRECT" }), NOTHING);
    assert.equal(isMarkOfOtherWork(marked, "id_127", "RED"), false);
    // … also when he has set the very mark it had.
    const cleared = keepCheckRecord(first, page("c1", 0, { "121": "GREEN", "127": null }, { "121": "CORRECT" }), NOTHING);
    assert.equal(isMarkOfOtherWork(keepCheckRecord(cleared, page("c1", 0, { "121": "GREEN", "127": "RED" }, { "121": "CORRECT" }), NOTHING), "id_127", "RED"), false);
    assert.equal(isMarkOfOtherWork([], "id_127", "RED"), false);
  });

  it("a check that has ended keeps its numbers after the next one; the newest one follows the marks", () => {
    const first = keepCheckRecord([], page("c1", 0, { "211": "YELLOW", "215": "RED", "218": null }, { "211": "CORRECT" }), NOTHING);
    assert.equal(said(first[0]), "Засчитано не с первого раза: 211 · Ещё сдать: 215, 218");
    // The next hand-in runs, and ends: the first one is as it was read.
    assert.equal(keepCheckRecord(first, page("c2", 10, { "211": "YELLOW", "215": "RED", "218": null }, {}, "CHECKING"), NOTHING), first);
    const second = keepCheckRecord(first, page("c2", 10, { "211": "YELLOW", "215": "GREEN", "218": "GREEN" }, { "215": "CORRECT", "218": "CORRECT" }), NOTHING);
    assert.deepEqual(second.map((record) => [record.id, said(record), record.completed]), [
      ["c2", "Верно: 215, 218", true],
      ["c1", "Засчитано не с первого раза: 211 · Ещё сдать: 215, 218", false],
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
    // «Ещё сдать: 112» would be a lie beside «Осталось 2 из 3».
    assert.equal(said(thursday[0]), "Верно: 113 · На фото не нашли: 112");
    assert.equal(said(keepCheckRecord(thursday, { ...grown, numbers: grown.numbers.map((entry) => (entry.number === "121" ? { ...entry, status: "GREEN" as const } : entry)) }, NOTHING)[0]), "Верно: 113 · Ещё сдать: 112");
    assert.deepEqual([isMissingIn(thursday[0], "id_112"), isMissingIn(thursday[0], "id_121"), isMissingIn(thursday[0], "id_113")], [true, false, false]);
    // Another phone sees that check for the first time after the change: which number is new it cannot know.
    const [late] = keepCheckRecord([], grown, { changedAt: at(60), askedId: null });
    assert.equal(said(late), "Верно: 113");
    assert.equal(isMissingIn(late, "id_112"), false);
    assert.equal(said(keepCheckRecord([], grown, { changedAt: at(-60), askedId: null })[0]), "Верно: 113 · Ещё сдать: 112, 121");
  });

  // Саша: 218 is with the teacher, he hands in 215 alone — and read that 218 was in no photo.
  it("a number the teacher is to look at stays with him after the next hand-in", () => {
    const first = keepCheckRecord([], page("c1", 0, { "211": "GREEN", "215": "RED", "218": "RED" }, { "211": "CORRECT", "218": "UNCERTAIN" }), NOTHING);
    assert.equal(said(first[0]), "Верно: 211 · Проверит учитель: 218 · Ещё сдать: 215");
    const another = page("c2", 10, { "211": "GREEN", "215": "RED", "218": "RED" }, { "211": "CORRECT" });
    const second = keepCheckRecord(first, another, NOTHING);
    assert.equal(said(second[0]), "Верно: 211 · Проверит учитель: 218 · Ещё сдать: 215");
    assert.equal(isMissingIn(second[0], "id_218"), false);
    assert.equal(isMissingIn(second[0], "id_215"), true);
    // Seen again it is the same record, and through a third check it goes on.
    assert.equal(keepCheckRecord(second, another, NOTHING), second);
    const third = keepCheckRecord(second, page("c3", 20, { "211": "GREEN", "215": "GREEN", "218": "RED" }, { "215": "CORRECT" }), { changedAt: at(30), askedId: null });
    assert.equal(said(third[0]), "Верно: 215 · Проверит учитель: 218");
    // The teacher has marked it: solved, or — unmarked before — not solved. Then his answer is there and nothing is waited for.
    const solved = keepCheckRecord(second, page("c2", 10, { "211": "GREEN", "215": "RED", "218": "YELLOW" }, { "211": "CORRECT" }), NOTHING);
    assert.equal(said(solved[0]), "Верно: 211 · Ещё сдать: 215");
    const unmarked = keepCheckRecord([], page("c1", 0, { "218": null }, { "218": "UNCERTAIN" }), NOTHING);
    // … «не решено» is «do it again», not «never handed in».
    assert.equal(isMissingIn(keepCheckRecord(unmarked, page("c2", 10, { "215": "GREEN", "218": "RED" }, { "215": "CORRECT" }), NOTHING)[0], "id_218"), false);
    // … but photos with no number in them were in vain for this one as well.
    assert.equal(isMissingIn(keepCheckRecord(unmarked, page("c2", 10, { "218": "RED" }, {}), NOTHING)[0], "id_218"), true);
    // A later verdict ends it as well.
    const judged = keepCheckRecord(second, page("c3", 20, { "211": "GREEN", "215": "RED", "218": "RED" }, { "218": "INCORRECT" }), NOTHING);
    assert.equal(said(keepCheckRecord(judged, page("c4", 30, { "211": "GREEN", "215": "RED", "218": "RED" }, { "211": "CORRECT" }), NOTHING)[0]), "Верно: 211 · Перерешать: 218 · Ещё сдать: 215");
  });

  // Даша and Саша, round 10: 113 had come back on Monday; she handed in 112 alone and read «Ещё сдать: 113» over the card that said «Перерешай».
  it("a number that came back from an earlier check is to be solved again, not handed in for the first time", () => {
    const monday = keepCheckRecord([], page("c1", 0, { "112": null, "113": "RED", "120": "RED" }, { "113": "INCORRECT" }), NOTHING);
    assert.equal(said(monday[0]), "Перерешать: 113 · Ещё сдать: 112, 120");
    const tuesday = page("c2", 10, { "112": "GREEN", "113": "RED", "120": "RED" }, { "112": "CORRECT" });
    const second = keepCheckRecord(monday, tuesday, NOTHING);
    // 120 came red from other work and has been handed in nowhere.
    assert.equal(said(second[0]), "Верно: 112 · Перерешать: 113 · Ещё сдать: 120");
    assert.equal(checkSummary(second[0]!.results, second[0]!.numbers, words)?.lines.find(({ tone }) => tone === "RED")?.opens, "id_113");
    assert.deepEqual([isMissingIn(second[0], "id_113"), isMissingIn(second[0], "id_120")], [false, true]);
    // Read again, in the same words, and through a third check; solved, it is no more.
    assert.equal(keepCheckRecord(second, tuesday, NOTHING), second);
    const third = keepCheckRecord(second, page("c3", 20, { "112": "GREEN", "113": "RED", "120": "GREEN" }, { "120": "CORRECT" }), NOTHING);
    assert.equal(said(third[0]), "Верно: 120 · Перерешать: 113");
    assert.equal(said(keepCheckRecord(third, page("c3", 20, { "112": "GREEN", "113": "YELLOW", "120": "GREEN" }, { "120": "CORRECT" }), NOTHING)[0]), "Верно: 120");
    // Its statement turned out to be broken: nothing to solve again.
    assert.equal(said(keepCheckRecord(monday, tuesday, { ...NOTHING, broken: new Set(["id_113"]) })[0]), "Верно: 112 · Ошибка в условии: 113 · Ещё сдать: 120");
  });

  // The record follows the marks at every look: once it had been read as «не решено», the carried verdict compared RED with RED.
  it("«не решено» of the teacher is his answer, whether or not the page was opened in between", () => {
    const left = keepCheckRecord([], page("c1", 0, { "215": null, "218": null }, { "218": "UNCERTAIN" }), NOTHING);
    assert.equal(said(left[0]), "Проверит учитель: 218 · Ещё сдать: 215");
    assert.equal(isLookedAt(left, "id_218", null), false);
    const looked = keepCheckRecord(left, page("c1", 0, { "215": null, "218": "RED" }, { "218": "UNCERTAIN" }), NOTHING);
    assert.equal(said(looked[0]), "Перерешать: 218 · Ещё сдать: 215");
    const next = page("c2", 10, { "215": "GREEN", "218": "RED" }, { "215": "CORRECT" });
    for (const kept of [left, looked]) {
      assert.equal(said(keepCheckRecord(kept, next, NOTHING)[0]), "Верно: 215 · Перерешать: 218");
      assert.equal(isLookedAt(kept, "id_218", "RED"), true);
    }
    // Marked after the next check was recorded: the carried verdict ends as well.
    const carried = keepCheckRecord(left, page("c2", 10, { "215": "GREEN", "218": null }, { "215": "CORRECT" }), NOTHING);
    assert.equal(said(carried[0]), "Верно: 215 · Проверит учитель: 218");
    assert.equal(said(keepCheckRecord(carried, next, NOTHING)[0]), "Верно: 215 · Перерешать: 218");
    assert.equal(isLookedAt(carried, "id_218", "RED"), true);
    // Red from before the verdict: nothing tells that he has looked.
    const red = keepCheckRecord([], page("c1", 0, { "218": "RED" }, { "218": "UNCERTAIN" }), NOTHING);
    assert.equal(isLookedAt(red, "id_218", "RED"), false);
    assert.equal(isLookedAt([], "id_218", "RED"), false);
  });

  // Илья: Анна had marked 211 «не решено» before he opened the homework, and it said «не решено» and «Проверит учитель» side by side.
  describe("«не решено» that the device has never seen come", () => {
    const seen = page("c1", 0, { "211": "RED", "215": "RED" }, { "211": "UNCERTAIN" });
    const first = keepCheckRecord([], seen, NOTHING);
    const DUE = at(3000);
    const row = (updatedAt: string | null, note = "", deadlineAt: string | null = DUE) => new Map([["id_211", { updatedAt, note, deadlineAt }]]);
    const read = (rows: ReturnType<typeof row>, assignedAt: string[] = [], kept = first) => keepCheckRecord(kept, seen, { ...NOTHING, rows, assignedAt });

    it("its page is asked, and a mark set after the check ends the waiting for good", () => {
      assert.equal(said(first[0]), "Проверит учитель: 211 · Ещё сдать: 215");
      assert.deepEqual(numbersToAsk(first, seen).map(({ number, leftAt }) => [number, leftAt]), [["211", at(1)]]);
      const marked = read(row(at(20)));
      assert.equal(said(marked[0]), "Перерешать: 211 · Ещё сдать: 215");
      assert.equal(isLookedAt(marked, "id_211", "RED"), true);
      assert.deepEqual(numbersToAsk(marked, seen), []);
      // Kept: the next look needs no page, and the next hand-in does not bring the old verdict back.
      assert.equal(keepCheckRecord(marked, seen, NOTHING), marked);
      const next = page("c2", 30, { "211": "RED", "215": "GREEN" }, { "215": "CORRECT" });
      assert.equal(said(keepCheckRecord(marked, next, NOTHING)[0]), "Верно: 215 · Перерешать: 211");
    });

    it("red from before the check goes on waiting, and through the next hand-in it is asked about its own check", () => {
      const waits = read(row(at(-300)));
      assert.equal(said(waits[0]), said(first[0]));
      assert.equal(read(row(at(-300)), [], waits), waits, "the same row once more is the same record");
      assert.equal(said(read(row(null))[0]), said(first[0]));
      const next = page("c2", 30, { "211": "RED", "215": "GREEN" }, { "215": "CORRECT" });
      const carried = keepCheckRecord(waits, next, NOTHING);
      assert.equal(said(carried[0]), "Верно: 215 · Проверит учитель: 211");
      // Marked between the two checks: after the one that had left it to him.
      assert.equal(said(keepCheckRecord(carried, next, { ...NOTHING, rows: row(at(20)) })[0]), "Верно: 215 · Перерешать: 211");
    });

    it("a note and a deadline are written into the same row: neither is a mark", () => {
      const noted = read(row(at(20), "не понял"));
      assert.equal(said(noted[0]), said(first[0]));
      // The question was taken back: its row is new again, and it was not the teacher.
      assert.deepEqual(numbersToAsk(noted, seen), []);
      assert.equal(said(read(row(at(25)), [], noted)[0]), said(first[0]));
      const times = homeworkTimes([{ type: "homework-assigned", createdAt: at(20) }, { type: "homework-checked", createdAt: at(1) }]);
      assert.deepEqual(times, [at(20)]);
      assert.equal(said(read(row(new Date(Date.parse(at(20)) - 300).toISOString()), times)[0]), said(first[0]));
    });

    // The teacher cancels another homework with 211, due sooner: the deadline in the row of the number moves, and nothing in the bell tells.
    it("a deadline that has moved since the row was read is no mark, and the next write of it is", () => {
      const waits = read(row(at(-300)));
      const moved = read(row(at(20), "", at(5000)), [], waits);
      assert.equal(said(moved[0]), said(first[0]));
      assert.equal(isLookedAt(moved, "id_211", "RED"), false);
      assert.deepEqual(numbersToAsk(moved, seen).map(({ number }) => number), ["211"], "he is still asked about");
      assert.equal(read(row(at(20), "", at(5000)), [], moved), moved);
      const marked = read(row(at(40), "", at(5000)), [], moved);
      assert.equal(isLookedAt(marked, "id_211", "RED"), true);
      // … and none was left after it.
      assert.equal(isLookedAt(read(row(at(20), "", null), [], waits), "id_211", "RED"), false);
    });

    it("nobody is asked about a number that is solved, unmarked, or answered by the check", () => {
      const others = page("c1", 0, { "211": null, "215": "GREEN", "218": "RED" }, { "211": "UNCERTAIN", "215": "UNCERTAIN", "218": "INCORRECT" });
      assert.deepEqual(numbersToAsk(keepCheckRecord([], others, NOTHING), others), []);
      assert.deepEqual(numbersToAsk(first, undefined), []);
    });
  });

  // Илья: «Перерешать: 220» in red, and on the card of 220 «Ошибка в условии, не у тебя. Спроси учителя».
  it("a number whose statement is broken is not to be solved again, on the page and in the bell", () => {
    const wrong = page("c1", 0, { "218": "GREEN", "220": "RED", "221": "RED" }, { "218": "CORRECT", "220": "INCORRECT", "221": "INCORRECT" });
    const kept = keepCheckRecord([], wrong, { ...NOTHING, broken: new Set(["id_220"]) });
    assert.equal(said(kept[0]), "Верно: 218 · Перерешать: 221 · Ошибка в условии: 220");
    // The teacher has mended it: from then on it is his own mistake.
    assert.equal(said(keepCheckRecord(kept, wrong, { ...NOTHING, broken: new Set() })[0]), "Верно: 218 · Перерешать: 220, 221");
  });

  it("… nor to be handed in when the photos had nothing about it; a record of an earlier build learns it at the next look (Илья, round 9)", () => {
    const homework = page("c1", 0, { "218": "GREEN", "220": null, "221": null }, { "218": "CORRECT" });
    const old = keepCheckRecord([], homework, NOTHING);
    assert.equal(said(old[0]), "Верно: 218 · Ещё сдать: 220, 221");
    assert.equal(isMissingIn(old[0], "id_220"), true);
    const broken = new Set(["id_220", "id_218"]);
    const kept = keepCheckRecord(old, homework, { ...NOTHING, broken });
    assert.equal(said(kept[0]), "Верно: 218 · Ошибка в условии: 220 · Ещё сдать: 221");
    assert.deepEqual([isMissingIn(kept[0], "id_220"), isMissingIn(kept[0], "id_221")], [false, true]);
    assert.equal(keepCheckRecord(kept, homework, { ...NOTHING, broken }), kept);
    // Solved all the same, or the statement is mended: nothing is said of it any more.
    assert.equal(said(keepCheckRecord(kept, page("c1", 0, { "218": "GREEN", "220": "GREEN", "221": null }, { "218": "CORRECT" }), { ...NOTHING, broken })[0]), "Верно: 218 · Ещё сдать: 221");
    assert.equal(said(keepCheckRecord(kept, homework, NOTHING)[0]), "Верно: 218 · Ещё сдать: 220, 221");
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
