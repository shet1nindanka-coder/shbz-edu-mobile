// «Изменить с ИИ» of an issued homework: what a press on a number writes into the wish, and why the AI has changed nothing.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { AssignBoardResponse, HomeworkNumberStatus, TeacherHomeworkAssignment } from "../src/api/types";
import { getMobileDictionary } from "../src/i18n/mobile";
import { format } from "../src/lib/i18n";
import { asksForDeadline, editRefusalReasons, refusalNeedsBoard, removableFirst, toggleRemoval, wishedRemovals } from "../src/screens/teacher/card/ai-edit-logic";

const PHRASE = "убери {numbers}";

describe("AI edit: a press on a number writes it into the wish", () => {
  it("collects the numbers in one phrase and takes them out again", () => {
    const one = toggleRemoval("", "010205", PHRASE);
    assert.equal(one, "убери 010205");
    const two = toggleRemoval(one, "010206", PHRASE);
    assert.equal(two, "убери 010205, 010206");
    assert.deepEqual(wishedRemovals(two), ["010205", "010206"]);
    assert.equal(toggleRemoval(two, "010205", PHRASE), "убери 010206");
    assert.equal(toggleRemoval(one, "010205", PHRASE), "");
  });

  it("leaves the teacher's own words where they are", () => {
    const typed = "добавь 121.";
    const with205 = toggleRemoval(typed, "205", PHRASE);
    assert.equal(with205, "добавь 121, убери 205");
    assert.equal(toggleRemoval(with205, "205", PHRASE), "добавь 121");
    assert.equal(toggleRemoval("Убери № 205 и добавь два по логарифмам", "206", PHRASE), "убери 205, 206 и добавь два по логарифмам");
    assert.equal(toggleRemoval("убери 205, добавь 121", "205", PHRASE), "добавь 121");
    assert.deepEqual(wishedRemovals("добавь 121"), []);
    assert.equal(toggleRemoval("", "205", getMobileDictionary("en").teacher.aiEdit.remove), "remove 205");
  });
});

describe("AI edit: why nothing has changed", () => {
  const homework = (statuses: Record<string, HomeworkNumberStatus | null>, judged: string[] = []) =>
    ({
      numbers: Object.entries(statuses).map(([number, status]) => ({ homeworkNumberId: `n${number}`, number, status })),
      checks: [{ results: judged.map((number) => ({ number })) }],
    }) as unknown as TeacherHomeworkAssignment;
  const board = (statuses: Record<string, HomeworkNumberStatus | null>) =>
    ({ topics: [{ numbers: Object.entries(statuses).map(([number, status]) => ({ id: `n${number}`, number, status })) }] }) as unknown as AssignBoardResponse;
  const texts = getMobileDictionary("ru").teacher.aiEdit.reasons;
  const say = (wish: string, hw: TeacherHomeworkAssignment, bank: AssignBoardResponse | null = null) =>
    editRefusalReasons(wish, hw, bank).map((reason) => format(texts[reason.kind], { n: "n" in reason ? reason.n : "", found: "found" in reason ? reason.found : "" }));

  it("says of every number of the wish why it was left, and that the deadline is not the AI's", () => {
    const hw = homework({ "112": null, "113": "RED", "121": null }, ["121"]);
    const bank = board({ "112": null, "113": "RED", "118": "GREEN", "119": null });
    assert.deepEqual(say("Добавь номер 118 и перенеси срок на 30 декабря", hw, bank), ["№ 118 уже засчитан ученику", "Срок ИИ не меняет"]);
    assert.deepEqual(say("убери 113 и 121", hw), ["№ 113 ученик уже решал — он остаётся", "№ 121 ученик уже решал — он остаётся"]);
    assert.deepEqual(say("добавь 112", hw, bank), ["№ 112 уже в этом ДЗ"]);
    assert.deepEqual(say("добавь 999", hw, bank), ["Номера 999 нет в темах"]);
    assert.deepEqual(say("замени 113 на 118", hw, bank), ["№ 113 ученик уже решал — он остаётся", "№ 118 уже засчитан ученику"]);
  });

  it("finds the full number behind its tail", () => {
    const hw = homework({ "010205": null, "010206": null });
    assert.deepEqual(say("убери 205", hw), ["В ДЗ нет № 205, есть № 010205"]);
    assert.deepEqual(say("убери 777", hw), ["В ДЗ нет № 777"]);
  });

  it("asks for numbers when the wish has none, and says nothing it does not know", () => {
    const hw = homework({ "112": null, "113": null });
    assert.deepEqual(say("сделай полегче", hw), ["Напишите номера: что убрать, что добавить"]);
    assert.deepEqual(say("перенеси срок на пятницу", hw), ["Срок ИИ не меняет"]);
    assert.deepEqual(say("добавь 118", hw, null), [], "the bank was not read");
    assert.deepEqual(say("убери 112, 113", hw), ["Все номера убрать нельзя. ДЗ можно отменить целиком"]);
  });

  it("shows three lines at most, the deadline among them", () => {
    const hw = homework({ "101": "RED", "102": "RED", "103": "RED", "104": "RED" });
    assert.equal(say("убери 101, 102, 103, 104", hw).length, 3);
    assert.equal(say("убери 101, 102, 103 и поменяй срок", hw).at(-1), "Срок ИИ не меняет");
    assert.equal(say("убери 101, 102, 103 и поменяй срок", hw).length, 3);
  });

  it("reads the bank only for a number that is to be added", () => {
    const hw = homework({ "112": null });
    assert.equal(refusalNeedsBoard("убери 112", hw), false);
    assert.equal(refusalNeedsBoard("добавь 112", hw), false);
    assert.equal(refusalNeedsBoard("добавь 118", hw), true);
    assert.equal(asksForDeadline("добавь 2 номера по процентам"), false);
    assert.equal(asksForDeadline("поменяй дату: до пятницы"), true);
  });
});

describe("«Изменить с ИИ»: the tiles over the field (round 10)", () => {
  it("those that can be taken out stand first, each part in the order of the homework", () => {
    const statuses: Record<string, HomeworkNumberStatus | null> = { "101": "GREEN", "102": null, "103": "RED", "104": null };
    const hw = { numbers: Object.entries(statuses).map(([number, status]) => ({ number, status })), checks: [] } as unknown as TeacherHomeworkAssignment;
    assert.deepEqual(removableFirst(hw).map(({ number, locked }) => [number.number, locked]), [["102", false], ["104", false], ["101", true], ["103", true]]);
  });
});
