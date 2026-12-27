// «Сдать» of the whiteboard names the number before anything is sent (people, round 3): what is in the frame, what may be handed in now.
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { TextData, WhiteboardItem } from "@/domain/whiteboard";
import { cardNumber, framedNumbers, handInQuestion, handInRows, openChoice, openNumbers, outcomesToTell, ownNumberRows, type LessonNumber } from "@/screens/board/board-hand-in";
import { conditionCardText } from "@/screens/board/board-logic";

const card = (id: string, sign: string, x: number, y: number, page = 0): WhiteboardItem => {
  const data: TextData = { x, y, text: conditionCardText(sign, "$2x = 10$"), color: "#1f2328", size: 16, card: true, w: 560 };
  return { id, page, kind: "TEXT", authorId: "teacher", data, createdAt: "2026-12-21T09:00:00.000Z" };
};
const item = (number: string, patch: Partial<LessonNumber> = {}): LessonNumber => ({
  id: `i${number}`,
  number,
  isExtra: false,
  canSubmit: true,
  closed: false,
  passed: false,
  result: null,
  submission: null,
  conditionLatex: `№ ${number}`,
  ...patch,
});
const handedIn = (verdict: "INCORRECT" | "UNCERTAIN", status: "DONE" | "CHECKING" = "DONE") =>
  ({ id: "s", itemId: "i", status, verdict: status === "DONE" ? verdict : null, comment: null, errorCode: null, submittedAt: "", checkedAt: null, checkSkipped: false }) as const;
const accepted = (number: string) => item(number, { canSubmit: false, closed: true, passed: true, result: "SOLVED" });

describe("without the AI", () => {
  const three = [item("010205"), item("010206"), accepted("010207"), item("118", { isExtra: true })];

  it("he names the number himself when there are several, before anything is sent; with the AI it is looked for", () => {
    const any = handInQuestion(three, []);
    assert.deepEqual(any, { kind: "any" });
    assert.deepEqual(openChoice(any, three, false)?.map(({ number, isExtra }) => [number, isExtra]), [["010205", false], ["010206", false], ["118", true]]);
    assert.equal(openChoice(any, three, true), null);
  });
  it("a number that is known goes as it is, and of an unknown lesson the server asks", () => {
    assert.equal(openChoice(handInQuestion(three, ["010206"]), three, false), null);
    assert.equal(openChoice(handInQuestion([item("010205"), accepted("010206")], []), [item("010205"), accepted("010206")], false), null);
    assert.equal(openChoice({ kind: "any" }, null, false), null);
    assert.deepEqual(openNumbers(null), []);
  });
});

describe("the cards in the frame", () => {
  it("are found by their first line, in either language of the leader", () => {
    assert.equal(cardNumber(card("a", "№ 010205", 0, 0)), "010205");
    assert.equal(cardNumber(card("a", "No. 204", 0, 0)), "204");
    // The type has cards alone now; a row of an old board may still hold a free text.
    const free = { ...card("a", "№ 5", 0, 0), data: { x: 0, y: 0, text: "№ 5", color: "#1f2328", size: 16 } } as unknown as WhiteboardItem;
    assert.equal(cardNumber(free), null, "a text somebody typed is no card");
  });
  it("are read from the frame when their first line is in it", () => {
    const items = [card("b", "№ 010206", 0, 300), card("a", "№ 010205", 0, 0), card("c", "№ 112", 0, 0, 1)];
    assert.deepEqual(framedNumbers(items, { page: 0, box: { minX: -10, minY: -10, maxX: 400, maxY: 500 } }), ["010205", "010206"]);
    assert.deepEqual(framedNumbers(items, { page: 0, box: { minX: -10, minY: 60, maxX: 400, maxY: 200 } }), [], "the end of a card is not its number");
  });
});

describe("what is told of the checks on the board", () => {
  it("two that have ended between two looks are told together, each once", () => {
    const first = { id: "s1", word: "№ 010206: Перерешай" };
    const second = { id: "s2", word: "№ 010213: Принято" };
    assert.deepEqual(outcomesToTell([first, second], new Set()), { ids: ["s1", "s2"], text: "№ 010206: Перерешай\n№ 010213: Принято" });
    assert.deepEqual(outcomesToTell([first, second], new Set(["s1"])), { ids: ["s2"], text: "№ 010213: Принято" });
    assert.equal(outcomesToTell([first, second], new Set(["s1", "s2"])), null);
    assert.equal(outcomesToTell([], new Set()), null);
  });
});

