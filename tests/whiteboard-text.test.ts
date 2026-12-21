// [MOBILE] The segmentation of a board text (src/domain/whiteboard-text.ts), cut out of the site's
// components/whiteboard-rich-text.tsx: block formulas before inline ones, no inline formula across a line break,
// line breaks kept, a lone «$» stays text (docs/spec/93-sync-whiteboard.md §6).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { boardTextHasMath, splitBoardText } from "@/domain/whiteboard-text";

test("обычный текст — один кусок, переносы строк сохраняются", () => {
  assert.deepEqual(splitBoardText("Ответ:\n  12"), [{ kind: "text", text: "Ответ:\n  12" }]);
  assert.deepEqual(splitBoardText(""), []);
  assert.equal(boardTextHasMath("просто текст"), false);
});

test("формула в строке: доллары снимаются, текст вокруг остаётся", () => {
  assert.deepEqual(splitBoardText("x = $\\frac{1}{2}$ и всё"), [
    { kind: "text", text: "x = " },
    { kind: "inline", latex: "\\frac{1}{2}" },
    { kind: "text", text: " и всё" }
  ]);
  assert.equal(boardTextHasMath("$a$"), true);
});

test("блок $$…$$ вырезается раньше строчных и может занимать несколько строк", () => {
  assert.deepEqual(splitBoardText("до $$a+\nb$$ после $c$"), [
    { kind: "text", text: "до " },
    { kind: "block", latex: "a+\nb" },
    { kind: "text", text: " после " },
    { kind: "inline", latex: "c" }
  ]);
  assert.deepEqual(splitBoardText("$$x^2$$"), [{ kind: "block", latex: "x^2" }]);
});

test("строчная формула не переходит через перенос строки", () => {
  assert.deepEqual(splitBoardText("$a\nb$"), [{ kind: "text", text: "$a\nb$" }]);
});

test("одинокий доллар и пустые формулы остаются текстом", () => {
  assert.deepEqual(splitBoardText("цена 5$"), [{ kind: "text", text: "цена 5$" }]);
  assert.deepEqual(splitBoardText("a $$ b"), [{ kind: "text", text: "a $$ b" }]);
  assert.deepEqual(splitBoardText("$$$$"), [{ kind: "text", text: "$$$$" }]);
  assert.equal(boardTextHasMath("5$ и 6$"), true);
});
