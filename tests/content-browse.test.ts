// Pure helpers of the content browse screens: the numbers field summary, the facts of a topic's row, why
// «Создать тему» is grey, when a typed text can be saved, the reorder draft.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { getDictionary } from "@/i18n/get-dictionary";
import { createHint, createHintText } from "../src/screens/content/browse/create-hint";
import { topicFacts } from "../src/screens/content/browse/topic-facts";
import { numberGroups, topicsFound } from "../src/screens/content/browse/topic-list-logic";
import { LIST_TOP, applyOrder, atRest, followMoved, isSameOrder, moveInOrder, moveToPlace, reconcileOrder, shiftOf } from "../src/screens/content/browse/topic-order";
import { canSaveLatexDraft, hasLatex } from "../src/screens/content/shared/number-fill-status";
import {
  compressNumbersToRanges,
  NUMBERS_PREVIEW_MAX_LENGTH,
  summarizeNumbersInput,
  truncatePreview,
} from "../src/screens/content/shared/numbers-summary";

describe("numbers field summary", () => {
  it("compresses consecutive numbers into ranges in the recorded spelling", () => {
    assert.equal(compressNumbersToRanges([]), "");
    assert.equal(compressNumbersToRanges(["7"]), "7");
    assert.equal(compressNumbersToRanges(["1", "2", "3", "8", "12", "13"]), "1-3, 8, 12-13");
    assert.equal(compressNumbersToRanges(["051001", "051002", "051003"]), "051001-051003");
  });

  it("never joins values longer than 15 digits into a range", () => {
    assert.equal(compressNumbersToRanges(["1234567890123456", "1234567890123457"]), "1234567890123456, 1234567890123457");
  });

  it("truncates the final list to 120 characters plus dots", () => {
    const long = "1, ".repeat(60);
    const cut = truncatePreview(long);
    assert.equal(cut.endsWith("..."), true);
    assert.equal(cut.length <= NUMBERS_PREVIEW_MAX_LENGTH + 3, true);
    assert.equal(truncatePreview("1-5"), "1-5");
  });

  it("reports empty, unrecognized and parsed input", () => {
    assert.deepEqual(summarizeNumbersInput("   "), { state: "empty", count: 0, first: null, last: null, preview: "" });
    assert.equal(summarizeNumbersInput("abc").state, "unrecognized");
    assert.deepEqual(summarizeNumbersInput("1-5, 8, 12-14"), { state: "ok", count: 9, first: "1", last: "14", preview: "1-5, 8, 12-14" });
  });

  it("keeps leading zeros and drops twins of one number", () => {
    const summary = summarizeNumbersInput("010203, 10203, 010204");
    assert.equal(summary.count, 2);
    assert.equal(summary.first, "010203");
    assert.equal(summary.preview, "010203-010204");
  });
});

describe("topicFacts: a topic's row writes and speaks no zero (97-sync-developer §2.6)", () => {
  const ru = getDictionary("ru");
  const en = getDictionary("en");
  const facts = (totalNumbers: number, studentsWithActivity: number, dict = ru, locale: "ru" | "en" = "ru") => topicFacts({ totalNumbers, studentsWithActivity }, dict, locale);

  it("a topic without numbers says so instead of a zero", () => {
    assert.deepEqual(facts(0, 0), { count: undefined, caption: "номеров пока нет", spoken: "номеров пока нет" });
    assert.equal(facts(0, 0, en, "en").caption, "no problems yet");
  });

  it("the figure stands alone; the students are spoken only above zero", () => {
    assert.deepEqual(facts(8, 0), { count: "8", caption: undefined, spoken: "8 номеров" });
    assert.deepEqual(facts(8, 3), { count: "8", caption: undefined, spoken: "8 номеров · 3 ученика решали" });
  });
});

