// HTML produced for the WebView / DOM renderers: KaTeX output, the source chip of an unreadable formula,
// escaping, the texts of the AI, and the static shell every native WebView loads.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { KATEX_CSS, KATEX_VERSION } from "@/components/math/generated/katex-css";
import {
  getCachedMathHeight,
  hashString,
  mathHeightKey,
  setCachedMathHeight
} from "@/components/math/math-height-cache";
import {
  buildInlineLatexDocument,
  buildMathDocument,
  escapeHtml,
  estimateInlineLatexHeight,
  estimateMathHeight,
  renderMathHtml,
  renderTex
} from "@/components/math/math-html";
import { buildRenderCall, getMathShellHtml, parseShellMessage } from "@/components/math/math-shell";
import { MATH_WHOLE_VAR, WHOLE_FORMULAS_SCRIPT } from "@/components/math/whole-formulas";
import { MATH_LINE_BREAKS_SCRIPT } from "@/domain/math-line-breaks";
import { MATH_SIZES } from "@/components/math/math-metrics";
import { buildMathCssVars, MATH_CONTENT_CSS } from "@/components/math/math-styles";
import { LruCache } from "@/components/math/lru-cache";
import { parseMathContent } from "@/components/math/parse-math-content";
import { JSDOM } from "jsdom";
import katexPackage from "katex/package.json";

test("inline formula renders KaTeX HTML without the MathML half", () => {
  const html = renderTex("x^2", false);

  assert.match(html, /^<span class="katex">/);
  assert.match(html, /class="katex-html"/);
  assert.doesNotMatch(html, /<math/);
  assert.doesNotMatch(html, /katex-display/);
});

test("display formula is wrapped in katex-display", () => {
  assert.match(renderTex("a+b", true), /^<span class="katex-display">/);
});

test("top-level operators stay at the end of their .base segment (the line-break rule relies on it)", () => {
  const html = renderTex("a+b=c", true);
  const bases = html.split('<span class="base">').length - 1;

  assert.equal(bases, 3);
  assert.match(html, /class="mbin">\+<\/span>/);
  assert.match(html, /class="mrel">=<\/span>/);
});

test("a formula KaTeX cannot read shows its source, not «ParseError» (site 22.12.2026)", () => {
  assert.equal(renderTex("\\frac{1}{x", false), '<code class="mc-error">\\frac{1}{x</code>');
  assert.equal(renderTex("\\frac{1}{x", true), '<code class="mc-error mc-error-block">\\frac{1}{x</code>');
  // An unknown command is an error too, not KaTeX's red text (throwOnError).
  assert.equal(renderTex("\\notacommand", false), '<code class="mc-error">\\notacommand</code>');
  // The source is user text like any other.
  assert.equal(renderTex("\\frac{a<b", false), '<code class="mc-error">\\frac{a&lt;b</code>');
});

test("a broken item of a labelled display formula shows the item, without our \\displaystyle", () => {
  const html = renderMathHtml(parseMathContent("$$а) \\frac{1}{2} б) \\frac{3}{ в) x^2$$"));

  assert.match(html, /<code class="mc-error">б\) \\frac\{3\}\{ в\) x\^2<\/code>/);
  assert.doesNotMatch(html, /displaystyle/);
});

test("the punctuation right after a formula is typeset inside it, so a line never starts with a comma", () => {
  const html = renderMathHtml(parseMathContent("Угол равен $90^\\circ$, $AC = 8$."));

  // Both marks sit in KaTeX's own markup; no text node starts with one.
  assert.match(html, /textsf[^>]*>,<\/span>/);
  assert.match(html, /textsf[^>]*>\.<\/span>/);
  assert.doesNotMatch(html, /<\/span>[,.]/);
  // The mark does not repair a broken formula and follows it as text.
  assert.equal(
    renderMathHtml(parseMathContent("Пусть $x^$, и всё")),
    '<div class="mc-block"><p class="mc-p">Пусть <code class="mc-error">x^</code>, и всё</p></div>'
  );
});

test("text nodes are HTML-escaped", () => {
  assert.equal(escapeHtml(`<b onclick="x('1')">&</b>`), "&lt;b onclick=&quot;x(&#39;1&#39;)&quot;&gt;&amp;&lt;/b&gt;");

  const html = renderMathHtml(parseMathContent('Если a < b & c > d, то <script>alert("x")</script> $x$'));

  assert.doesNotMatch(html, /<script/);
  assert.match(html, /Если a &lt; b &amp; c &gt; d, то &lt;script&gt;/);
});

test("trust is off: \\href does not produce a link", () => {
  const html = renderTex("\\href{javascript:alert(1)}{x}", false);

  assert.doesNotMatch(html, /<a /);
  assert.doesNotMatch(html, /javascript:/);
});

