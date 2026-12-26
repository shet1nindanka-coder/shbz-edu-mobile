// What a request of «Изменить с ИИ» means to the mock (docs/spec/98-sync-contract.md R21): codes, «добавь две» and — since
// the model reads the statements — the words of a statement. One interpreter for a homework, a draft and a lesson.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isCountedAsSolved } from "../src/domain/homework-solved";
import { interpretSetEdit, namesEditAction, problemCountIn, topicsMeantIn } from "../src/mock/rules/homework-edit";
import { createTestMock } from "../src/mock/testing";

const num = (label: string) => `num_${label}`;
const mock = createTestMock();

/** The labels a request removes and adds; Даша's marks are the fixtures'. */
function ask(instruction: string, current: string[], mainTopicId: string | null = "top_linear", studentId = "usr_dasha") {
  const plan = interpretSetEdit(mock.ctx.q, { instruction, current: current.map(num), studentId, mainTopicId });
  const labels = (ids: string[]) => ids.map((id) => mock.store.numbers.get(id)!.number);
  return { remove: labels(plan.remove), add: labels(plan.add) };
}

describe("interpretSetEdit: codes", () => {
  it("removes and adds the numbers the teacher names, in both languages", () => {
    assert.deepEqual(ask("убери 121, добавь 127 и 130", ["112", "121"]), { remove: ["121"], add: ["127", "130"] });
    assert.deepEqual(ask("Remove 112 and 113. Add 118", ["112", "113"]), { remove: ["112", "113"], add: ["118"] });
  });

  it("a code may be called a number or a problem, by one or several", () => {
    assert.deepEqual(ask("Убери номер 112", ["112", "121"]), { remove: ["112"], add: [] });
    assert.deepEqual(ask("уберите задачи 112 и 121", ["112", "121", "130"]), { remove: ["112", "121"], add: [] });
    assert.deepEqual(ask("добавь номера 127 и 130", ["112"]), { remove: [], add: ["127", "130"] });
    assert.deepEqual(ask("добавь ещё номер 127 и задачу № 130", ["112"]), { remove: [], add: ["127", "130"] });
    assert.deepEqual(ask("remove the problem 112, add numbers 127 and 130", ["112"]), { remove: ["112"], add: ["127", "130"] });
  });

  it("«замени» takes one out and puts another in: the named one, or as many as go", () => {
    assert.deepEqual(ask("Замени 112 на 127", ["112", "121"]), { remove: ["112"], add: ["127"] });
    assert.deepEqual(ask("replace number 112 with number 127", ["112", "121"]), { remove: ["112"], add: ["127"] });
    for (const [request, count] of [["замени 112 на другую", 1], ["замени 112 и 121 на другие", 2], ["замени 112, она слишком лёгкая", 1], ["замени 112 на две задачи по логарифмам", 2]] as const) {
      const { remove, add } = ask(request, ["112", "121"]);
      assert.deepEqual([remove[0], add.length, add.some((label) => ["112", "121"].includes(label))], ["112", count, false], request);
    }
  });

  it("a code that no number has is not understood", () => {
    assert.deepEqual(ask("убери 999999", ["112"]), { remove: [], add: [] });
    assert.deepEqual(ask("сделай поинтереснее", ["112"]), { remove: [], add: [] });
  });
});