describe("createHint: what «Создать тему» waits for", () => {
  const t = getDictionary("ru").topics.createForm;
  const empty = { file: null, uploading: false };
  const coming = { file: null, uploading: true };
  const there = { file: { id: "f" }, uploading: false };
  const hint = (theory: typeof empty | typeof there, homework: typeof empty | typeof there, title = "Логарифмы", numbers = "1-5") =>
    createHint({ theory, homework, title, numbers });

  it("names the file that is left once the title and the numbers are there", () => {
    assert.equal(hint(empty, empty), "start");
    assert.equal(hint(empty, there), "theoryLeft");
    assert.equal(hint(there, empty), "homeworkLeft");
    assert.equal(createHintText("theoryLeft", t), "Осталось загрузить файл теории.");
    assert.equal(createHintText("homeworkLeft", t), "Осталось загрузить файл заданий.");
  });

  it("a file on its way is said first, whatever else is missing", () => {
    assert.equal(hint(there, coming), "uploading");
    assert.equal(hint(coming, empty, "", ""), "uploading");
  });

  it("with both files it asks for the title and the numbers, else it is ready", () => {
    assert.equal(hint(there, there), "ready");
    assert.equal(hint(there, there, "  "), "fields");
    assert.equal(hint(there, there, "Логарифмы", " \n"), "fields");
    assert.equal(createHintText("fields", t), "Файлы загружены. Осталось заполнить название и номера.");
  });

  it("names everything while a field and a file are missing: «осталось» would not be true", () => {
    assert.equal(hint(empty, empty, "", ""), "all");
    assert.equal(hint(empty, there, "  "), "all");
    assert.equal(hint(there, empty, "Логарифмы", ""), "all");
    assert.equal(createHintText("all", t), "Нужны название, номера и оба файла.");
  });
});

describe("topics: a place that is typed, a search, tiles by level (test people, round 9)", () => {
  const order = ["a", "b", "c", "d", "e"];

  it("a typed place takes the topic there; out of range it is the nearest end", () => {
    assert.deepEqual(moveToPlace(order, "d", 2), ["a", "d", "b", "c", "e"]);
    assert.deepEqual(moveToPlace(order, "a", 4), ["b", "c", "d", "a", "e"]);
    assert.deepEqual(moveToPlace(order, "b", 99), ["a", "c", "d", "e", "b"]);
    assert.deepEqual(moveToPlace(order, "b", 0), ["b", "a", "c", "d", "e"]);
    assert.equal(moveToPlace(order, "b", 2), order);
    assert.equal(moveToPlace(order, "b", Number.NaN), order);
  });

  it("the page is scrolled by the topics that were passed", () => {
    const heights: Record<string, number> = { a: 10, b: 60, c: 70, d: 80, e: 90 };
    const shift = (after: readonly string[], id: string) => shiftOf(order, after, id, (other) => heights[other] ?? 0);
    assert.equal(shift(moveInOrder(order, "c", "up"), "c"), -60);
    assert.equal(shift(moveInOrder(order, "c", "down"), "c"), 80);
    assert.equal(shift(moveToPlace(order, "e", 2), "e"), -210);
    // A place typed elsewhere was taken by the same press: a to the end, and c one up.
    assert.equal(shift(moveInOrder(moveToPlace(order, "a", 5), "c", "up"), "c"), -70);
  });

  // Разработчик, round 9: from the sixth place up the list could not be scrolled, and every second press took the neighbour.
  it("a moved topic stays under the finger at the ends of the list as well: the room that lacks is added, and given back", () => {
    const size = { viewport: 400, content: 1000 };
    /** Where a row of the list stands on the screen. */
    const seen = (row: number, place: typeof LIST_TOP) => place.before + row - place.offset;
    let place = { ...LIST_TOP, offset: 100 };
    let row = 240;
    const at = seen(row, place);
    for (const step of [-60, -60, -60, -60]) {
      place = followMoved(place, step, size);
      row += step;
      assert.equal(seen(row, place), at);
      assert.ok(place.offset >= 0);
    }
    assert.deepEqual(place, { offset: 0, before: 140, after: 0 });
    for (const step of [60, 60, 60]) place = followMoved(place, step, size);
    assert.deepEqual(place, { offset: 40, before: 0, after: 0 });
    // The end: exactly as much as the scroller needs to get there.
    assert.deepEqual(followMoved({ offset: 600, before: 0, after: 0 }, 60, size), { offset: 660, before: 0, after: 60 });
    // He has scrolled the room over the first row out of sight: it goes, and nothing moves.
    assert.deepEqual(followMoved({ offset: 300, before: 140, after: 0 }, 60, size), { offset: 220, before: 0, after: 0 });
  });

  it("… until it is let go: the room glides out of sight and is taken away, and no row moves with it", () => {
    const size = { viewport: 400, content: 1000 };
    assert.deepEqual(atRest({ offset: 0, before: 140, after: 0 }, size), { glideTo: 140, place: { offset: 0, before: 0, after: 0 } });
    assert.deepEqual(atRest({ offset: 660, before: 0, after: 60 }, size), { glideTo: 600, place: { offset: 600, before: 0, after: 0 } });
    // Out of sight already: nothing glides.
    assert.deepEqual(atRest({ offset: 300, before: 140, after: 0 }, size), { glideTo: 300, place: { offset: 160, before: 0, after: 0 } });
    // A list shorter than the sheet.
    assert.deepEqual(atRest({ offset: 0, before: 60, after: 0 }, { viewport: 400, content: 180 }), { glideTo: 60, place: { offset: 0, before: 0, after: 0 } });
  });

  it("finds a topic by a part of its title", () => {
    const topics = ["Логарифмы", "Логарифмические уравнения", "Объёмы тел"].map((title) => ({ title }));
    assert.deepEqual(topicsFound(topics, " ЛОГ ").map((topic) => topic.title), ["Логарифмы", "Логарифмические уравнения"]);
    assert.equal(topicsFound(topics, "объем").length, 1);
    assert.equal(topicsFound(topics, "  "), topics);
  });

  it("numbers of six digits stand by their first three; one beginning or other codes — as before", () => {
    const of = (...numbers: string[]) => numbers.map((number) => ({ number }));
    assert.deepEqual(numberGroups(of("061001", "061002", "062001", "063001"))?.map((group) => [group.prefix, group.numbers.length]), [["061", 2], ["062", 1], ["063", 1]]);
    assert.equal(numberGroups(of("061001", "061002", "061003", "061004")), null);
    assert.equal(numberGroups(of("118", "062001", "204")), null);
    assert.equal(numberGroups([]), null);
  });
});

