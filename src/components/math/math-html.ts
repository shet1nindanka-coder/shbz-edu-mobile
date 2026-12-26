// AST → HTML (docs/spec/09-data-i18n-math.md §4.3 step 3). KaTeX runs in the JS thread — it needs no DOM
// — and produces exactly the markup the site gets from react-katex; this module adds the wrappers of
// `LatexAnswerPreview` (paragraphs, item rows, scrollable display boxes) and the source chip of a formula
// KaTeX cannot read.
// Pure: no React, no React Native. The matching CSS is in `math-styles.ts`.
import katex from 'katex';

import { splitInlineLatex } from '@/domain/latex-inline';
import { withMark } from '@/domain/latex-line-items';

import { LruCache } from './lru-cache';
import { MATH_BLOCK_GAP, MATH_FONT_SIZE, MATH_ITEM_GAP_Y, MATH_ITEM_PADDING_Y, MATH_NODE_GAP } from './math-metrics';
import { hasMath, parseMathContent, type MathBlock, type MathInline, type MathNode } from './parse-math-content';

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

// `throwOnError: true` matches react-katex with a `renderError` callback; `trust` stays off (the TeX is
// user-authored). `output: "html"` drops the MathML half, which only serves screen readers — the raw TeX is
// the accessibility label instead. `strict: "ignore"` renders the same markup as the default "warn" without
// flooding the console.
const KATEX_OPTIONS = {
  inline: { displayMode: false, throwOnError: true, output: 'html', strict: 'ignore' },
  display: { displayMode: true, throwOnError: true, output: 'html', strict: 'ignore' },
} as const;

/** Every text node is user-authored: escape it before it reaches `innerHTML`. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

/** One formula → KaTeX HTML, or null when KaTeX cannot read it. */
function typeset(tex: string, displayMode: boolean): string | null {
  try {
    return katex.renderToString(tex, KATEX_OPTIONS[displayMode ? 'display' : 'inline']);
  } catch {
    // The site lets anything but ParseError / TypeError reach its error boundary; one broken formula
    // must not take a whole phone screen down, so every failure counts as an unreadable formula here.
    return null;
  }
}

/** Whether KaTeX can read the formula — the question `renderTex` answers with a picture or with its source. */
export function isReadableTex(tex: string, displayMode: boolean): boolean {
  return typeset(tex, displayMode) !== null;
}

/**
 * One formula → KaTeX HTML, or — when the TeX is invalid — its source text in a neutral chip (a block for a
 * display formula): «Найдите \frac{1}{ при x = 2» can still be read, «ParseError» could not (site 22.12.2026,
 * 95-sync-shell §2.13). `source` is what was written, when `tex` carries something of ours (`\displaystyle`).
 */
export function renderTex(tex: string, displayMode: boolean, source: string = tex): string {
  return (
    typeset(tex, displayMode) ?? `<code class="mc-error${displayMode ? ' mc-error-block' : ''}">${escapeHtml(source)}</code>`
  );
}

/**
 * An inline formula with the punctuation mark that follows it typeset inside, so a line never starts with
 * the comma. A formula that cannot be read with its mark is shown alone and the mark follows as text.
 */
function renderMarkedTex(tex: string, mark: string): string {
  if (!mark) return renderTex(tex, false);
  return typeset(withMark(tex, mark), false) ?? `${renderTex(tex, false)}${escapeHtml(mark)}`;
}

function renderInline(inline: MathInline[]): string {
  return inline.map((part) => (part.type === 'math' ? renderMarkedTex(part.tex, part.mark) : escapeHtml(part.text))).join('');
}

function renderNode(node: MathNode): string {
  switch (node.type) {
    case 'paragraph':
      return `<p class="mc-p">${renderInline(node.inline)}</p>`;
    case 'items':
      return `<div class="mc-row mc-row-text">${node.items
        .map((item) => `<span class="mc-item">${renderInline(item)}</span>`)
        .join('')}</div>`;
    case 'displayItems':
      return `<div class="mc-row mc-row-math">${node.items
        .map((item) => `<span class="mc-item">${renderTex(`\\displaystyle ${item}`, false, item)}</span>`)
        .join('')}</div>`;
    case 'displayMath':
      return `<div class="mc-display">${renderTex(node.tex, true)}</div>`;
  }
}

/** Blocks → the inner HTML of a `.shbz-math` root. */
export function renderMathHtml(blocks: MathBlock[]): string {
  return blocks.map((block) => `<div class="mc-block">${block.nodes.map(renderNode).join('')}</div>`).join('');
}

