// Formulas KaTeX cannot read, the port of the site's `lib/latex-formulas.ts` (95-sync-shell §2.13 item 4, 96 R18):
// a typo in the braces or an unknown command. A student sees such a formula as its source text (`renderTex`);
// the developer is told about it when he saves a statement and in the import preview, before the number gets
// into a homework. It needs KaTeX, so it lives here and not in `src/domain`; the mock receives it as a hook of
// the device (`MockApiClientOptions.findBrokenFormulas`, wired in `src/providers/services.ts`).
//
// The site cuts the text into formulas a second time and keeps the two cuts equal with a test. Here both the
// screen and this list walk the same AST (`parseMathContent`), so they cannot come apart.
// Pure: no React, no React Native.
import { isReadableTex } from './math-html';
import { parseMathContent, type MathInline } from './parse-math-content';

function brokenInline(inline: readonly MathInline[]): string[] {
  // The punctuation after a formula is typeset with it but does not repair it: only `tex` counts.
  return inline.flatMap((part) => (part.type === 'math' && !isReadableTex(part.tex, false) ? [part.tex] : []));
}

/** The unreadable formulas of a statement or an answer: their source texts, in reading order. */
export function findBrokenFormulas(value: string): string[] {
  return parseMathContent(value).flatMap((block) =>
    block.nodes.flatMap((node): string[] => {
      switch (node.type) {
        case 'paragraph':
          return brokenInline(node.inline);
        case 'items':
          return node.items.flatMap(brokenInline);
        case 'displayItems':
          return node.items.filter((item) => !isReadableTex(`\\displaystyle ${item}`, false));
        case 'displayMath':
          return isReadableTex(node.tex, true) ? [] : [node.tex];
      }
    }),
  );
}