describe("texts of a number", () => {

  it("treats blank strings as missing", () => {
    assert.equal(hasLatex(" \n "), false);
    assert.equal(hasLatex("a"), true);
    assert.equal(hasLatex(null), false);
  });

  it("offers save only for a non-blank draft that differs from the saved value", () => {
    assert.equal(canSaveLatexDraft("", null), false);
    assert.equal(canSaveLatexDraft("   ", "x"), false);
    assert.equal(canSaveLatexDraft(" x ", "x"), false);
    assert.equal(canSaveLatexDraft("x + 1", "x"), true);
    assert.equal(canSaveLatexDraft("x", null), true);
  });
});

describe("topic order", () => {
  const order = ["a", "b", "c"];

  it("moves a topic one step and leaves the edges alone", () => {
    assert.deepEqual(moveInOrder(order, "b", "up"), ["b", "a", "c"]);
    assert.deepEqual(moveInOrder(order, "b", "down"), ["a", "c", "b"]);
    assert.equal(moveInOrder(order, "a", "up"), order);
    assert.equal(moveInOrder(order, "c", "down"), order);
    assert.equal(moveInOrder(order, "zzz", "up"), order);
    assert.deepEqual(order, ["a", "b", "c"]);
  });

  it("compares orders", () => {
    assert.equal(isSameOrder(["a", "b"], ["a", "b"]), true);
    assert.equal(isSameOrder(["a", "b"], ["b", "a"]), false);
    assert.equal(isSameOrder(["a"], ["a", "b"]), false);
  });

  it("applies an id order to the cached list and keeps unknown topics at the end", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    assert.deepEqual(
      applyOrder(items, ["c", "a", "b"]).map((item) => item.id),
      ["c", "a", "b", "d"],
    );
  });

  it("reconciles the draft with a changed server list", () => {
    assert.deepEqual(reconcileOrder(["c", "a", "b"], ["a", "b", "c"]), ["c", "a", "b"]);
    // «b» was deleted, «d» was created meanwhile.
    assert.deepEqual(reconcileOrder(["c", "a", "b"], ["a", "c", "d"]), ["c", "a", "d"]);
  });
});
