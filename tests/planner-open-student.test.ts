// One memory of the open student for the sheet of a narrow window and the panel of a wide one (docs/qa/round-06.md).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { NOBODY, leftForWindow, openedByHand, openedByItself, sheetClosed, studentInPanel, studentInSheet, windowLeft } from "@/screens/planner/shared/open-student";

const CLASS = ["artem", "polina", "sofia"];
const sheet = (open: Parameters<typeof studentInSheet>[0]) => studentInSheet(open, CLASS);
const panel = (open: Parameters<typeof studentInPanel>[0], byItself: string | null = "artem") => studentInPanel(open, CLASS, byItself);

test("a tablet that becomes narrow: who was pressed stays open, who was opened by the board does not pop up", () => {
  assert.equal(panel(NOBODY), "artem");
  assert.equal(sheet(NOBODY), null);
  const byItself = openedByItself("artem");
  assert.equal(panel(byItself), "artem");
  assert.equal(sheet(byItself), null);
  const pressed = openedByHand("polina");
  assert.equal(panel(pressed), "polina");
  assert.equal(sheet(pressed), "polina");
});

test("a narrow window that becomes wide: the student of the sheet, or, closed, the one looked at last — not the board's choice", () => {
  const closed = sheetClosed(openedByHand("sofia"));
  assert.equal(sheet(closed), null);
  assert.equal(panel(closed), "sofia");
  // The ✕ is for good: narrow again, there is the class alone, until he is pressed once more.
  assert.equal(sheet(sheetClosed(closed)), null);
  assert.equal(sheet(openedByHand("sofia")), "sofia");
});

test("a window asked for from his numbers stays, and the same student is under it when it leaves, in either layout", () => {
  const review = leftForWindow("sofia");
  assert.equal(sheet(review), null);
  assert.equal(panel(review), "sofia");
  const back = windowLeft(review, true);
  assert.equal(sheet(back), "sofia");
  assert.equal(panel(back), "sofia");
  // A link of the history led to another page: no sheet opens behind it.
  assert.equal(sheet(windowLeft(review, false)), null);
  // Nothing was asked for: a window of the page leaves things as they are.
  const closed = sheetClosed(review);
  assert.equal(windowLeft(closed, true), closed);
});

test("who has left the lesson is shown nowhere", () => {
  assert.equal(studentInSheet(openedByHand("lev"), CLASS), null);
  assert.equal(studentInPanel(openedByHand("lev"), CLASS, "artem"), "artem");
  assert.equal(studentInPanel(openedByHand("lev"), [], null), null);
});
