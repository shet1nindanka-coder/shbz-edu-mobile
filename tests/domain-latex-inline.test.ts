// Ported from the site (tests/latex-inline.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { shortenRecognizedAnswer, splitInlineLatex } from "@/domain/latex-inline";

test("splitInlineLatex: слова и формулы по порядку, знаки вокруг формул не показываются", () => {
  assert.deepEqual(splitInlineLatex("Распознано: $\\frac{3}{4}$"), [
    { type: "text", value: "Распознано: " },
    { type: "math", value: "\\frac{3}{4}" }
  ]);
  assert.deepEqual(splitInlineLatex("$x=1$ и $$y=2$$, \\(z=3\\) или \\[t=4\\]."), [
    { type: "math", value: "x=1" },
    { type: "text", value: " и " },
    { type: "math", value: "y=2" },
    { type: "text", value: ", " },
    { type: "math", value: "z=3" },
    { type: "text", value: " или " },
    { type: "math", value: "t=4" },
    { type: "text", value: "." }
  ]);
});

test("splitInlineLatex: текст без формул и знак $ без пары — как есть", () => {
  assert.deepEqual(splitInlineLatex("Проверь знак."), [{ type: "text", value: "Проверь знак." }]);
  assert.deepEqual(splitInlineLatex("Цена 5$"), [{ type: "text", value: "Цена 5$" }]);
  assert.deepEqual(splitInlineLatex(""), []);
});

test("shortenRecognizedAnswer: короткий ответ не меняется", () => {
  assert.equal(shortenRecognizedAnswer("  а) $\\frac{1}{2}$; б) $-3$ "), "а) $\\frac{1}{2}$; б) $-3$");
});

test("shortenRecognizedAnswer: много пунктов — первые два и последний; «;» внутри формулы их не делит", () => {
  const answer = ["а) $\\{1; 2\\}$", "б) $\\frac{1}{2}$", "в) $\\frac{3}{4}$", "г) $\\sqrt{5}$", "д) $x \\in (0; 1)$"].join("; ");

  assert.equal(shortenRecognizedAnswer(answer), "а) $\\{1; 2\\}$; б) $\\frac{1}{2}$; …; д) $x \\in (0; 1)$");
});

test("shortenRecognizedAnswer: длинный ответ не обрывается посреди формулы", () => {
  const short = shortenRecognizedAnswer(`${"слово ".repeat(21)}$\\frac{a+b}{c-d}$ и ещё текст после формулы`);

  assert.ok(short.length <= 141, String(short.length));
  assert.ok(short.endsWith("слово…"));
  assert.ok(!short.includes("$"));

  assert.equal(shortenRecognizedAnswer("а".repeat(200)), `${"а".repeat(140)}…`);
});

test("shortenRecognizedAnswer: ответ из одной длинной формулы остаётся целым", () => {
  const formula = `$${"x+".repeat(100)}1$`;

  assert.equal(shortenRecognizedAnswer(formula), formula);
  assert.equal(shortenRecognizedAnswer(`${formula} — ответ`), `${formula}…`);
});
