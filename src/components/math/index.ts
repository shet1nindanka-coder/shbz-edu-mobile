// Math rendering (docs/spec/09-data-i18n-math.md §4). Screens use `MathContent` / `MathPreview`; the
// pure pieces are exported for tests and for code that needs to know whether a statement has formulas.
export { MathContent, type MathContentProps } from './math-content';
export { BoardMathText, BOARD_TEXT_LINE_HEIGHT, type BoardMathTextProps } from './board-math-text';
export { MathPreview, type MathPreviewProps } from './math-preview';
export {
  hasMath,
  parseInlineLine,
  parseMathContent,
  type MathBlock,
  type MathInline,
  type MathNode,
} from './parse-math-content';
export {
  buildBoardTextDocument,
  buildMathDocument,
  renderBoardTextHtml,
  renderMathHtml,
  type BoardTextDocument,
  type MathDocument,
} from './math-html';
