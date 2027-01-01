import { useEffect, useRef } from 'react';
import { ScrollView, View, useWindowDimensions, type ScrollViewInstance } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, PressableScale, Text, hitSlopFor, useHiddenEdges } from '@/ui';

import type { PickedNumber } from './logic';

export type PickedNumbersProps = {
  /** In the order of picking (`pickedNumbersOf`). Nothing is drawn while there is none. */
  numbers: readonly PickedNumber[];
  onRemove: (id: string) => void;
  /** What limits the set, under the chips: «В основной части осталось 2 места». */
  limit?: string | null;
  /** A request is on its way. */
  disabled?: boolean;
  /** `{testID}-{number}`, `{testID}-limit`. */
  testID: string;
};

/** A window lower than this (an iPhone SE, an old Android) gives the chips one line: two and the buttons under them left one card of the bank in sight. */
const LOW_WINDOW = 700;

/**
 * What is picked, by name, over the buttons of every form that gives numbers: «132 ✕  133 ✕» in the order of picking. «Выбрано: 2» did not say which,
 * and the cards of another topic were out of sight (three teachers, round 9). They wrap: in one line that scrolled sideways the first of five was behind
 * the edge without a word, and she counted them again (Анна). From the third line on they scroll under the two, and a line cut in half says so: the foot of
 * the form grows no further. In a low window they do so from the second line on. A press takes the number out.
 */
export function PickedNumbers({ numbers, onRemove, limit, disabled = false, testID }: PickedNumbersProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();
  const window = useWindowDimensions();
  const low = !theme.tablet && window.height / window.fontScale < LOW_WINDOW;
  const row = useRef<ScrollViewInstance>(null);
  const { above, below, handlers } = useHiddenEdges();
  // The one that has just been picked stands at the end: it is what he wants to see there.
  const count = numbers.length;
  const known = useRef(count);
  useEffect(() => {
    if (count > known.current) row.current?.scrollToEnd({ animated: true });
    known.current = count;
  }, [count]);

  if (count === 0) return null;
  return (
    <View style={styles.box}>
      <View>
        <ScrollView
          {...handlers}
          ref={row}
          showsVerticalScrollIndicator={false}
          bounces={false}
          nestedScrollEnabled
          keyboardShouldPersistTaps="handled"
          accessibilityLabel={m.common.numbers.picked}
          style={[styles.scroller, low && styles.scrollerLow]}
          contentContainerStyle={styles.row}
          testID={testID}
        >
          {numbers.map(({ id, number }) => (
            <PressableScale
              key={id}
              accessibilityRole="button"
              accessibilityLabel={format(m.common.numbers.unpick, { n: number })}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={() => onRemove(id)}
              hitSlop={hitSlopFor(theme.sizes.minTouch, theme.sizes.control.xs)}
              testID={`${testID}-${number}`}
              style={styles.chip}
            >
              <Text variant="chip" tabular numberOfLines={1}>
                {number}
              </Text>
              <Icon name="close" size={theme.sizes.icon.sm} color="textMuted" />
            </PressableScale>
          ))}
        </ScrollView>
        {above ? <View style={[styles.edge, styles.edgeAbove]} testID={`${testID}-more-above`} /> : null}
        {below ? <View style={[styles.edge, styles.edgeBelow]} testID={`${testID}-more-below`} /> : null}
      </View>
      {limit ? (
        <Text variant="small" color="textMuted" testID={`${testID}-limit`}>
          {limit}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  box: { gap: t.space.xxs },
  // Two lines of 44 and the edge of the third.
  scroller: { flexGrow: 0, maxHeight: 2 * t.sizes.minTouch + t.space.lg },
  // One line, and the edge of the second.
  scrollerLow: { maxHeight: t.sizes.minTouch + t.space.lg },
  // The touch of a chip is 44 high: the lines leave it the room, and a scroll view would cut it off at its edge.
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: t.space.xs,
    rowGap: t.sizes.minTouch - t.sizes.control.xs,
    paddingVertical: (t.sizes.minTouch - t.sizes.control.xs) / 2,
  },
  edge: { position: 'absolute', left: 0, right: 0, height: t.borders.hairline, backgroundColor: t.colors.line2, pointerEvents: 'none' },
  edgeAbove: { top: 0 },
  edgeBelow: { bottom: 0 },
  chip: {
    height: t.sizes.control.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xxs,
    paddingLeft: t.space.sm,
    paddingRight: t.space.xs,
    borderRadius: t.radii.sm,
    backgroundColor: t.colors.soft2,
  },
}));
