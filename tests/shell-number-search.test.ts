// Pure rules of the number search (docs/spec/99-sync-contract.md §7.1): what the field keeps of a typed or pasted text, which
// digits are strong, what stands under the field. The answers themselves: domain-number-suggest, mock-shell.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { LIMITS } from "../src/api/types";
import { getDictionary } from "../src/i18n/get-dictionary";
import { matchedDigits, openedNumbers, readNumberInput, suggestionLabel, suggestView, type SuggestAnswer } from "../src/screens/shell/number-search/logic";

const ru = getDictionary("ru");
const t = ru.numberSearch;
const item = (number: string, level: number | null = null) => ({ number, topicId: "t", topicTitle: "Показательные уравнения", level });
const answer = (extra: Partial<SuggestAnswer>): SuggestAnswer => ({ query: "021", items: [], near: [], more: false, ...extra });

describe("number search: the field", () => {
  it("keeps the digits, no more than the server takes", () => {
    assert.deepEqual(readNumberInput("021001"), { digits: "021001", letters: false });
    assert.deepEqual(readNumberInput(""), { digits: "", letters: false });
    assert.equal(readNumberInput("1".repeat(25)).digits.length, LIMITS.numberSearchMaxDigits);
  });

  it("cleans a pasted number without a word, in either language", () => {
    for (const pasted of ["№ 211", "№211", "No. 211", "no 211", " 2-1.1 ", "№ 211\n"]) assert.deepEqual(readNumberInput(pasted), { digits: "211", letters: false }, pasted);
  });

  it("says that letters are not taken, and keeps the digits beside them", () => {
    for (const typed of ["а", "x", "21а", "номер 211", "No"]) assert.equal(readNumberInput(typed).letters, true, typed);
    assert.equal(readNumberInput("номер 211").digits, "211");
  });
});

describe("number search: the rows", () => {
  it("marks the digits typed already", () => {
    const strong = (number: string, typed: string) => {
      const { from, to } = matchedDigits(number, typed);
      return `${number.slice(0, from)}[${number.slice(from, to)}]${number.slice(to)}`;
    };
    assert.equal(strong("021001", "021"), "[021]001");
    assert.equal(strong("021001", "021004"), "[02100]1", "a neighbour: what it shares with the typed number");
    assert.equal(strong("211", "2115"), "[211]", "the rows of the previous digits while the next answer is on its way");
    // Found without the leading zeros.
    assert.equal(strong("021001", "21"), "0[21]001");
    assert.equal(strong("001023", "1023"), "00[1023]");
  });

  it("speaks a row whole; a number of another format has no level", () => {
    assert.equal(suggestionLabel(item("021001", 1), t, ru.common.numberSign), "№ 021001, Показательные уравнения, уровень 1");
    assert.equal(suggestionLabel(item("211"), t, ru.common.numberSign), "№ 211, Показательные уравнения");
  });

  it("found numbers need no word; more than six say so", () => {
    const rows = [item("021001", 1), item("021002", 2)];
    assert.deepEqual(suggestView(answer({ items: rows }), t), { note: null, rows, near: false, more: null });
    assert.equal(suggestView(answer({ items: rows, more: true }), t).more, t.more);
  });

  // Тимур, round 5: the page of 112 is in the phone, and without a connection no search led to it.
  it("without a connection finds the numbers whose pages have been opened", () => {
    const page = (number: string, topic = "Дроби") => ({
      topic: { id: topic, title: topic, description: "", tasksFile: null },
      number: { id: number, number, conditionLatex: null, status: null, note: "", deadlineAt: null, statusUpdatedAt: null },
      notesEnabled: true,
    });
    const found = (typed: string) => openedNumbers([page("1121"), page("112"), page("010112", "Логарифмы")], typed).map(({ number, topicTitle }) => `${number} ${topicTitle}`);
    assert.deepEqual(found("112"), ["112 Дроби", "1121 Дроби"]);
    assert.deepEqual(found("0101"), ["010112 Логарифмы"]);
    assert.deepEqual(found("204"), []);
  });

  it("nothing found: the digits the answer is for, over the neighbours or alone", () => {
    const near = [item("021001"), item("021002")];
    assert.deepEqual(suggestView(answer({ query: "021004", near }), t), { note: "Номеров, которые начинаются на 021004, нет. Похожие:", rows: near, near: true, more: null });
    assert.deepEqual(suggestView(answer({ query: "999" }), t), { note: "Номеров, которые начинаются на 999, нет.", rows: [], near: false, more: null });
  });
});
