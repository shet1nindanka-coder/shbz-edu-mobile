// Ported from the site (tests/latex-formulas.test.ts; the import cases belong to the content area): the list the
// developer is shown equals the formulas a student sees as source text.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { findBrokenFormulas } from "@/components/math/latex-formulas";
import { renderMathHtml } from "@/components/math/math-html";
import { parseMathContent } from "@/components/math/parse-math-content";

/** What the student reads instead of the unreadable formulas: their sources. */
function shownAsSource(value: string): string[] {
  const html = renderMathHtml(parseMathContent(value));
  assert.doesNotMatch(html, /ParseError|KaTeX parse error/);
  return [...html.matchAll(/<code[^>]*>([\s\S]*?)<\/code>/g)].map((match) =>
    (match[1] ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&")
  );
}

test("a formula with a typo: the student sees the source, the developer learns which formula it is", () => {
  assert.deepEqual(findBrokenFormulas("Найдите $\\frac{1}{$ при x=2"), ["\\frac{1}{"]);
  assert.deepEqual(shownAsSource("Найдите $\\frac{1}{$ при x=2"), ["\\frac{1}{"]);
  assert.deepEqual(findBrokenFormulas("Решите $x^2 = 4$ и $\\sqrt{x$, затем $\\unknown{3}$"), ["\\sqrt{x", "\\unknown{3}"]);
});

test("correct statements give no warning: Cyrillic in a formula, systems, items, a text without formulas", () => {
  const readable = [
    "Вычислите $\\frac{1}{2} + \\sqrt{3}$.",
    "Площадь $S_{круг}$ и $v = 5\\ \\text{км/ч}$",
    "$$\\begin{cases} x + y = 3 \\\\ x - y = 1 \\end{cases}$$",
    "\\[\\int_0^1 x\\,dx\\]",
    "а) $x = 1$ б) $x = 2$",
    "Цена 100 $ за штуку",
    "Просто текст",
    ""
  ];
  for (const value of readable) assert.deepEqual(findBrokenFormulas(value), [], value);
});

test("the list equals what is shown as source text", () => {
  const values = [
    "Найдите $\\frac{1}{$ при x=2",
    "Вычислите.\n$$\\frac{1}{2$$",
    "\\[\\sqrt[3]{x\\]",
    "$$а) \\frac{1}{2} б) \\frac{3}{ в) x^2$$",
    "а) $\\frac{1}{$ б) $x$ в) $\\left( x$",
    "Первый абзац $a <$ b\n\nВторой $\\frac{$ и $$x^$$",
    "Перенос посреди фразы $\\sqrt{2\nи дальше$ конец",
    "Обычное условие $x^2$ и $$y = x$$",
    // The punctuation after a formula is shown with it and does not repair it.
    "Пусть $x^$, $\\frac{1}{$; $a_$. Найдите $y$.",
    "Дробь $\\frac{1}$, у которой забыли знаменатель"
  ];
  for (const value of values) assert.deepEqual(findBrokenFormulas(value), shownAsSource(value), value);
  // The lists are not trivially equal: these are the site's expectations.
  assert.deepEqual(findBrokenFormulas(values[8] ?? ""), ["x^", "\\frac{1}{", "a_"]);
  assert.deepEqual(findBrokenFormulas(values[9] ?? ""), ["\\frac{1}"]);
});
