// Numbers of a homework without growing the screen: counts, the strip, the focused number, the groups of
// «Все номера» (docs/design/glass-over-paper.md §7, principle 5).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  commonPrefixLength,
  countByStatus,
  groupByStatus,
  keepStrip,
  leftCount,
  pickFocusNumberId,
  shortNumber,
  stripNumbers,
  type FocusNumber,
} from "@/domain/number-focus";

const n = (number: string, status: FocusNumber["status"]): FocusNumber => ({ id: `id-${number}`, number, status });

const numbers: FocusNumber[] = [n("051001", "GREEN"), n("051002", null), n("051003", "YELLOW"), n("051004", "RED"), n("051005", null), n("051017", "RED")];

describe("number focus", () => {
  it("counts the numbers by status", () => {
    const counts = countByStatus(numbers);
    assert.deepEqual(counts, { green: 1, yellow: 1, red: 2, none: 2 });
    assert.equal(leftCount(counts), 4);
  });

  it("puts «нужна помощь» first in the strip, then the unmarked, and nothing that is closed", () => {
    assert.deepEqual(
      stripNumbers(numbers).map((entry) => entry.number),
      ["051004", "051017", "051002", "051005"],
    );
  });

  it("shows every number in the strip when nothing is left", () => {
    const closed = [n("051001", "GREEN"), n("051002", "YELLOW")];
    assert.deepEqual(stripNumbers(closed), closed);
  });

  it("keeps the numbers of an open page in their places, with their new colour", () => {
    const words = (strip: FocusNumber[]) => strip.map((entry) => `${entry.number}:${entry.status ?? "none"}`);
    const opened = keepStrip([], numbers, "id-051004");
    assert.deepEqual(opened, stripNumbers(numbers));
    const ids = opened.map((entry) => entry.id);
    // 051004 is solved while its card is open; nothing moves.
    const solved = numbers.map((entry) => (entry.number === "051004" ? { ...entry, status: "GREEN" as const } : entry));
    assert.deepEqual(words(keepStrip(ids, solved, "id-051004")), ["051004:GREEN", "051017:RED", "051002:none", "051005:none"]);
    // The last one is solved too: the row stays as it was and does not grow to the whole homework.
    const closed = numbers.map((entry) => (entry.status === "RED" || entry.status === null ? { ...entry, status: "GREEN" as const } : entry));
    assert.deepEqual(keepStrip(ids, closed, "id-051005").map((entry) => entry.id), ids);
  });

  it("lets the number picked in the sheet and what needs work again join the row", () => {
    const ids = stripNumbers(numbers).map((entry) => entry.id);
    const picked = keepStrip(ids, numbers, "id-051001").map((entry) => entry.id);
    assert.deepEqual(picked, [...ids, "id-051001"]);
    // It stays when another one is selected.
    assert.deepEqual(keepStrip(picked, numbers, "id-051002").map((entry) => entry.id), picked);
    const reopened = numbers.map((entry) => (entry.number === "051003" ? { ...entry, status: "RED" as const } : entry));
    assert.deepEqual(keepStrip(ids, reopened, null).map((entry) => entry.id), [...ids, "id-051003"]);
    // A number taken out of the homework goes; another homework in the same place starts its own row.
    assert.deepEqual(keepStrip(ids, numbers.slice(0, 4), null).map((entry) => entry.id), ["id-051004", "id-051002"]);
    assert.deepEqual(keepStrip(ids, [n("7", "RED"), n("8", "GREEN")], null).map((entry) => entry.number), ["7"]);
  });

  // Кирилл, 26.12.2026: he came from the bell, the page said «Верно: 204», and 204 was not on it.
  it("gives a tile to the numbers the page names", () => {
    const names = (strip: FocusNumber[]) => strip.map((entry) => entry.number);
    assert.deepEqual(names(keepStrip([], numbers, "id-051004", ["id-051001"])), ["051004", "051017", "051002", "051005", "051001"]);
    assert.deepEqual(names(keepStrip([], numbers, "id-051004", ["id-051002", "gone"])), names(stripNumbers(numbers)));
  });

  it("focuses the picked number, else the first that needs help, else the first unmarked, else the first", () => {
    assert.equal(pickFocusNumberId(numbers), "id-051004");
    assert.equal(pickFocusNumberId(numbers, "id-051003"), "id-051003");
    assert.equal(pickFocusNumberId(numbers, "gone"), "id-051004");
    assert.equal(pickFocusNumberId([n("1", "GREEN"), n("2", null)]), "id-2");
    assert.equal(pickFocusNumberId([n("1", "GREEN"), n("2", "YELLOW")]), "id-1");
    assert.equal(pickFocusNumberId([]), null);
  });

  it("groups «Все номера» by status: help, left, corrected, solved", () => {
    assert.deepEqual(
      groupByStatus(numbers).map((group) => [group.status, group.numbers.map((entry) => entry.number)]),
      [
        ["RED", ["051004", "051017"]],
        ["none", ["051002", "051005"]],
        ["YELLOW", ["051003"]],
        ["GREEN", ["051001"]],
      ],
    );
    assert.deepEqual(groupByStatus([n("1", "GREEN")]).map((group) => group.status), ["GREEN"]);
  });

  it("shortens the tiles to the last three digits only when every number shares the rest", () => {
    const prefix = commonPrefixLength(numbers);
    assert.equal(prefix, 3);
    assert.equal(shortNumber("051004", prefix), "004");
    // Leading zeros are part of the number: it stays a string, never a numeric value.
    assert.equal(shortNumber("051004", 0), "051004");
    assert.equal(commonPrefixLength([n("051004", null), n("064010", null)]), 0);
    assert.equal(commonPrefixLength([n("118", null), n("120", null)]), 0);
    assert.equal(commonPrefixLength([n("051004", null)]), 0);
    assert.equal(commonPrefixLength([n("051004", null), n("0510100", null)]), 0);
  });
});