describe("the question of «Сдать»", () => {
  it("without the lesson everything goes as the server decides", () => {
    assert.deepEqual(handInQuestion(null, ["010205"]), { kind: "any" });
  });
  // Мария, round 6: the frame was drawn, and the server said «все номера уже приняты» of a lesson that had none.
  it("a lesson without numbers says so before a frame is drawn", () => {
    assert.deepEqual(handInQuestion([], []), { kind: "empty" });
    assert.deepEqual(handInQuestion([], ["010205"]), { kind: "empty" });
  });
  it("says the number of the card in the frame", () => {
    assert.deepEqual(handInQuestion([item("010205"), item("010206")], ["010206"]), { kind: "number", itemId: "i010206", number: "010206" });
    // A card of an accepted one beside it does not matter; two open ones do.
    assert.deepEqual(handInQuestion([accepted("010205"), item("010206")], ["010205", "010206"]), { kind: "number", itemId: "i010206", number: "010206" });
    assert.deepEqual(handInQuestion([item("010205"), item("010206")], ["010205", "010206"]), { kind: "any" });
  });
  it("one open number and no card of another one — that number; several and no card — the server", () => {
    assert.deepEqual(handInQuestion([accepted("010205"), item("010206")], []), { kind: "number", itemId: "i010206", number: "010206" });
    assert.deepEqual(handInQuestion([item("010205"), item("010206")], []), { kind: "any" });
  });
  it("a card of a number that cannot be handed in is never sent as another one", () => {
    const numbers = [accepted("010205"), item("010206"), item("112", { isExtra: true, canSubmit: false }), item("113", { canSubmit: false, submission: handedIn("UNCERTAIN", "CHECKING") })];
    assert.deepEqual(handInQuestion(numbers, ["010205"]), { kind: "cannot", number: "010205", why: "accepted" });
    assert.deepEqual(handInQuestion(numbers, ["204"]), { kind: "cannot", number: "204", why: "foreign" });
    assert.deepEqual(handInQuestion(numbers, ["112"]), { kind: "cannot", number: "112", why: "later" });
    assert.deepEqual(handInQuestion(numbers, ["113"]), { kind: "cannot", number: "113", why: "checking" });
  });
  it("nothing is open: there is nothing to frame", () => {
    assert.deepEqual(handInQuestion([accepted("010205")], []), { kind: "nothing" });
    assert.deepEqual(handInQuestion([accepted("010205")], ["010205"]), { kind: "nothing" });
  });
});

describe("«К какому номеру это решение?»", () => {
  const numbers = [
    item("010203", { submission: handedIn("INCORRECT") }),
    item("112", { submission: handedIn("UNCERTAIN") }),
    item("010204"),
    item("010206", { result: "NOT_SOLVED", submission: handedIn("UNCERTAIN") }),
    accepted("010205"),
  ];
  const choice = numbers.filter((entry) => entry.canSubmit).map(({ id, number, isExtra }) => ({ id, number, isExtra }));

  it("begins with those not handed in yet, then those to be solved again; the ones with the teacher are last", () => {
    const rows = handInRows({ choice, numbers, framed: [] });
    assert.deepEqual(rows.map((row) => [row.number, row.note]), [["010204", null], ["010203", "redo"], ["010206", "redo"], ["112", "teacher"]]);
    assert.equal(rows[0].condition, "№ 010204");
  });
  it("a framed number that is not among them stands first and says why", () => {
    const [first, ...rest] = handInRows({ choice, numbers, framed: ["010205", "010204"] });
    assert.deepEqual([first.number, first.itemId, first.why], ["010205", null, "accepted"]);
    assert.equal(rest.length, 4);
  });
  it("without the lesson — the numbers alone, as the server gave them", () => {
    assert.deepEqual(handInRows({ choice, numbers: null, framed: ["010205"] }).map((row) => [row.number, row.condition, row.note]), choice.map(({ number }) => [number, null, null]));
  });
});

// Артём, round 6: on the sheet stood only the statements the teacher had put there.
describe("«Мои номера»", () => {
  const numbers = [
    accepted("010203"),
    item("010204", { result: "NOT_SOLVED", submission: { status: "DONE", verdict: "INCORRECT" } as never }),
    item("010205", { submission: { status: "DONE", verdict: "UNCERTAIN" } as never }),
    item("010206"),
    item("010213", { isExtra: true, canSubmit: false }),
  ];
  it("those still to be solved first, those that are over last; each with what has come of it", () => {
    assert.deepEqual(
      ownNumberRows(numbers).map(({ number, note, why }) => [number, note ?? why]),
      [
        ["010206", null],
        ["010204", "redo"],
        ["010205", "teacher"],
        ["010203", "accepted"],
      ],
    );
  });
  it("the extra part is not named before it opens; without the lesson there is nothing to open", () => {
    const over = numbers.map((entry) => ({ ...entry, passed: true, ...(entry.isExtra ? { canSubmit: true } : {}) }));
    assert.ok(ownNumberRows(over).some(({ number, isExtra }) => number === "010213" && isExtra));
    assert.deepEqual(ownNumberRows(null), []);
    assert.deepEqual(ownNumberRows([]), []);
  });
});
