// A condition card of the lesson whiteboard (95-sync-whiteboard R1, 96 R20). The site draws it with the
// renderer of statements (`LatexAnswerPreview` inside `.wb-card`), so the card takes the statement's own
// pipeline (`buildMathDocument`, as `MathContent`): a formula with a typo shows its source, «5$ и 10$» is no
// formula, labelled items make a row — without a second copy of the parse.
import { useMemo } from 'react';

import { WHITEBOARD_PEN_COLORS } from '@/domain/whiteboard';
import { boardCardLayout } from '@/domain/whiteboard-card';
import { lightColors } from '@/theme';

import { estimateBoardCardContentHeight } from './board-card-height';
import { buildMathDocument } from './math-html';
import { MathText } from './math-text';
import { MathView } from './math-view';
import { MATH_WHOLE_VAR } from './whole-formulas';

/** The text of `.wb-card`: the board's black ink. The sheet is white in both themes (the dark one lays a shade over paper and ink alike, 102 · 6.3), so it never follows the theme. */
const CARD_TEXT = WHITEBOARD_PEN_COLORS[0];

export type BoardCardMathProps = {
  /** The statement as put on the board: `$…$`, `$$…$$`, `\[…\]`. */
  text: string;
  /** The size of the item (`TextData.size`), not of its letters: how the card is set follows from it (`boardCardLayout`). The zoom scales the whole layer. */
  size: number;
  /** Its own width when it is not the usual one (`TextData.w`). */
  w?: number;
  /** Screen readers get the source; default `text`. */
  accessibilityLabel?: string;
  testID?: string;
};

/** Renders nothing for an empty text, like `MathContent`. The OS font scale does not apply: the board has its zoom. */
export function BoardCardMath({ text, size, w, accessibilityLabel, testID }: BoardCardMathProps) {
  const document = useMemo(() => buildMathDocument(text), [text]);
  // The letters, the line and the gaps grow with the card, as everything does under the site's `zoom`: a resized card keeps its lines.
  const { scale, fontSize, lineHeight } = boardCardLayout({ size, w });
  const vars = useMemo(
    () => ({
      '--mc-text': CARD_TEXT,
      '--mc-soft': lightColors.soft2,
      '--mc-font-size': `${fontSize}px`,
      '--mc-line-height': String(lineHeight / fontSize),
      '--mc-scale': String(scale),
      // The site's own lines: ink drawn over the card elsewhere lies on the same words.
      [MATH_WHOLE_VAR]: '0',
    }),
    [fontSize, lineHeight, scale],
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
      value={`board:${size}:${text}`}
      estimatedHeight={Math.ceil(estimateBoardCardContentHeight({ text, size, w }))}
      maxHeight={null}
      fontScale={1}
      accessibilityLabel={label}
      vars={vars}
      testID={testID}
    />
  );
}
