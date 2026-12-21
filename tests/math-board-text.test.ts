// The board text mode of the math pipeline (93-sync-whiteboard §3.4 / §3.8.8): line breaks kept, `$$…$$`
// before `$…$`, one document, a broken formula shown as its typed source.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";

import { buildBoardTextDocument, renderBoardTextHtml } from "@/components/math/math-html";
import { MATH_CONTENT_CSS } from "@/components/math/math-styles";

test("plain board text needs no math renderer", () => {
  const document = buildBoardTextDocument("Решаем:\n\nшаг 1");
  assert.equal(document.hasMath, false);
  assert.equal(document.html, "");
  assert.equal(document.estimatedLines, 3);
});

test("text, inline and block formulas go into one document in reading order", () => {
  const html = renderBoardTextHtml("Пусть $x=1$.\n$$\\frac{a}{b}$$\nитог");
  assert.ok(html.startsWith('<div class="mc-board">'));
  // One root: the whole text is one document.
  assert.equal(html.split('<div class="mc-board">').length - 1, 1);
  const text = html.indexOf('<span class="mc-board-text">Пусть </span>');
  const inline = html.indexOf('class="katex"');
  const block = html.indexOf('<div class="mc-board-block"><span class="katex-display">');
  const tail = html.indexOf('<span class="mc-board-text">\nитог</span>');
  assert.ok(text >= 0 && inline > text && block > inline && tail > block, html);
});

test("line breaks of the text stay as typed (pre-wrap)", () => {
  const html = renderBoardTextHtml("a\n\nb $y$");
  assert.match(html, /<span class="mc-board-text">a\n\nb <\/span>/);
  assert.match(MATH_CONTENT_CSS, /\.shbz-math \.mc-board\{white-space:pre-wrap\}/);
});

test("a formula KaTeX cannot parse shows the typed source with its dollars, escaped", () => {
  assert.match(renderBoardTextHtml("см. $\\frac{1$"), /<code class="mc-error">\$\\frac\{1\$<\/code>/);
  assert.match(renderBoardTextHtml("$$\\badcommand<b>$$"), /<code class="mc-error">\$\$\\badcommand&lt;b&gt;\$\$<\/code>/);
});

test("user text is escaped", () => {
  assert.match(renderBoardTextHtml("<img src=x> $x$"), /&lt;img src=x&gt; /);
});

test("an inline formula never spans a line break; a display one may", () => {
  const broken = buildBoardTextDocument("$a\nb$");
  assert.equal(broken.hasMath, false);
  const display = buildBoardTextDocument("$$a\n+b$$");
  assert.equal(display.hasMath, true);
  assert.match(display.html, /mc-board-block/);
  assert.equal(display.estimatedLines, 3);
});

test("documents are memoised by text", () => {
  assert.equal(buildBoardTextDocument("$z$"), buildBoardTextDocument("$z$"));
});
