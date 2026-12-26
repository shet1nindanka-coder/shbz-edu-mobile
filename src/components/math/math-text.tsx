// Fast path (docs/spec/09-data-i18n-math.md §4.3 step 2): a statement without a single formula is laid
// out with native text — no WebView. Paragraphs and item rows use the same metrics as the HTML renderer.
import { Text as RNText, View } from 'react-native';

import { makeStyles } from '@/theme';

import {
  MATH_BLOCK_GAP,
  MATH_ITEM_GAP_X,
  MATH_ITEM_GAP_Y,
  MATH_ITEM_PADDING_Y,
  MATH_MAX_FONT_SCALE,
  MATH_NODE_GAP,
  MATH_SIZES,
  type MathSize,
} from './math-metrics';
import { inlineText, type MathBlock } from './parse-math-content';

export type MathTextProps = {
  blocks: MathBlock[];
  /** Line clamp; exact (with an ellipsis) for a single paragraph, a height limit otherwise. */
  maxLines?: number;
  /** Height limit in px that goes with `maxLines`. */
  maxHeight: number | null;
  accessibilityLabel: string;
  /** Of a statement of the app; default `normal`. */
  size?: MathSize;
  /**
   * A text that is not the app's (a card on the whiteboard): its own colour, size and line, the gaps times
   * `scale`, and no OS font scale — the zoom of the sheet scales it.
   */
  fixed?: { color: string; fontSize: number; lineHeight: number; scale: number };
  testID?: string;
};

export function MathText({ blocks, maxLines, maxHeight, accessibilityLabel, size = 'normal', fixed, testID }: MathTextProps) {
  const styles = useStyles();
  const scale = fixed?.scale ?? 1;
  const text = [styles.text, fixed ? { color: fixed.color, fontSize: fixed.fontSize, lineHeight: fixed.lineHeight } : MATH_SIZES[size]];
  const scaling = fixed ? { allowFontScaling: false } : { maxFontSizeMultiplier: MATH_MAX_FONT_SCALE };
  const only = blocks.length === 1 && blocks[0].nodes.length === 1 ? blocks[0].nodes[0] : null;

  // The common case — one paragraph of prose — clamps like any text, with an ellipsis.
  if (only && only.type === 'paragraph') {
    return (
      <RNText
        {...scaling}
        numberOfLines={maxLines}
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        style={text}
      >
        {inlineText(only.inline)}
      </RNText>
    );
  }

  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[styles.blocks, { gap: MATH_BLOCK_GAP * scale }, maxHeight === null ? null : { maxHeight, overflow: 'hidden' }]}
    >
      {blocks.map((block, blockIndex) => (
        <View key={blockIndex} style={{ gap: MATH_NODE_GAP * scale }}>
          {block.nodes.map((node, nodeIndex) => {
            if (node.type === 'paragraph') {
              return (
                <RNText key={nodeIndex} {...scaling} style={text}>
                  {inlineText(node.inline)}
                </RNText>
              );
            }
            if (node.type === 'items') {
              return (
                <View key={nodeIndex} style={[styles.row, { columnGap: MATH_ITEM_GAP_X * scale, rowGap: MATH_ITEM_GAP_Y * scale }]}>
                  {node.items.map((item, itemIndex) => (
                    <RNText key={itemIndex} {...scaling} style={[text, styles.item, { paddingVertical: MATH_ITEM_PADDING_Y * scale }]}>
                      {inlineText(item)}
                    </RNText>
                  ))}
                </View>
              );
            }
            // Display nodes are math by definition and never reach the fast path.
            return null;
          })}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  blocks: { alignSelf: 'stretch' },
  text: {
    fontFamily: t.fonts.regular,
    color: t.colors.label,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline' },
  item: { maxWidth: '100%' },
}));