test("document structure: blocks, paragraphs, item rows, display boxes", () => {
  const html = renderMathHtml(
    parseMathContent("Решите:\nа) $x=1$ б) $x=2$\n$$a+b$$\n\n\\[ c \\]")
  );

  assert.equal(html.split('<div class="mc-block">').length - 1, 2);
  assert.match(html, /<p class="mc-p">Решите:<\/p>/);
  assert.match(html, /<div class="mc-row mc-row-text"><span class="mc-item">а\) <span class="katex">/);
  assert.equal(html.split('<div class="mc-display">').length - 1, 2);
});

test("labelled display items are rendered inline with \\displaystyle", () => {
  const html = renderMathHtml(parseMathContent("$$\\text{А)}\\ \\frac12 \\quad \\text{Б)}\\ \\frac34$$"));

  assert.match(html, /^<div class="mc-block"><div class="mc-row mc-row-math">/);
  assert.equal(html.split('<span class="mc-item">').length - 1, 2);
  assert.doesNotMatch(html, /katex-display/);
  // \displaystyle keeps the fraction full-size: no script-size reset on the numerator.
  assert.doesNotMatch(html, /reset-size6 size3/);
});

test("buildMathDocument: no math → no HTML, and results are memoised by value", () => {
  const plain = buildMathDocument("Просто текст без формул.");

  assert.equal(plain.hasMath, false);
  assert.equal(plain.html, "");

  const first = buildMathDocument("Решите $x=1$.");

  assert.equal(first.hasMath, true);
  assert.equal(buildMathDocument("Решите $x=1$."), first);
});

test("estimateMathHeight grows with the content and is never zero for content", () => {
  const short = estimateMathHeight(parseMathContent("Короткий текст."), 320, 28);
  const long = estimateMathHeight(parseMathContent("Слово ".repeat(80)), 320, 28);

  assert.equal(short, 28);
  assert.ok(long > short * 5);
  assert.equal(estimateMathHeight([], 320, 28), 0);
});

test("a large statement: fewer letters in a line, and every line higher", () => {
  const { normal, large } = MATH_SIZES;
  const blocks = parseMathContent("Слово ".repeat(80));
  assert.deepEqual([large.fontSize, large.lineHeight], [20, 36]);
  assert.equal(estimateMathHeight(blocks, 480, normal.lineHeight, normal.fontSize), estimateMathHeight(blocks, 480, normal.lineHeight));
  // 480 letters: 60 in a line of 15, 45 in a line of 20.
  assert.equal(estimateMathHeight(blocks, 480, normal.lineHeight, normal.fontSize), 8 * 28);
  assert.equal(estimateMathHeight(blocks, 480, large.lineHeight, large.fontSize), 11 * 36);
});

test("generated KaTeX CSS matches the installed katex and has no external URLs", () => {
  assert.equal(KATEX_VERSION, katexPackage.version);
  assert.doesNotMatch(KATEX_CSS, /url\((?!data:font\/woff2;base64,)/);
  assert.equal(KATEX_CSS.split("@font-face").length - 1, 20);
});

test("content CSS carries the site's three wrap overrides", () => {
  assert.match(MATH_CONTENT_CSS, /\.shbz-math \.katex\{white-space:normal\}/);
  assert.match(MATH_CONTENT_CSS, /\.shbz-math \.katex \.base\{white-space:nowrap\}/);
  assert.match(MATH_CONTENT_CSS, /\.shbz-math \.katex-display>\.katex\{white-space:normal;text-align:left\}/);
});

test("css variables follow the font scale", () => {
  const vars = buildMathCssVars({ text: "#111", soft: "#eee", fontFamily: "X", fontScale: 1.3 });

  assert.equal(vars["--mc-font-size"], "19.5px");
  assert.equal(vars["--mc-scale"], "1.3");
  assert.equal(vars["--mc-text"], "#111");
  assert.equal(vars["--mc-soft"], "#eee");
});

test("the source chip is neutral: the soft fill, the text's own colour, wrapping monospace", () => {
  assert.match(MATH_CONTENT_CSS, /\.shbz-math \.mc-error\{[^}]*background:var\(--mc-soft\);color:inherit;[^}]*white-space:pre-wrap/);
  assert.doesNotMatch(MATH_CONTENT_CSS, /danger|mc-board/);
});

