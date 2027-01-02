// Math rendering (docs/spec/09-data-i18n-math.md §4). Screens use `MathContent` / `MathPreview`; the
// pure pieces are exported for tests and for code that needs to know whether a statement has formulas.
export { MathContent, type MathContentProps } from './math-content';
export { type MathSize } from './math-metrics';
export { MathInlineText, type MathInlineTextProps } from './math-inline-text';
export { BoardCardMath, type BoardCardMathProps } from './board-card-math';
export { estimateBoardCardHeight } from './board-card-height';
export { MathPreview, type MathPreviewProps } from './math-preview';
export {
  hasMath,
  parseInlineLine,
  parseMathContent,
  type MathBlock,
  type MathInline,
  type MathNode,
} from './parse-math-content';
export { buildInlineLatexDocument, buildMathDocument, renderMathHtml, type InlineLatexDocument, type MathDocument } from './math-html';
export { findBrokenFormulas } from './latex-formulas';
