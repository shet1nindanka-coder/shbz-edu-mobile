// The board text mode of the math pipeline (93-sync-whiteboard §3.4 / §3.8.8): how a text item of the lesson
// board is drawn, like the site's `WhiteboardRichText` inside `.wb-text` (line height 1.4, weight 500,
// the item's own colour and size). Not `MathContent`: that one parses a statement (trims, drops empty lines,
// item rows), which is not what was written on the board.
import { useMemo } from 'react';
import { Platform, Text as RNText, View, type StyleProp, type ViewStyle } from 'react-native';

import { lightColors, useTheme } from '@/theme';

import { buildBoardTextDocument } from './math-html';
import { MathView } from './math-view';

/** The site's `.wb-text { line-height: 1.4 }`. */
export const BOARD_TEXT_LINE_HEIGHT = 1.4;

export type BoardMathTextProps = {
  /** The item's text as typed: `$…$` inline, `$$…$$` display, line breaks kept. */
  text: string;
  /** The item's colour (board wire data, one of the board palette). */
  color: string;
  /** The item's size in board units (`WHITEBOARD_TEXT_SIZES`); the board's zoom scales the whole layer. */
  fontSize: number;
  /** Screen readers get the source; default `text`. */
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * A board text: native text when there is no formula (the fast path, `boardTextHasMath`); otherwise one KaTeX
 * document — one WebView on a phone — with the segments of `splitBoardText`. A formula KaTeX cannot parse
 * shows its typed source in the danger colour. The sheet is white in both themes, so the colours are the
 * light palette's, and the OS font scale does not apply (the board's zoom does).
 */
export function BoardMathText({ text, color, fontSize, accessibilityLabel, testID, style }: BoardMathTextProps) {
  const theme = useTheme();
  const document = useMemo(() => buildBoardTextDocument(text), [text]);
  const lineHeight = Math.round(fontSize * BOARD_TEXT_LINE_HEIGHT * 100) / 100;
  const label = accessibilityLabel ?? text;
  const medium = theme.fonts.medium;
  const vars = useMemo(
    () => ({
      '--mc-text': color,
      '--mc-font-size': `${fontSize}px`,
      '--mc-line-height': String(BOARD_TEXT_LINE_HEIGHT),
      '--mc-scale': '1',
      '--mc-danger-soft': lightColors.redSoft,
      '--mc-danger-text': lightColors.redText,
      // The site's weight 500: on web the app's Onest Medium face (one family per weight). The phone's math
      // page carries only the Onest Regular subset, so a board text with a formula is Regular there.
      ...(Platform.OS === 'web' ? { '--mc-font-family': `${medium},system-ui,sans-serif` } : null),
    }),
    [color, fontSize, medium],
  );

  if (!document.hasMath) {
    return (
      <View style={style} testID={testID}>
        <RNText
          allowFontScaling={false}
          accessibilityLabel={label}
          // Board data: the size and colour are the item's, not a typography role of the app.
          style={{ color, fontSize, lineHeight, fontFamily: theme.fonts.medium }}
        >
          {text}
        </RNText>
      </View>
    );
  }

  return (
    <View style={style}>
      <MathView
        html={document.html}
        // The identity of the content for the height cache: the same text at another size is another height.
        value={`board:${fontSize}:${text}`}
        estimatedHeight={Math.ceil(document.estimatedLines * lineHeight)}
        maxHeight={null}
        fontScale={1}
        accessibilityLabel={label}
        vars={vars}
        testID={testID}
      />
    </View>
  );
}
