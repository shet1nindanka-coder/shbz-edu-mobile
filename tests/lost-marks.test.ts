// Marks the server has not taken: src/services/lost-marks and the words of the card (round 5).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";

import { QueryClient } from "@tanstack/react-query";

import { ApiError } from "@/api/errors";
import { lessonMark, pressLessonMark, sendLessonMark } from "@/components/lessons/lesson-marks";
import { lostMarksText, refusalText } from "@/components/lost-marks/logic";
import { getMobileDictionary } from "@/i18n/mobile";
import { forgetHomeworkMemory } from "@/services/homework-memory/homework-memory-store";
import { lastPressOf, pressesOf } from "@/services/lost-marks/last-presses";
import {
  clearLostMarks,
  dropLostMark,
  forgetRefusals,
  keepLostMark,
  lostMarksOf,
  marksWaitOf,
  settleLostMarks,
  subscribeLostMarks,
  type LostMark,
} from "@/services/lost-marks/lost-marks-store";

const ru = getMobileDictionary("ru").common.marks;
const en = getMobileDictionary("en").common.marks;
const POLINA = { id: "p", name: "Полина Орлова" };
const ZAHAR = { id: "z", name: "Захар Лебедев" };
const mark = (key: string, number: string, over: Partial<LostMark> = {}): LostMark => ({ key, number, who: null, value: "SOLVED", at: 1_000, ...over });
const plain = (text: string) => text.replaceAll("\u00a0", " ").replaceAll("\n", " ");
const LESSON = "lesson:les";
const TOO_OFTEN = new ApiError({ code: "rateLimited", message: "Слишком часто.", status: 429, retryAfterSeconds: 30 });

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
    keepLostMark(LESSON, mark("i1", "1", { refusal: TOO_OFTEN }));
    forgetHomeworkMemory();
    assert.deepEqual([lostMarksOf(LESSON).length, marksWaitOf("lesson")], [0, null]);
  });

  it("why it was refused stays with the mark until it has been read; a number that has left is told once", () => {
    keepLostMark(LESSON, mark("i1", "1", { who: POLINA, refusal: TOO_OFTEN }));
    keepLostMark(LESSON, mark("i2", "2", { who: ZAHAR, refusal: ApiError.network("нет связи") }));
    keepLostMark(LESSON, mark("i3", "3", { who: ZAHAR, refusal: TOO_OFTEN }));
    const said = () => lostMarksOf(LESSON).map((lost) => refusalText(lost, "не сохранено"));
    // Of a lost connection the server has said nothing.
    assert.deepEqual(said(), ["Слишком часто.", null, "Слишком часто."]);
    forgetRefusals(LESSON, ZAHAR.id);
    assert.deepEqual(said(), ["Слишком часто.", null, null]);
    const gone: string[] = [];
    const read = (at: number) => settleLostMarks(LESSON, at, () => undefined, ({ key }) => gone.push(key));
    read(1_000);
    read(1_001);
    read(1_002);
    assert.deepEqual([gone, lostMarksOf(LESSON).length], [["i1", "i2", "i3"], 0]);
  });

  it("a wait holds for all marks of a kind, also when the mark is dropped, closed or pressed anew", () => {
    keepLostMark(LESSON, mark("i1", "1", { at: 5_000, refusal: TOO_OFTEN }));
    const wait = marksWaitOf("lesson");
    assert.deepEqual([wait, marksWaitOf("homework")], [{ seconds: 30, at: 5_000 }, null]);
    dropLostMark(LESSON, "i1");
    keepLostMark("lesson:other", mark("i9", "9", { refusal: ApiError.network("нет связи") }));
    clearLostMarks(LESSON);
    assert.equal(marksWaitOf("lesson"), wait);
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

// Whichever of its two pages a number of a lesson was pressed on (101 §18.3).
describe("what comes of a mark of a lesson", () => {
  const pressed = { lessonId: "les", participantId: "p", studentName: "Полина Орлова", itemId: "i1", number: "010206" };
  const BOARD = ["planner", "getLessonBoard", "les"];
  const CARD = ["teacherStudents", "listStudentLessons", "usr"];

  it("is in both pages, and the saved one and the refusal are beside the queue", async () => {
    const cache = new QueryClient();
    const item = { id: "i1", result: null, studentStatus: null, markedAt: null };
    cache.setQueryData(BOARD, { participants: [{ id: "p", items: [item] }] });
    cache.setQueryData(CARD, { lessons: [{ id: "les", items: [{ id: "i1", result: null }] }, { id: "other", items: [] }] });
    const shown = () => {
      const board = cache.getQueryData<{ participants: { items: (typeof item)[] }[] }>(BOARD)!;
      const card = cache.getQueryData<{ lessons: { items: { result: string | null }[] }[] }>(CARD)!;
      return [board.participants[0]!.items[0]!.result, card.lessons[0]!.items[0]!.result];
    };
    const answers: (() => unknown)[] = [
      () => ({ ok: true, result: "PARTIAL", studentStatus: "YELLOW", savedAt: "2026-11-16T09:00:01.000Z" }),
      () => {
        throw TOO_OFTEN;
      },
    ];
    const api = { planner: { setItemResult: async () => answers.shift()!() } } as never;

    assert.equal(pressLessonMark(pressed, lessonMark("PARTIAL", 0)), true);
    // The other page, before the request has gone.
    assert.equal(pressLessonMark(pressed, lessonMark("SOLVED", 0)), false);
    // What is on its way lies over the pages, not in what goes to the disk.
    assert.deepEqual(shown(), [null, null]);
    await assert.rejects(sendLessonMark(api, cache, pressed));
    assert.deepEqual(shown(), ["PARTIAL", "PARTIAL"]);
    const queue = lastPressOf<ReturnType<typeof lessonMark>>("lesson:les", () => false);
    assert.deepEqual([...queue.saved()].map(([key, { value, at }]) => [key, value.result, at]), [["i1", "PARTIAL", Date.parse("2026-11-16T09:00:01.000Z")]]);
    assert.deepEqual(lostMarksOf(LESSON).map(({ key, value, who, refusal }) => [key, value, who?.name, refusal]), [["i1", "SOLVED", "Полина Орлова", TOO_OFTEN]]);
    assert.equal(marksWaitOf("lesson")?.seconds, 30);
    // Pressed again, it is not lost any more.
    pressLessonMark(pressed, lessonMark("SOLVED", 0));
    assert.equal(lostMarksOf(LESSON).length, 0);
    cache.clear();
  });
});
