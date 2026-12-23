// A text written by the AI — a recognised answer, a comment, an explanation — which may hold formulas
// (`$…$`, `$$…$$`, `\(…\)`, `\[…\]`): the site's `LatexInlineText` (95-sync-shell §2.13, 96 R19). Statements and
// reference answers go through `MathContent`; this one keeps the look of the place it stands in.
import { useMemo } from 'react';
import { Platform, useWindowDimensions, View } from 'react-native';

import { useTheme, type ColorToken, type TextVariant } from '@/theme';
import { defaultTextColor, Text } from '@/ui';

import { buildInlineLatexDocument, estimateInlineLatexHeight } from './math-html';
import { clampFontScale } from './math-metrics';
import { MathView } from './math-view';

export type MathInlineTextProps = {
  /** The text as the model wrote it. */
  value: string;
  /** Typography role, as of `Text`; default `body`. */
  variant?: TextVariant;
  /** Colour token; default the variant's own colour. */
  color?: ColorToken;
  /** Screen readers get the source; default `value`. */
  accessibilityLabel?: string;
  testID?: string;
};

/** Width of an average character of the text face, in font sizes: only for the height before the first measure. */
const CHAR_WIDTH = 0.52;

/**
 * Without a formula (the usual case) it is a plain native `Text`. With one, the whole text is ONE typeset
 * document in the size and colour of the variant. The document takes no touches: a press on it belongs to the
 * row around it, so a `PressableScale` that unfolds a long answer works over the `WebView` too.
 */
export function MathInlineText({ value, variant = 'body', color, accessibilityLabel, testID }: MathInlineTextProps) {
  const theme = useTheme();
  const window = useWindowDimensions();
  const fontScale = clampFontScale(window.fontScale);
  const document = useMemo(() => buildInlineLatexDocument(value), [value]);
  const type: { fontFamily: string; fontSize: number; lineHeight?: number } = theme.typography[variant];
  const { fontFamily, fontSize } = type;
  const lineHeight = type.lineHeight ?? Math.round(fontSize * 1.4);
  const ink = theme.colors[color ?? defaultTextColor(variant)];
  const vars = useMemo(
    () => ({
      '--mc-text': ink,
      '--mc-font-size': `${Math.round(fontSize * fontScale * 100) / 100}px`,
      '--mc-line-height': String(Math.round((lineHeight / fontSize) * 1000) / 1000),
      // One family per weight on web; the phone's math page carries the Onest Regular subset only.
      ...(Platform.OS === 'web' ? { '--mc-font-family': `${fontFamily},system-ui,sans-serif` } : null),
    }),
    [ink, fontFamily, fontSize, fontScale, lineHeight],
  );

  if (!document.hasMath) {
    return (
      <Text variant={variant} color={color} accessibilityLabel={accessibilityLabel} testID={testID}>
        {value}
      </Text>
    );
  }

  return (
    <View style={{ alignSelf: 'stretch', pointerEvents: 'none' }}>
      <MathView
        html={document.html}
        // The identity of the content for the height cache: the same text in another size is another height.
        value={`inline:${fontSize}/${lineHeight}:${value}`}
        estimatedHeight={estimateInlineLatexHeight(value, window.width - 64, fontSize * fontScale * CHAR_WIDTH, lineHeight * fontScale)}
        maxHeight={null}
        fontScale={fontScale}
        accessibilityLabel={accessibilityLabel ?? value}
        vars={vars}
        testID={testID}
      />
    </View>
  );
}
