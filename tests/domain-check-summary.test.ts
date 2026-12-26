/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkSummary, type CheckedNumber, type MarkedNumber } from "@/domain/check-summary";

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
      "Верно: 204 · На фото не нашли: 207, 211",
    ]);
    assert.deepEqual(
      line(
        [result("204", "CORRECT"), result("207", "INCORRECT"), result("211", "UNCERTAIN"), result("215", "UNCERTAIN")],
        [mark("204", "GREEN"), mark("207", "RED"), mark("211", null), mark("215", "RED")],
      ),
      ["warning", "Верно: 204 · Перерешать: 207 · Проверит учитель: 211, 215"],
    );
  });

  it("breaks between its parts and its numbers, not inside «не нашли: 207»", () => {
    const text = checkSummary([result("204", "CORRECT")], [mark("204", "GREEN"), mark("207", null), mark("211", null)], words)?.text;
    assert.equal(text, "Верно:\u00a0204\u00a0· На фото не\u00a0нашли:\u00a0207, 211");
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
    // Six are still a line.
    assert.deepEqual(line(found, numbers.slice(0, 11)), ["warning", `${correct} · На фото не нашли: 105, 106, 107, 108, 109, 110`]);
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

  it("a mistake in the statement is not in the red line, and in no colour of a mark", () => {
    const summary = checkSummary([{ ...result("220", "INCORRECT"), broken: true }], [mark("220", "RED")], words);
    assert.deepEqual([summary?.tone, summary?.lines], ["warning", [{ tone: "muted", text: "Ошибка в\u00a0условии:\u00a0220" }]]);
    // The teacher has counted it: nothing is said, as of any verdict he has overruled.
    assert.equal(checkSummary([{ ...result("220", "INCORRECT"), broken: true }], [mark("220", "GREEN")], words), null);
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