export type MathDocument = {
  blocks: MathBlock[];
  /** False → no formula anywhere: render with native text, `html` is empty. */
  hasMath: boolean;
  html: string;
  /** A formula KaTeX cannot read is among them: its source stands in its place (`renderTex`). */
  broken: boolean;
};

// The same statement is rendered again and again (list rows, detail screen, lesson board), and KaTeX
// costs a few milliseconds per formula — keep the last results. HTML does not depend on theme or width.
const documents = new LruCache<string, MathDocument>(500);

/** `value` → parsed blocks and, when there is math, the ready HTML. Memoised by value. */
export function buildMathDocument(value: string): MathDocument {
  const cached = documents.get(value);
  if (cached) return cached;
  const blocks = parseMathContent(value);
  const math = hasMath(blocks);
  const html = math ? renderMathHtml(blocks) : '';
  // What was drawn, not a second reading: the author's own «<» is escaped, so the chip can only be ours.
  const document: MathDocument = { blocks, hasMath: math, html, broken: html.includes('<code class="mc-error') };
  documents.set(value, document);
  return document;
}

/**
 * Rough height of a block before it has been measured — the skeleton shown until the WebView reports.
 * `width` is the content width in px, `fontSize` the size it is set in; the estimate only has to be in the right ballpark.
 */
export function estimateMathHeight(blocks: MathBlock[], width: number, lineHeight: number, fontSize: number = MATH_FONT_SIZE): number {
  const charsPerLine = Math.max(12, Math.floor(width / (8 * (fontSize / MATH_FONT_SIZE))));
  const inlineLength = (inline: MathInline[]) =>
    inline.reduce((sum, part) => sum + (part.type === 'text' ? part.text.length : Math.ceil(part.tex.length * 0.6) + part.mark.length), 0);
  let height = 0;
  blocks.forEach((block, blockIndex) => {
    if (blockIndex > 0) height += MATH_BLOCK_GAP;
    block.nodes.forEach((node, nodeIndex) => {
      if (nodeIndex > 0) height += MATH_NODE_GAP;
      switch (node.type) {
        case 'paragraph':
          height += lineHeight * Math.max(1, Math.ceil(inlineLength(node.inline) / charsPerLine));
          break;
        case 'items':
          height +=
            (lineHeight + MATH_ITEM_PADDING_Y * 2) *
            Math.max(1, Math.ceil(node.items.reduce((sum, item) => sum + inlineLength(item) + 4, 0) / charsPerLine));
          break;
        case 'displayItems':
          height += (lineHeight + MATH_ITEM_GAP_Y) * Math.max(1, Math.ceil(node.items.length / 2));
          break;
        case 'displayMath':
          height += lineHeight * 2 + MATH_ITEM_GAP_Y;
          break;
      }
    });
  });
  return height;
}

// ── Texts of the AI: one run of prose with formulas inside (95-sync-shell §2.13; the site's `LatexInlineText`) ──

export type InlineLatexDocument = {
  /** False → no formula: render with native text, `html` is empty. */
  hasMath: boolean;
  html: string;
};

const inlineDocuments = new LruCache<string, InlineLatexDocument>(200);

/** «Распознано: $\frac{3}{4}$» → the inner HTML of a `.shbz-math` root when there is a formula. Memoised by text. */
export function buildInlineLatexDocument(value: string): InlineLatexDocument {
  const cached = inlineDocuments.get(value);
  if (cached) return cached;
  const segments = splitInlineLatex(value);
  const math = segments.some((segment) => segment.type === 'math');
  const document: InlineLatexDocument = {
    hasMath: math,
    html: math
      ? `<p class="mc-p mc-inline">${segments
          .map((segment) => (segment.type === 'math' ? renderTex(segment.value, false) : escapeHtml(segment.value)))
          .join('')}</p>`
      : '',
  };
  inlineDocuments.set(value, document);
  return document;
}

/** Rough height of such a text before it has been measured, at `lineHeight` and about `charWidth` per character. */
export function estimateInlineLatexHeight(value: string, width: number, charWidth: number, lineHeight: number): number {
  const charsPerLine = Math.max(12, Math.floor(width / charWidth));
  const length = splitInlineLatex(value).reduce(
    (sum, segment) => sum + (segment.type === 'text' ? segment.value.length : Math.ceil(segment.value.length * 0.6)),
    0,
  );
  return lineHeight * Math.max(1, Math.ceil(length / charsPerLine));
}
