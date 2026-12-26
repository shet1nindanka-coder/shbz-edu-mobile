// A condition card of the lesson whiteboard (95-sync-whiteboard R1, 96 R20). The site draws it with the
// renderer of statements (`LatexAnswerPreview` inside `.wb-card`), so the card takes the statement's own
// pipeline (`buildMathDocument`, as `MathContent`): a formula with a typo shows its source, «5$ и 10$» is no
// formula, labelled items make a row — without a second copy of the parse.
import { useMemo } from 'react';

import { WHITEBOARD_PEN_COLORS } from '@/domain/whiteboard';
import { lightColors } from '@/theme';

import { buildMathDocument, estimateMathHeight } from './math-html';
import { MathText } from './math-text';
import { MathView } from './math-view';
import { MATH_WHOLE_VAR } from './whole-formulas';

/** The text of `.wb-card`: the board's black ink. The sheet is white in both themes, so it never follows the theme. */
const CARD_TEXT = WHITEBOARD_PEN_COLORS[0];
const CARD_LINE_HEIGHT = 1.5;
/** The item size at which the site draws a card 1:1 (`zoom: size / 16`). */
const CARD_BASE_SIZE = 16;
/** Content width of a card measured in text of the statement's own size: the same ratio at every card size. */
const CARD_ESTIMATE_WIDTH = 500;

export type BoardCardMathProps = {
  /** The statement as put on the board: `$…$`, `$$…$$`, `\[…\]`. */
  text: string;
  /** The card's size in board units (`TextData.size`); the board's zoom scales the whole layer. */
  fontSize: number;
  /** Screen readers get the source; default `text`. */
  accessibilityLabel?: string;
  testID?: string;
};

/** Renders nothing for an empty text, like `MathContent`. The OS font scale does not apply: the board has its zoom. */
export function BoardCardMath({ text, fontSize, accessibilityLabel, testID }: BoardCardMathProps) {
  const document = useMemo(() => buildMathDocument(text), [text]);
  const lineHeight = Math.round(fontSize * CARD_LINE_HEIGHT * 100) / 100;
  // The gaps grow with the card, as everything does under the site's `zoom`: a resized card keeps its lines.
  const scale = Math.round((fontSize / CARD_BASE_SIZE) * 100) / 100;
  const vars = useMemo(
    () => ({
      '--mc-text': CARD_TEXT,
      '--mc-soft': lightColors.soft2,
      '--mc-font-size': `${fontSize}px`,
      '--mc-line-height': String(CARD_LINE_HEIGHT),
      '--mc-scale': String(scale),
      // The site's own lines: ink drawn over the card elsewhere lies on the same words.
      [MATH_WHOLE_VAR]: '0',
    }),
    [fontSize, scale],
  );

  if (document.blocks.length === 0) return null;
  const label = accessibilityLabel ?? text.trim();

  if (!document.hasMath) {
    return (
      <MathText
        blocks={document.blocks}
        maxHeight={null}
        fixed={{ color: CARD_TEXT, fontSize, lineHeight, scale }}
        accessibilityLabel={label}
        testID={testID}
      />
    );
  }

  return (
    <MathView
      html={document.html}
      // The identity of the content for the height cache: the same text at another size is another height.
      value={`board:${fontSize}:${text}`}
      estimatedHeight={Math.ceil(estimateMathHeight(document.blocks, CARD_ESTIMATE_WIDTH, lineHeight))}
      maxHeight={null}
      fontScale={1}
      accessibilityLabel={label}
      vars={vars}
      testID={testID}
    />
  );
}