describe("interpretSetEdit: «добавь две»", () => {
  it("takes the first numbers of the main topic that are neither in the set nor counted", () => {
    const statuses = mock.ctx.q.statusMap("usr_ilya");
    const { add } = ask("добавь две задачи", ["112"], "top_linear", "usr_ilya");
    assert.equal(add.length, 2);
    for (const label of add) {
      assert.notEqual(label, "112");
      assert.equal(isCountedAsSolved(statuses.get(num(label))), false, label);
    }
  });

  it("«ещё» and one problem without a figure are understood too; the word «задачи» is not the topic «Текстовые задачи»", () => {
    const two = ask("добавь две", ["112"]).add;
    for (const request of ["добавь две задачи", "добавь ещё две", "добавь еще две задачи", "Добавьте ещё 2 номера", "add two more problems", "add another two"]) assert.deepEqual(ask(request, ["112"]).add, two, request);
    for (const request of ["добавь ещё одну", "добавь ещё задачу", "add another problem"]) assert.deepEqual(ask(request, ["112"]).add, two.slice(0, 1), request);
    // A word that only begins like a count.
    assert.deepEqual(ask("добавь одинаковые задачи", ["112"]).add, []);
  });

  it("the topic of the new ones is the one after «добавь»", () => {
    const { add } = ask("убери линейные уравнения, добавь две по логарифмам", ["112"]);
    assert.deepEqual([add.length, add.every((label) => label.startsWith("0102"))], [2, true]);
  });

  it("a topic named in the request wins over the main one; without a topic nothing is added", () => {
    const { add } = ask("добавь 2 номера из темы «Системы уравнений»", ["112"]);
    assert.deepEqual([add.length, add.every((label) => label.startsWith("4"))], [2, true]);
    assert.deepEqual(ask("добавь две", [], null), { remove: [], add: [] });
    // In the teacher's own words, as the example of the field says it.
    const logarithms = ask("убери 121, добавь два номера по логарифмам", ["112", "121"]);
    assert.deepEqual([logarithms.remove, logarithms.add.length], [["121"], 2]);
    assert.ok(logarithms.add.every((label) => label.startsWith("0102")));
  });
});

describe("interpretSetEdit: «оставь» and «всего 5»", () => {
  const set = ["112", "113", "118", "120", "121", "124", "127", "130"];

  it("«оставь 519 и 520»: everything else goes", () => {
    for (const request of ["оставь 118 и 121", "Оставьте только номера 118 и 121", "keep 118 and 121", "keep only the problems 118, 121"]) {
      assert.deepEqual(ask(request, set), { remove: ["112", "113", "120", "124", "127", "130"], add: [] }, request);
    }
    // None of the named is in the set: the wish is not to empty it.
    assert.deepEqual(ask("оставь 519 и 520", set), { remove: [], add: [] });
  });

  it("«всего 5 номеров»: the set is cut from its end", () => {
    for (const request of ["всего 5 номеров", "Только 5 номеров", "оставь 5 номеров", "оставь только пять", "номеров много, оставь пять", "5 in total", "keep 5 problems", "only five", "5 номеров всего"]) {
      assert.deepEqual(ask(request, set), { remove: ["124", "127", "130"], add: [] }, request);
    }
    // It is never made longer, and what is no count of problems is none.
    for (const request of ["всего 10 номеров", "только 2 уровень", "всего 20 минут", "leave it as it is", "оставляй как есть"]) assert.deepEqual(ask(request, set), { remove: [], add: [] }, request);
  });

  it("both together: the named ones stay, the rest comes from the beginning", () => {
    for (const request of ["оставь 127 и 130, всего 5 номеров", "127 и 130 обязательно, всего 5 номеров", "keep 127 and 130, 5 in total"]) {
      assert.deepEqual(ask(request, set), { remove: ["120", "121", "124"], add: [] }, request);
    }
  });

  it("goes with «убери» and «добавь»: the new ones are among the five, and «добавь только 2» is no total", () => {
    assert.deepEqual(ask("убери 112, всего 5 номеров", set), { remove: ["112", "127", "130"], add: [] });
    const { remove, add } = ask("добавь 010205, всего 5 номеров", set);
    assert.deepEqual([remove, add], [["121", "124", "127", "130"], ["010205"]]);
    const two = ask("добавь только 2 номера", ["112", "121"]);
    assert.deepEqual([two.remove, two.add.length, ask("убери только 112", set).remove], [[], 2, ["112"]]);
  });

  it("«всего» of an addition or a removal counts what is added or removed, not the set", () => {
    const eight = ["112", "113", "118", "120", "121", "124", "127", "130"];
    for (const request of ["добавь всего 2 номера", "добавь всего две", "add only 2 problems"]) {
      const { remove, add } = ask(request, eight, "top_log");
      assert.deepEqual([remove, add.length], [[], 2], request);
    }
    for (const request of ["добавь по теме всего 1 задачу", "убери всего 2 номера", "убери 2 номера всего", "добавь 010205 и всего 1 задачу"]) {
      assert.deepEqual(ask(request, eight).remove, [], request);
    }
    // «оставь» after another verb, or a clause of its own, is about the set again.
    assert.deepEqual(ask("убери лишние и оставь всего 5 номеров", eight).remove, ["124", "127", "130"]);
    assert.deepEqual(ask("убери 112, чтобы было всего 5 номеров", eight).remove, ["112", "127", "130"]);
    assert.equal(ask("добавь две, всего 5 номеров", eight, "top_log").remove.length, 5);
  });

  it("numbers that cannot go are among the five", () => {
    const plan = interpretSetEdit(mock.ctx.q, { instruction: "всего 3 номера", current: set.map(num), studentId: "usr_dasha", mainTopicId: null, locked: new Set([num("127"), num("130")]) });
    assert.deepEqual([set.filter((label) => !plan.remove.includes(num(label))), plan.cut], [["112", "127", "130"], true]);
  });

  it("names an action: a code in it is no bare mention", () => {
    for (const request of ["оставь 112", "keep 112", "112 и 113, всего 5 номеров", "убери 112"]) assert.equal(namesEditAction(request), true, request);
    for (const request of ["112 слишком лёгкий", "только 2 уровень"]) assert.equal(namesEditAction(request), false, request);
  });
});

