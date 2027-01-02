// Marks the server has not taken: src/services/lost-marks and the words of the card (round 5).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { lostMarksText } from "@/components/lost-marks/logic";
import { getMobileDictionary } from "@/i18n/mobile";
import { forgetHomeworkMemory } from "@/services/homework-memory/homework-memory-store";
import { lastPressOf, pressesOf } from "@/services/lost-marks/last-presses";
import { clearLostMarks, dropLostMark, keepLostMark, lostMarksOf, settleLostMarks, subscribeLostMarks, type LostMark } from "@/services/lost-marks/lost-marks-store";

const ru = getMobileDictionary("ru").common.marks;
const en = getMobileDictionary("en").common.marks;
const POLINA = { id: "p", name: "Полина Орлова" };
const ZAHAR = { id: "z", name: "Захар Лебедев" };
const mark = (key: string, number: string, over: Partial<LostMark> = {}): LostMark => ({ key, number, who: null, value: "SOLVED", at: 1_000, ...over });
const plain = (text: string) => text.replaceAll("\u00a0", " ").replaceAll("\n", " ");
const LESSON = "lesson:les";

beforeEach(() => clearLostMarks());

describe("lost marks: the memory", () => {
  it("three marks of two pupils: one is saved after all, the rest is dismissed; another page has its own", () => {
    keepLostMark(LESSON, mark("i1", "010206", { who: POLINA }));
    keepLostMark(LESSON, mark("i2", "010207", { who: POLINA }));
    keepLostMark(LESSON, mark("i3", "521", { who: ZAHAR }));
    keepLostMark("homework:p", mark("n1", "211"));
    const before = lostMarksOf(LESSON);
    assert.equal(lostMarksOf(LESSON), before);
    dropLostMark(LESSON, "i2");
    assert.deepEqual([before.length, lostMarksOf(LESSON).map(({ key }) => key)], [3, ["i1", "i3"]]);
    clearLostMarks(LESSON);
    assert.deepEqual([lostMarksOf(LESSON).length, lostMarksOf("homework:p").length], [0, 1]);
  });

  it("the last press of a number counts", () => {
    keepLostMark(LESSON, mark("i1", "1"));
    keepLostMark(LESSON, mark("i2", "2"));
    keepLostMark(LESSON, mark("i1", "1", { value: "NOT_SOLVED", at: 2_000 }));
    assert.deepEqual(lostMarksOf(LESSON).map(({ key, value }) => `${key}:${value}`), ["i2:SOLVED", "i1:NOT_SOLVED"]);
  });

  it("a newer read that shows that very mark takes it off without a word; an older one, or another mark, does not", () => {
    let told = 0;
    const stop = subscribeLostMarks(() => (told += 1));
    keepLostMark(LESSON, mark("i1", "1"));
    keepLostMark(LESSON, mark("i2", "2", { value: null }));
    keepLostMark(LESSON, mark("i3", "3"));
    keepLostMark(LESSON, mark("i4", "4"));
    told = 0;
    const page = (key: string) => ({ i1: "SOLVED", i2: null, i3: "NOT_SOLVED" })[key];
    settleLostMarks(LESSON, 1_000, page);
    assert.deepEqual([lostMarksOf(LESSON).length, told], [4, 0]);
    settleLostMarks(LESSON, 1_001, page);
    // i4 is not on the page any more: there is nothing left to mark.
    assert.deepEqual([lostMarksOf(LESSON).map(({ key }) => key), told], [["i3"], 1]);
    stop();
  });

  it("a sign-out and a reset of the demo data empty it", () => {
    keepLostMark(LESSON, mark("i1", "1"));
    forgetHomeworkMemory();
    assert.equal(lostMarksOf(LESSON).length, 0);
  });
});

