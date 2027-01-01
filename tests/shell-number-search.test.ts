// Pure rules of the number search (docs/spec/99-sync-contract.md §7.1): what the field keeps of a typed or pasted text, which
// digits are strong, what stands under the field. The answers themselves: domain-number-suggest, mock-shell.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { LIMITS } from "../src/api/types";
import { getDictionary } from "../src/i18n/get-dictionary";
import { suggestNearNumbers, suggestNumbers, type NumberSuggestTopic } from "../src/domain/number-suggest";
import { shell } from "../src/i18n/mobile/shell";
import { keepSearch, lastSearch, type LastSearch } from "../src/screens/shell/number-search/last-search";
import { isPersistableQueryKey } from "../src/services/query/persist-policy";
import {
  endingNumbers,
  matchedDigits,
  numberToOpen,
  openedNumbers,
  readNumberInput,
  studentBank,
  studentMarks,
  suggestionLabel,
  suggestView,
  withoutLeadingZeros,
  type SuggestAnswer,
} from "../src/screens/shell/number-search/logic";

const ru = getDictionary("ru");
const t = ru.numberSearch;
const copy = shell.ru.numberSearch;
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
    // Found by its end, as a tile shows it.
    assert.equal(strong("010207", "207"), "010[207]");
    assert.equal(strong("2207", "207"), "2[207]");
    // A zero that is not in the number.
    assert.equal(strong("204", "0204"), "[204]");
  });

  it("speaks a row whole; a number of another format has no level", () => {
    assert.equal(suggestionLabel(item("021001", 1), t, ru.common.numberSign), "№ 021001, Показательные уравнения, уровень 1");
    assert.equal(suggestionLabel(item("211"), t, ru.common.numberSign), "№ 211, Показательные уравнения");
    assert.equal(suggestionLabel(item("211"), t, ru.common.numberSign, "не решено"), "№ 211, Показательные уравнения, не решено");
  });

  it("found numbers need no word; more than six say so", () => {
    const rows = [item("021001", 1), item("021002", 2)];
    assert.deepEqual(suggestView(answer({ items: rows }), [], false, t, copy), { note: null, rows, near: false, more: null });
    assert.equal(suggestView(answer({ items: rows, more: true }), [], false, t, copy).more, t.more);
  });

  // Тимур, round 5: the page of 112 is in the phone, and without a connection no search led to it.
  it("without a connection finds the numbers whose pages have been opened", () => {
    const page = (number: string, topic = "Дроби") => ({
      topic: { id: topic, title: topic, description: "", tasksFile: null },
      number: { id: number, number, conditionLatex: null, status: null, note: "", deadlineAt: null, statusUpdatedAt: null },
      notesEnabled: true,
      aiMode: "on" as const,
    });
    const found = (typed: string) => openedNumbers([page("1121"), page("112"), page("010112", "Логарифмы")], typed).items.map(({ number, topicTitle }) => `${number} ${topicTitle}`);
    assert.deepEqual(found("112"), ["112 Дроби", "1121 Дроби"]);
    assert.deepEqual(found("0101"), ["010112 Логарифмы"]);
    assert.deepEqual(found("204"), []);
  });

  it("nothing found: the digits the answer is for, over the neighbours or alone", () => {
    const near = [item("021001"), item("021002")];
    assert.deepEqual(suggestView(answer({ query: "021004", near }), [], false, t, copy), { note: "№ 021004 нет. Похожие:", rows: near, near: true, more: null });
    assert.deepEqual(suggestView(answer({ query: "999" }), [], false, t, copy), { note: "№ 999 нет", rows: [], near: true, more: null });
  });
});