describe("interpretSetEdit: words of a statement (site theme 7)", () => {
  it("removes the numbers of the current set whose statement has the words, by their stems", () => {
    // 120 «Ученик задумал число…», 130 «Упростите выражение…», 121 «Найдите корень уравнения».
    assert.deepEqual(ask("убери задачу про задуманное число", ["112", "120", "130"]), { remove: ["120"], add: [] });
    assert.deepEqual(ask("убери «Упростите выражение»", ["112", "120", "130"]), { remove: ["130"], add: [] });
    // Every word has to be there; a number outside the set is not touched.
    assert.deepEqual(ask("убери корень выражения", ["121", "130"]), { remove: [], add: [] });
    assert.deepEqual(ask("убери задачу про задуманное число", ["112", "130"]), { remove: [], add: [] });
  });

  it("the clause ends at the next verb, and a code after «убери» means the code", () => {
    assert.deepEqual(ask("убери упростить и добавь 118", ["112", "130"]), { remove: ["130"], add: ["118"] });
    assert.deepEqual(ask("убери 112, там упростить нечего", ["112", "130"]), { remove: ["112"], add: [] });
  });

  it("words that name no statement remove nothing", () => {
    assert.deepEqual(ask("убери лишние задачи", ["112", "120"]), { remove: [], add: [] });
    assert.deepEqual(ask("убери задачу, которая сложнее", ["112", "120"]), { remove: [], add: [] });
  });
});

describe("a wish for a new set", () => {
  const topicsOf = (text: string) => topicsMeantIn(text, mock.ctx.q.topicsOrdered()).map((topic) => topic.id);

  it("names a topic by a word that only its title has; «задачи» and “problems” name none", () => {
    assert.deepEqual(topicsOf("4 задачи по логарифмам"), ["top_log"]);
    assert.deepEqual(topicsOf("3 задачи на производную"), ["top_derivative"]);
    assert.deepEqual(topicsOf("дискриминант, 4 задачи, без параметра"), []);
    assert.deepEqual(topicsOf("the discriminant, 4 problems, no parameter"), []);
    for (const text of ["текстовые задачи", "две текстовые", "5 текстовых задач"]) assert.deepEqual(topicsOf(text), ["top_word"], text);
  });

  it("says how many problems it wants, in figures or in words", () => {
    for (const [text, count] of [
      ["дискриминант, 4 задачи, без параметра", 4],
      ["the discriminant, 4 problems, no parameter", 4],
      ["логарифмы, 2 уровень, не больше 5 номеров", 5],
      ["три новых номера", 3],
      ["10 штук по логарифмам", 10],
      ["five easy problems", 5],
    ] as const) {
      assert.equal(problemCountIn(text), count, text);
    }
    for (const text of ["", "логарифмы, 2 уровень, без задач с параметром", "30 минут, задачи посложнее", "номер 121", "0 задач"]) assert.equal(problemCountIn(text), null, text);
  });
});