test("a text of the AI: plain prose is native text, one with formulas is one document", () => {
  assert.deepEqual(buildInlineLatexDocument("Ответ верный, а решение — нет."), { hasMath: false, html: "" });
  // A lone dollar is a dollar.
  assert.equal(buildInlineLatexDocument("цена 5$ и 10$ за штуку").hasMath, false);

  const document = buildInlineLatexDocument("Распознано: $\\frac{3}{4}$ и \\(x<1\\)");
  assert.equal(document.hasMath, true);
  assert.match(document.html, /^<p class="mc-p mc-inline">Распознано: <span class="katex">/);
  assert.equal(document.html.split('<span class="katex">').length - 1, 2);
  assert.equal(buildInlineLatexDocument("Распознано: $\\frac{3}{4}$ и \\(x<1\\)"), document);
  // Unreadable: its own text; the prose is escaped.
  assert.equal(buildInlineLatexDocument("<b> $\\frac{1}{$").html, '<p class="mc-p mc-inline">&lt;b&gt; <code class="mc-error">\\frac{1}{</code></p>');
});

test("the height of an AI text before it is measured: whole lines, at least one", () => {
  assert.equal(estimateInlineLatexHeight("$x$", 300, 7, 18), 18);
  assert.equal(estimateInlineLatexHeight("слово ".repeat(20) + "$x$", 280, 7, 18), 18 * 4);
});

test("shell: self-contained page with the bridge and the line-break function", () => {
  const shell = getMathShellHtml();

  assert.equal(getMathShellHtml(), shell);
  assert.match(shell, /^<!doctype html>/);
  assert.match(shell, /user-scalable=no/);
  assert.match(shell, /function applyMathLineBreaks\(root\)/);
  // Which formulas stay whole is settled before the signs of the broken ones are repeated.
  assert.match(shell, /function keepFormulasWhole\(root\)/);
  assert.match(shell, /keepFormulasWhole\(root\);\s+applyMathLineBreaks\(root\);/);
  assert.match(shell, /window\.__render = function/);
  assert.match(shell, /<div id="root" class="shbz-math"><\/div>/);
  // Nothing is fetched: no link/script/img with a src, no http(s) URL outside the KaTeX licence comment.
  assert.doesNotMatch(shell, /<link|<img|<script src|<iframe/);
  assert.equal(shell.split("<script>").length - 1, 1);
});

/** A page `width` wide in which every piece of a formula is `10 × its letters` wide, drawn by both passes as an engine draws them. */
function typesetPage(width: number) {
  const { window } = new JSDOM(`<!doctype html><body><style>.katex{font-size:10px}</style></body>`);
  const { document } = window;
  const letters = (node: Element): number => (node.textContent ?? "").length * 10;
  /** The line of each piece: it goes to the next one when it does not fit, and what is held together goes as one. */
  const place = (piece: Element): { line: number; width: number } => {
    const formula = piece.closest(".katex-html")!;
    const whole = (formula.closest(".katex") as HTMLElement).style.whiteSpace === "nowrap";
    let line = 0;
    let left = width;
    for (const unit of Array.from(formula.children)) {
      const own = letters(unit);
      if (!whole && own > left && left < width) {
        line += 1;
        left = width;
      }
      left -= own;
      if (unit === piece || unit.contains(piece)) return { line, width: letters(piece) };
    }
    throw new Error("a piece outside its formula");
  };
  window.Element.prototype.getBoundingClientRect = function (this: Element) {
    const box = this.classList.contains("base") ? place(this) : { line: 0, width };
    return { width: box.width, top: box.line * 30, bottom: box.line * 30 + 20 } as DOMRect;
  };
  const passes = new Function("window", "document", `${WHOLE_FORMULAS_SCRIPT}${MATH_LINE_BREAKS_SCRIPT}; return function (root) { keepFormulasWhole(root); applyMathLineBreaks(root); };`)(
    window,
    document,
  ) as (root: Element) => void;
  return {
    /** What stands in every line of the formula of `value`. */
    lines(value: string, { whole = "" }: { whole?: string } = {}): string[] {
      const root = document.createElement("div");
      if (whole) root.style.setProperty(MATH_WHOLE_VAR, whole);
      root.innerHTML = buildMathDocument(value).html;
      document.body.append(root);
      // A second pass (the phone is turned, a font has come) finds the same formula, not what the first one has added to it.
      passes(root);
      passes(root);
      const rows: string[] = [];
      root.querySelectorAll(".katex-html .base").forEach((piece) => {
        const { line } = place(piece);
        rows[line] = `${rows[line] ?? ""}${piece.textContent}`;
      });
      root.remove();
      return rows.map((row) => row.replaceAll("\u2212", "-"));
    },
  };
}

test("a formula that fits a line goes there whole; a longer one breaks after a sign, and the sign is said again", () => {
  assert.deepEqual(typesetPage(120).lines("Решите $x^2-5x+6=0$"), ["x2-5x+6=0"]);
  assert.deepEqual(typesetPage(80).lines("Решите $x^2-5x+6=0$"), ["x2-5x+6=", "=0"]);
  // A card of the board has the site's own lines: what is drawn over it elsewhere is drawn over the same words.
  assert.deepEqual(typesetPage(70).lines("$(a+1)+(b+2)$", { whole: "0" }), ["(a+1)+", "+(b+2)"]);
  assert.deepEqual(typesetPage(90).lines("$(a+1)+(b+2)$", { whole: "0" }), ["(a+1)+(b+", "+2)"]);
});

