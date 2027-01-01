/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkSummary, missingNumbers, type CheckedNumber, type MarkedNumber } from "@/domain/check-summary";

import { studentWork } from "../src/i18n/mobile/student-work";

const words = studentWork.ru.check;
const result = (number: string, verdict: CheckedNumber["verdict"]): CheckedNumber => ({ homeworkNumberId: `id_${number}`, number, verdict });
const mark = (number: string, status: MarkedNumber["status"]): MarkedNumber => ({ homeworkNumberId: `id_${number}`, number, status });
const line = (results: CheckedNumber[], numbers: MarkedNumber[], asked: string | null = null) => {
  const summary = checkSummary(results, numbers, words, asked && `id_${asked}`);
  return summary && [summary.tone, summary.text.replaceAll("\u00a0", " ")];
};

describe("the line when a check has ended", () => {
  it("names every number that is still to be solved, also the ones the photos had nothing about", () => {
    assert.deepEqual(line([result("204", "CORRECT")], [mark("204", "GREEN"), mark("207", null), mark("211", "RED")]), [
      "warning",
      "Верно: 204 · Ещё сдать: 207, 211",
    ]);
    assert.deepEqual(
      line(
        [result("204", "CORRECT"), result("207", "INCORRECT"), result("211", "UNCERTAIN"), result("215", "UNCERTAIN")],
        [mark("204", "GREEN"), mark("207", "RED"), mark("211", null), mark("215", "RED")],
      ),
      ["warning", "Верно: 204 · Перерешать: 207 · Проверит учитель: 211, 215"],
    );
  });

  it("breaks between its parts and its numbers, not after «Ещё сдать:»", () => {
    const text = checkSummary([result("204", "CORRECT")], [mark("204", "GREEN"), mark("207", null), mark("211", null)], words)?.text;
    assert.equal(text, "Верно:\u00a0204\u00a0· Ещё\u00a0сдать:\u00a0207, 211");
  });

  it("does not call a yellow number simply right", () => {
    assert.deepEqual(line([result("207", "CORRECT")], [mark("207", "YELLOW")]), ["success", "Засчитано не с первого раза: 207"]);
    assert.deepEqual(line([result("204", "CORRECT"), result("207", "CORRECT")], [mark("204", "GREEN"), mark("207", "YELLOW")]), [
      "success",
      "Верно: 204 · Засчитано не с первого раза: 207",
    ]);
  });

  it("does not argue with the mark of the number now", () => {
    // The teacher has taken «верно» back, and solved the other one with him; 300 has left the homework.
    assert.deepEqual(
      line(
        [result("204", "CORRECT"), result("207", "INCORRECT"), result("211", "UNCERTAIN"), result("215", "CORRECT"), result("300", "CORRECT")],
        [mark("204", "RED"), mark("207", "GREEN"), mark("211", "YELLOW"), mark("215", "GREEN")],
      ),
      ["success", "Верно: 215"],
    );
    assert.equal(line([result("204", "CORRECT")], [mark("204", "RED")]), null);
  });

  it("a large homework handed in by parts does not list the rest, but answers about the number that was open", () => {
    const numbers = Array.from({ length: 50 }, (_, index) => mark(String(100 + index), index < 5 ? "GREEN" : null));
    const found = numbers.slice(0, 5).map((entry) => result(entry.number, "CORRECT"));
    const correct = "Верно: 100, 101, 102, 103, 104";
    assert.deepEqual(line(found, numbers), ["success", correct]);
    assert.deepEqual(line(found, numbers, "120"), ["warning", `${correct} · На фото не нашли: 120`]);
    assert.deepEqual(line(found, numbers, "102"), ["success", correct]);
    // «Ещё сдать: 120» beside «Осталось 45 из 50» would be a lie; the words before the first number hold together.
    assert.match(checkSummary(found, numbers, words, "id_120")?.text ?? "", / На фото не\u00a0нашли:\u00a0120$/);
    // Six are still a line.
    assert.deepEqual(line(found, numbers.slice(0, 11)), ["warning", `${correct} · Ещё сдать: 105, 106, 107, 108, 109, 110`]);
  });

  // Саша: «На фото не нашли: 215» in yellow, and right under it «Все номера решены».
  it("a solved number is not looked for, also when it was the open one", () => {
    const numbers = [mark("204", "GREEN"), mark("207", "YELLOW"), mark("211", "GREEN")];
    for (const asked of [null, "207", "211"]) assert.deepEqual(line([result("204", "CORRECT")], numbers, asked), ["success", "Верно: 204"]);
  });

  // Вера, round 6: «Верно: 112» stood in the same yellow as «На фото не нашли: 113» and looked like a mistake.
  it("each thing has the colour of its tiles, and the line of the bell is the same things joined", () => {
    const numbers = [mark("112", "GREEN"), mark("204", "YELLOW"), mark("207", "RED"), mark("211", null), mark("113", null)];
    const summary = checkSummary([result("112", "CORRECT"), result("204", "CORRECT"), result("207", "INCORRECT"), result("211", "UNCERTAIN")], numbers, words);
    assert.deepEqual(
      summary?.lines.map((entry) => entry.tone),
      ["GREEN", "YELLOW", "RED", "waiting", "muted"],
    );
    assert.equal(summary?.lines.map((entry) => entry.text).join("\u00a0· "), summary?.text);
  });

  // Саша, round 7: three red tiles, and the line named two of them.
  it("a number the teacher has marked «не решено» himself is to be solved again with the others, in the order of the homework", () => {
    const left = { ...result("213", "UNCERTAIN"), markedAs: null };
    const results = [result("218", "INCORRECT"), left, result("211", "INCORRECT")];
    const numbers = (status: MarkedNumber["status"]) => [mark("211", "RED"), mark("213", status), mark("218", "RED")];
    assert.deepEqual(line(results, numbers("RED")), ["warning", "Перерешать: 211, 213, 218"]);
    // Not looked at yet: it waits; counted by him: it is not named at all.
    assert.deepEqual(line(results, numbers(null)), ["warning", "Перерешать: 211, 218 · Проверит учитель: 213"]);
    assert.deepEqual(line(results, numbers("GREEN")), ["warning", "Перерешать: 211, 218"]);
    // Red already when the device first saw the verdict: only the row of the number tells that he has looked.
    const red = { ...left, markedAs: "RED" as const };
    assert.deepEqual(line([red], [mark("213", "RED")]), ["warning", "Проверит учитель: 213"]);
    assert.deepEqual(line([{ ...red, looked: true }], [mark("213", "RED")]), ["warning", "Перерешать: 213"]);
  });

  // Тимур, round 7: one number of three handed in, and «На фото не нашли: 113, 120» read as «the photo is bad».
  it("one that an earlier check has sent back stands with those to be solved again, and is not asked for as new", () => {
    const results: CheckedNumber[] = [{ homeworkNumberId: "2", number: "112", verdict: "CORRECT" }, { homeworkNumberId: "4", number: "114", verdict: "INCORRECT" }];
    const marks: MarkedNumber[] = [
      { homeworkNumberId: "1", number: "111", status: "RED", redo: true },
      { homeworkNumberId: "2", number: "112", status: "GREEN" },
      { homeworkNumberId: "3", number: "113", status: null },
      { homeworkNumberId: "4", number: "114", status: "RED" },
    ];
    const summary = checkSummary(results, marks, studentWork.ru.check);
    assert.equal(summary?.text.replaceAll("\u00a0", " "), "Верно: 112 · Перерешать: 111, 114 · Ещё сдать: 113");
    assert.deepEqual(summary?.lines.map(({ opens }) => opens), [undefined, "1", "3"]);
    assert.deepEqual(missingNumbers(results, marks, null).missing.map(({ number }) => number), ["113"]);
  });

  it("what is left is called so; without that word the line says it as before", () => {
    const numbers = [mark("112", "GREEN"), mark("113", null), mark("120", "RED")];
    assert.deepEqual(line([result("112", "CORRECT")], numbers), ["warning", "Верно: 112 · Ещё сдать: 113, 120"]);
    const text = checkSummary([result("112", "CORRECT")], numbers, { ...words, left: undefined })?.text.replaceAll("\u00a0", " ");
    assert.equal(text, "Верно: 112 · На фото не нашли: 113, 120");
  });

  // Алиса, round 8: the line said «Ещё сдать: 502», and the card under it stayed on 501.
  it("a line of numbers that are his move knows the first of them, the others open nothing", () => {
    const numbers = [mark("112", "GREEN"), mark("207", "RED"), mark("211", null), mark("113", null), mark("120", null)];
    const summary = checkSummary([result("112", "CORRECT"), result("207", "INCORRECT"), result("211", "UNCERTAIN")], numbers, words);
    assert.deepEqual(
      summary?.lines.map((entry) => entry.opens ?? null),
      [null, "id_207", null, "id_113"],
    );
  });

  it("a mistake in the statement is not in the red line, and in no colour of a mark", () => {
    const summary = checkSummary([{ ...result("220", "INCORRECT"), broken: true }], [mark("220", "RED")], words);
    assert.deepEqual([summary?.tone, summary?.lines], ["warning", [{ tone: "muted", text: "Ошибка в\u00a0условии:\u00a0220" }]]);
    // The teacher has counted it: nothing is said, as of any verdict he has overruled.
    assert.equal(checkSummary([{ ...result("220", "INCORRECT"), broken: true }], [mark("220", "GREEN")], words), null);
  });

  // Илья, round 9: «Верно: 218 · Ещё сдать: 220» under the card of 220, «Ошибка в условии, не у тебя».
  it("an unsolved number with a broken statement is never asked for, whatever the check has said of it or has not", () => {
    const broken = (number: string, status: MarkedNumber["status"] = null) => ({ ...mark(number, status), broken: true });
    const text = (results: Parameters<typeof checkSummary>[0], numbers: MarkedNumber[], asked: string | null = null) => checkSummary(results, numbers, words, asked && `id_${asked}`)?.text.replaceAll("\u00a0", " ");

    assert.equal(text([result("218", "CORRECT")], [mark("218", "GREEN"), broken("220")]), "Верно: 218 · Ошибка в условии: 220");
    assert.equal(text([result("218", "CORRECT")], [mark("218", "GREEN"), broken("220"), mark("221", null)]), "Верно: 218 · Ошибка в условии: 220 · Ещё сдать: 221");
    // Open when the photos were handed in, alone of many that are left.
    const many = ["301", "302", "303", "304", "305", "306", "307"].map((number) => mark(number, null));
    assert.equal(text([result("218", "CORRECT")], [mark("218", "GREEN"), broken("220"), ...many], "220"), "Верно: 218 · Ошибка в условии: 220");
    // Red from other work, and red by the teacher who had it: the statement is what is wrong.
    assert.equal(text([result("218", "CORRECT")], [mark("218", "GREEN"), broken("220", "RED")]), "Верно: 218 · Ошибка в условии: 220");
    assert.equal(text([{ ...result("220", "UNCERTAIN"), looked: true }], [broken("220", "RED")]), "Ошибка в условии: 220");
    // With the teacher: he has its solution.
    assert.equal(text([result("220", "UNCERTAIN")], [broken("220")]), "Проверит учитель: 220");
    assert.deepEqual(missingNumbers([], [broken("220"), mark("221", null)], null), { missing: [mark("221", null)], allNamed: true });
  });

  it("says whether a yellow number is named: the figure under the bar would repeat it", () => {
    assert.equal(checkSummary([result("207", "CORRECT")], [mark("207", "YELLOW")], words)?.counted, true);
    assert.equal(checkSummary([result("204", "CORRECT")], [mark("204", "GREEN"), mark("207", "YELLOW")], words)?.counted, false);
  });

  it("nothing found has the site's own sentence; a long part is cut with its count", () => {
    assert.equal(line([], [mark("211", null)], "211"), null);
    const numbers = Array.from({ length: 9 }, (_, index) => mark(String(100 + index), "GREEN"));
    const many = numbers.map((entry) => result(entry.number, "CORRECT"));
    assert.deepEqual(line(many, numbers), ["success", "Верно: 100, 101, 102, 103, 104, 105, ещё 3"]);
    // One number is not worth «ещё 1».
    assert.deepEqual(line(many.slice(0, 7), numbers), ["success", "Верно: 100, 101, 102, 103, 104, 105, 106"]);
  });
});