describe("lost marks: the words", () => {
  it("of one student: the numbers alone", () => {
    assert.equal(plain(lostMarksText([mark("a", "010206")], ru)), "Отметка не сохранилась: № 010206");
    assert.equal(plain(lostMarksText([mark("a", "010206"), mark("b", "521")], ru)), "Отметки не сохранились: № 010206, 521");
    assert.equal(plain(lostMarksText([mark("a", "010206"), mark("b", "521")], en)), "Marks not saved: No. 010206, 521");
    assert.equal(plain(lostMarksText([mark("a", "521", { value: null })], ru)), "Отметка не снята: № 521");
    assert.ok(lostMarksText([mark("a", "521")], ru).includes("№\u00a0521"));
  });

  it("in a class: whose they are, by first names, in full for two of the same name", () => {
    const marks = [mark("a", "010206", { who: POLINA }), mark("b", "521", { who: ZAHAR }), mark("c", "010207", { who: POLINA })];
    assert.equal(plain(lostMarksText(marks, ru)), "Не сохранилось: Полина — 010206, 010207; Захар — 521");
    const twins = [mark("a", "1", { who: POLINA }), mark("b", "2", { who: { id: "p2", name: "Полина Белова" } })];
    assert.equal(plain(lostMarksText(twins, en)), "Not saved: Полина Орлова — 1; Полина Белова — 2");
  });

  // Анна, the check of round 5: «Не сохранилось: Полина — 010205» of a mark she had taken off was read as the mark, and «Повторить» took it away.
  it("a mark that was to be taken off is «не снята», in a class too", () => {
    const removed = mark("a", "010205", { who: POLINA, value: null });
    assert.equal(plain(lostMarksText([removed], ru)), "Не снято: Полина — 010205");
    assert.equal(plain(lostMarksText([mark("b", "010206", { who: POLINA }), removed], ru)), "Не сохранилось: Полина — 010206. Не снято: Полина — 010205");
    assert.equal(plain(lostMarksText([mark("b", "120"), mark("a", "118", { value: null })], en)), "Mark not saved: No. 120. Mark not removed: No. 118");
  });

  it("beyond four numbers the rest is counted", () => {
    const many = ["1", "2", "3", "4", "5", "6"].map((number) => mark(number, number));
    assert.equal(plain(lostMarksText(many, ru)), "Отметки не сохранились: № 1, 2, 3, 4 и ещё 2");
  });
});

describe("the marks on their way, outside the page (round of 01.01.2027)", () => {
  const same = (left: string, right: string) => left === right;

  it("a page opened again has the same queue, with the press that waits; another page has its own", async () => {
    const first = lastPressOf<string>("homework:p", same);
    first.press("n1", "YELLOW");
    first.press("n1", "GREEN");
    const again = lastPressOf<string>("homework:p", (left, right) => left === right);
    assert.equal(again, first);
    assert.deepEqual([...again.presses()], [["n1", "GREEN"]]);
    assert.equal(again.press("n1", "RED"), false, "it goes after what is on its way");
    assert.equal(lastPressOf<string>("lesson:p", same).presses().size, 0);
    const sent: string[] = [];
    await first.run("n1", { send: async (value) => void sent.push(value) });
    assert.deepEqual(sent, ["YELLOW", "RED"]);
    assert.equal(again.presses().size, 0);
  });

  // «Занятия» of a card marks the numbers of many lessons, each of which has a page of its own with the same queue.
  it("several queues are looked at as one: every press is seen, and the map is the same until one of them changes", async () => {
    const [first, second] = [lastPressOf<string>("lesson:one", same), lastPressOf<string>("lesson:two", same)];
    const all = pressesOf([first, second]);
    let told = 0;
    const stop = all.subscribe(() => (told += 1));
    assert.equal(all.presses().size, 0);
    first.press("i1", "SOLVED");
    second.press("i2", "PARTIAL");
    assert.deepEqual([...all.presses()], [["i1", "SOLVED"], ["i2", "PARTIAL"]]);
    assert.equal(all.presses(), all.presses());
    await first.run("i1", { send: async () => undefined });
    assert.deepEqual([...all.presses()], [["i2", "PARTIAL"]]);
    assert.equal(told, 3);
    stop();
    await second.run("i2", { send: async () => undefined });
    assert.equal(told, 3);
  });

  it("the next account begins with nothing on its way, and its press does not wait for that of the one before", () => {
    lastPressOf<string>("homework:p", same).press("n1", "YELLOW");
    clearLostMarks();
    const next = lastPressOf<string>("homework:p", same);
    assert.equal(next.presses().size, 0);
    assert.equal(next.press("n1", "GREEN"), true);
  });
});
