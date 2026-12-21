// [MOBILE] The pure part of the site's `components/whiteboard-rich-text.tsx` (5eaade0, ccafc49): how a board text
// is cut into plain text and formulas, so the app renders it like the site (docs/spec/93-sync-whiteboard.md §3.4).
// The regular expressions are the site's; re-port them together with the component. One deliberate difference:
// the site tells a formula from text by its shape (starts and ends with «$»), which also turns an uncaptured piece
// such as "$a\nb$" or "$$$$" into a broken formula; the app takes exactly the pieces the expressions capture, so an
// inline formula never spans a line break (93-sync-whiteboard §6).
/*
 * Текст на доске: обычные строки и формулы — $…$ в строке, $$…$$ отдельным блоком (как в LaTeX
 * и в условиях номеров). Переносы строк сохраняются как написаны: это записи на доске, а не абзацы
 * задачника.
 */

export type BoardTextSegment =
  /** Shown as written, line breaks kept (the site's `white-space: pre-wrap`). */
  | { kind: "text"; text: string }
  /** A formula inside the line (`$…$`, never across a line break); the dollars are stripped. */
  | { kind: "inline"; latex: string }
  /** A formula on its own (`$$…$$`, may span lines); cut out before the inline ones. */
  | { kind: "block"; latex: string };

// One capture group each: `split` puts the captured formulas at the odd indexes, the text between at the even ones.
const BLOCK_MATH = /(\$\$[\s\S]+?\$\$)/g;
const INLINE_MATH = /(\$[^$\n]+\$)/g;

function splitInline(text: string, into: BoardTextSegment[]): void {
  text.split(INLINE_MATH).forEach((part, index) => {
    if (index % 2 === 1) {
      into.push({ kind: "inline", latex: part.slice(1, -1) });
    } else if (part.length > 0) {
      // The site renders empty fragments as nothing; the app drops them.
      into.push({ kind: "text", text: part });
    }
  });
}

/**
 * The segments of a board text in reading order. Consecutive `text` / `inline` segments share one line flow; a
 * `block` segment stands on its own. A formula KaTeX cannot parse is shown by the renderer as its source.
 */
export function splitBoardText(text: string): BoardTextSegment[] {
  const segments: BoardTextSegment[] = [];

  text.split(BLOCK_MATH).forEach((part, index) => {
    if (index % 2 === 1) {
      segments.push({ kind: "block", latex: part.slice(2, -2) });
    } else if (part.length > 0) {
      splitInline(part, segments);
    }
  });

  return segments;
}

/** Whether the text holds at least one formula (then it needs the math renderer, not a plain `Text`). */
export function boardTextHasMath(text: string): boolean {
  return splitBoardText(text).some((segment) => segment.kind !== "text");
}