// Round 7 of the test people: 210 opened 021001, «207» of a tile found nothing, eighteen digits offered 120.
describe("number search: the typed number and the others", () => {
  const topic = (id: string, title: string, ...numbers: string[]): NumberSuggestTopic => ({ id, title, homeworkNumbers: numbers.map((number) => ({ number })) });
  const bank = [
    topic("lin", "Линейные уравнения", "111", "112", "120", "121"),
    topic("squ", "Квадратные функции", "204", "207", "211", "215", "218"),
    topic("log", "Логарифмические уравнения", "010204", "010207", "010213"),
    topic("exp", "Показательные уравнения", "021001", "021002", "021003", "022001"),
  ];
  // As the server and `useNumberSuggest` answer.
  const ask = (query: string): SuggestAnswer => {
    const items = suggestNumbers(bank, query, 7);
    const digits = items.length > 0 ? null : withoutLeadingZeros(query);
    const again = digits === null ? [] : suggestNumbers(bank, digits, 7);
    const shown = again.length > 0 ? again : items;
    return { query, items: shown.slice(0, 6), near: shown.length > 0 ? [] : suggestNearNumbers(bank, query), more: shown.length > 6 };
  };
  const seen = (query: string, missed = false) => {
    const view = suggestView(ask(query), bank, missed, t, copy);
    return [view.note, ...view.rows.map((row) => row.number)];
  };
  const opens = (query: string) => numberToOpen(ask(query), bank)?.number ?? null;

  it("says that the typed number is not there, and «Найти» opens nothing in its place", () => {
    assert.deepEqual(seen("210"), ["№ 210 нет. Похожие:", "021001", "021002", "021003"]);
    assert.equal(opens("210"), null);
    assert.deepEqual(seen("999"), ["№ 999 нет"]);
    assert.equal(opens("999"), null);
  });

  it("is silent while the digits go on to a number, and answers «Найти» that has met several", () => {
    assert.deepEqual(seen("20"), [null, "204", "207", "120"]);
    assert.equal(opens("20"), null);
    assert.deepEqual(seen("20", true), ["№ 20 нет. Похожие:", "204", "207", "120"]);
  });

  it("«Найти» opens the typed number, with its zeros or without, and the only one there is", () => {
    assert.equal(opens("211"), "211");
    assert.equal(opens("10204"), "010204");
    assert.equal(opens("010204"), "010204");
    assert.deepEqual(seen("10204"), [null, "010204"]);
    assert.equal(opens("01021"), "010213");
    // Typed with a zero that is not there: 204 is what he looks for.
    assert.deepEqual(seen("0204"), [null, "204", "010204"]);
    assert.equal(opens("0204"), "204");
  });

  it("finds by the last digits, as a tile of a large topic shows a number; a single digit ends too many", () => {
    assert.deepEqual(seen("207"), [null, "207", "010207"]);
    assert.equal(opens("207"), "207");
    // Nothing begins with 15, and that it ends so is why it is there.
    assert.deepEqual(seen("15"), ["Номера, которые кончаются на\u00a015:", "215"]);
    assert.equal(opens("15"), null, "it is not the typed one, and it does not go on from it");
    assert.deepEqual(endingNumbers(bank, "7", []), []);
    const long = [topic("long", "Длинная", ...Array.from({ length: 9 }, (_, index) => `${index + 1}077`))];
    assert.equal(endingNumbers(long, "77", []).length, 4);
    assert.equal(endingNumbers([...bank, ...bank], "207", []).length, 1, "a number that stands in two topics is one row");
  });

  // Игорь, round 9: for 2009 of 022009 … 162009 the neighbours 204 and 207 stood first, then four of fifteen, and no word of the others.
  it("when nothing begins with the digits, what ends with them stands alone, and says when there are more", () => {
    const level = (n: number) => topic(`t${n}`, `Тема ${n}`, `${String(n).padStart(2, "0")}2009`, `${String(n).padStart(2, "0")}2010`);
    const near = [item("204"), item("207")];
    const view = (count: number, extra: Partial<SuggestAnswer> = {}) => suggestView(answer({ query: "2009", near, ...extra }), Array.from({ length: count }, (_, index) => level(index + 2)), false, t, copy);
    const all = view(15);
    assert.deepEqual([all.note, all.rows.length, all.rows[0]?.number, all.rows.at(-1)?.number, all.near, all.more], ["Номера, которые кончаются на\u00a02009:", 15, "022009", "162009", false, null]);
    const long = view(40);
    assert.deepEqual([long.rows.length, long.more], [30, "Есть и другие: добавь цифры спереди"]);
    // Nothing ends with them either: the neighbours, as before.
    assert.deepEqual(suggestView(answer({ query: "2009", near: [item("2001")] }), [], false, t, copy).rows.map((row) => row.number), ["2001"]);
    // Something begins with them: four of the endings under it, and the word is said for them too.
    const beside = view(15, { items: [item("2009")], near: [] });
    assert.deepEqual([beside.note, beside.rows.length, beside.more], [null, 5, "Есть и другие: добавь цифры спереди"]);
    assert.equal(view(15, { items: [item("2009")], near: [], more: true }).more, t.more);
    assert.equal(view(4, { items: [item("2009")], near: [] }).more, null);
  });

  it("the last search is of this run of the app alone: it never goes to the disk, and a sign-out takes it with the cache", () => {
    const kept: unknown[] = [];
    let last: LastSearch | undefined;
    const client = {
      setQueryData: (key: readonly unknown[], value: LastSearch) => {
        kept.push(key);
        last = value;
      },
      getQueryData: () => last,
    } as unknown as Parameters<typeof keepSearch>[0];
    assert.equal(lastSearch(client), null);
    keepSearch(client, { digits: "21", target: { screen: "student.number", number: "218" } });
    assert.deepEqual(lastSearch(client), { digits: "21", target: { screen: "student.number", number: "218" } });
    assert.equal(isPersistableQueryKey(kept[0] as unknown[]), false);
  });

  it("a neighbour shares all but the last two digits", () => {
    assert.deepEqual(seen("021009"), ["№ 021009 нет. Похожие:", "021001", "021002", "021003"]);
    assert.deepEqual(seen("123456789012345678"), ["№ 123456789012345678 нет"]);
  });

  it("a student looks in what his phone has: the topics of his progress, the homeworks of one topic, the pages of the others", () => {
    const progress = { at: 1, topics: [{ id: "squ", title: "Квадратные функции", counts: { green: 0, yellow: 0, red: 1, none: 1, total: 2 }, numbers: [{ id: "a", number: "207", status: "RED" as const }, { id: "b", number: "0211", status: null }] }] };
    const homework = (topicTitle: string, ...numbers: [string, string, "GREEN" | "RED" | null][]) => ({
      topicId: "log", mainTopicTitle: "Логарифмы", topicTitle, numbers: numbers.map(([homeworkNumberId, number, status]) => ({ homeworkNumberId, number, status })),
    });
    const homeworks = { at: 2, assignments: [homework("Логарифмы", ["c", "010207", null]), homework("Логарифмы, Дроби", ["a", "207", "GREEN"], ["d", "1207", null], ["e", "2207", null])] };
    const known = { progress, homeworks };
    const titles = new Map([["d", { id: "fra", title: "Дроби" }]]);
    assert.deepEqual(
      endingNumbers(studentBank(known, titles), "07", []).map(({ number, topicTitle }) => `${number} ${topicTitle}`),
      ["207 Квадратные функции", "010207 Логарифмы", "1207 Дроби"],
      "2207 stands in a homework of two topics nobody has opened: its topic is not known",
    );
    assert.deepEqual([...studentMarks(known)], [["207", "GREEN"]], "of two answers the later one speaks");
    assert.deepEqual([...studentMarks({ progress, homeworks: { ...homeworks, at: 0 } })], [["207", "RED"]]);
    assert.deepEqual(studentBank({ progress: null, homeworks: null }, titles), []);
  });
});