test("a long formula breaks between its terms: a bracket is never torn while it fits a line", () => {
  const sum = "$$(a+1)^2+(a+2)^2+(a+3)^2+(a+4)^2+(a+5)^2-5a^2-30a$$";
  // № 130 on a phone: «…+ (a +» / «+ 4)²» was read as two brackets.
  assert.deepEqual(typesetPage(240).lines(sum), ["(a+1)2+(a+2)2+(a+3)2+", "+(a+4)2+(a+5)2-5a2-30a"]);
  assert.deepEqual(typesetPage(100).lines(sum), ["(a+1)2+", "+(a+2)2+", "+(a+3)2+", "+(a+4)2+", "+(a+5)2-", "-5a2-30a"]);
  // An outer bracket longer than the line comes apart, the ones inside it do not.
  assert.deepEqual(typesetPage(120).lines("$$((a+b)^2-(c+d)^2)\\cdot 2$$"), ["((a+b)2-", "-(c+d)2)⋅2"]);
  // One bracket longer than the line breaks as on the site.
  assert.deepEqual(typesetPage(60).lines("$$(a+b+c+d+e)$$"), ["(a+b+", "+c+d+", "+e)"]);
  // A half-open interval that never closes holds nothing that the line has no room for.
  assert.deepEqual(typesetPage(50).lines("$$(a+b+c+d$$"), ["(a+b+", "+c+d"]);
});

test("a statement with an unreadable formula is known as broken from what was drawn", () => {
  assert.equal(buildMathDocument("Найдите $\\frac{1}{x$ при $x = 2$.").broken, true);
  assert.equal(buildMathDocument("$$\\frac{1}{x + \\sqrt{2$$").broken, true);
  assert.equal(buildMathDocument('Текст <code class="mc-error"> и $x = 2$.').broken, false);
  assert.equal(buildMathDocument("Просто текст.").broken, false);
});

test("render call is one JS statement with JSON-encoded arguments", () => {
  const call = buildRenderCall(7, '<p class="mc-p">a</p>\n</script>', { "--mc-text": "#111" }, 56.4);

  assert.equal(
    call,
    'window.__render&&window.__render(7,"<p class=\\"mc-p\\">a</p>\\n</script>",{"--mc-text":"#111"},56);true;'
  );
  assert.match(buildRenderCall(1, "", {}, null), /,null\);true;$/);
});

test("shell messages: ready, height, and garbage", () => {
  assert.deepEqual(parseShellMessage('{"ready":true}'), { ready: true });
  assert.deepEqual(parseShellMessage('{"id":3,"h":120}'), { id: 3, h: 120 });
  assert.equal(parseShellMessage('{"id":"3","h":120}'), null);
  assert.equal(parseShellMessage("not json"), null);
  assert.equal(parseShellMessage("null"), null);
});

test("height cache key: value | width | fontScale | theme (+ clamp)", () => {
  const base = { value: "Решите $x=1$.", width: 326.4, fontScale: 1, theme: "light" };
  const key = mathHeightKey(base);

  assert.equal(key, `${hashString(base.value)}.${base.value.length}|326|100|light`);
  assert.notEqual(mathHeightKey({ ...base, width: 300 }), key);
  assert.notEqual(mathHeightKey({ ...base, fontScale: 1.3 }), key);
  assert.notEqual(mathHeightKey({ ...base, theme: "dark" }), key);
  assert.notEqual(mathHeightKey({ ...base, value: "Решите $x=2$." }), key);
  assert.equal(mathHeightKey({ ...base, maxHeight: 56 }), `${key}|56`);
});

test("height cache stores positive finite heights only", () => {
  setCachedMathHeight("a", 120);
  setCachedMathHeight("b", 0);
  setCachedMathHeight("c", Number.NaN);

  assert.equal(getCachedMathHeight("a"), 120);
  assert.equal(getCachedMathHeight("b"), undefined);
  assert.equal(getCachedMathHeight("c"), undefined);
});

test("LruCache evicts the least recently used entry", () => {
  const cache = new LruCache<string, number>(2);
  cache.set("a", 1);
  cache.set("b", 2);
  cache.get("a");
  cache.set("c", 3);

  assert.equal(cache.get("b"), undefined);
  assert.equal(cache.get("a"), 1);
  assert.equal(cache.get("c"), 3);
  assert.equal(cache.size, 2);
});
