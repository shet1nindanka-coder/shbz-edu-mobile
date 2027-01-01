import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { makeStyles, useTheme } from '@/theme';

import { Glass, GlassLens } from './glass';
import { absoluteFill } from './internal/layout';
import { PressableScale } from './internal/pressable-scale';
import { useScrollIntoView } from './internal/scroll-into-view';
import { useSlidingIndicator } from './internal/sliding-indicator';
import { Text } from './text';
import { useTextScale } from './use-text-scale';

export type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  /** Shorter label used when `compact` is set (very narrow screens). */
  shortLabel?: string;
  /** Defaults to `label`. */
  accessibilityLabel?: string;
  disabled?: boolean;
};

export type SegmentedProps<T extends string> = {
  options: readonly SegmentedOption<T>[];
  /** Selected value; `null` = nothing selected (the indicator fades out). */
  value: T | null;
  onChange: (value: T) => void;
  /** A press on the value that is chosen already, where it means something: the tab of a page brings it to its top. Default: nothing happens. */
  onPressSelected?: () => void;
  /** Accessible name of the group. */
  accessibilityLabel?: string;
  /** Full width with equal segments (`--fill`): settings blocks, in-page tabs on phones. */
  fill?: boolean;
  /** Selected label in the strong text colour instead of the accent (`--plain`): in-page navigation. */
  plain?: boolean;
  /**
   * Labels are never cut: segments keep the width of their label and, when they do not fit the row
   * (a narrow phone, a large OS font), the bar scrolls sideways with the selected segment kept in view.
   * While they fit, the bar looks like `fill`. For in-page tabs, whose labels come from the dictionary.
   */
  scrollable?: boolean;
  /**
   * Use `shortLabel`s. Decide it from the room the labels need at the CURRENT text size, not from the
   * window alone: `compact={width < widthForText(360, fontScale)}`. Fixed-width labels that still do not
   * fit shrink back towards the default size instead of being cut (`adjustsFontSizeToFit`, native).
   */
  compact?: boolean;
  /** `radio` for a setting (default), `tab` when the control switches the content below. */
  role?: 'radio' | 'tab';
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/** How much the thumb grows while it travels. */
const LENS_GROW = 0.12;

/**
 * Segmented control (`.shbz-seg`): grey track, white selected segment that slides to the new option
 * (260 ms). Applies immediately — there is no save button next to it.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  onPressSelected,
  accessibilityLabel,
  fill = false,
  plain = false,
  compact = false,
  scrollable = false,
  role = 'radio',
  disabled = false,
  testID,
  style,
}: SegmentedProps<T>) {
  const theme = useTheme();
  const styles = useStyles();
  const { minimumFontScale } = useTextScale();
  // The selected segment is always ink on white now; `plain` stays in the API for its callers.
  void plain;
  const activeIndex = options.findIndex((option) => option.value === value);
  const { onItemLayout, indicatorStyle, travel, box } = useSlidingIndicator(activeIndex);
  // On its way to another segment the white thumb is lifted into a lens of clear glass, grows a little and bends
  // the labels it passes over.
  const thumbStyle = useAnimatedStyle(() => ({ opacity: 1 - travel.get() * 0.85 }));
  const lensStyle = useAnimatedStyle(() => ({ opacity: travel.get(), transform: [{ scale: 1 + travel.get() * LENS_GROW }] }));
  const lensBox = useDerivedValue(() => {
    const at = box.get();
    const grow = travel.get() * LENS_GROW;
    return { x: at.x - (at.width * grow) / 2, y: at.y - (at.height * grow) / 2, width: at.width * (1 + grow), height: at.height * (1 + grow) };
  });
  // Scrollable bar: keep the selected segment in view (centred when the bar is wider than the row), from
  // the first layout on.
  const { scrollRef, onItemLayout: onSpanLayout, onViewportLayout } = useScrollIntoView(activeIndex, scrollable);

  const track = (
    <View
      accessibilityRole={role === 'tab' ? 'tablist' : 'radiogroup'}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
      style={[
        styles.track,
        scrollable ? styles.trackScrollable : fill ? styles.trackFill : styles.trackInline,
        disabled ? styles.disabled : null,
        scrollable ? null : style,
      ]}
    >
      <View style={styles.items}>
        <Animated.View style={[styles.indicator, indicatorStyle]}>
          <Animated.View style={[styles.thumb, theme.shadows.segment, thumbStyle]} />
          <Animated.View style={[absoluteFill, lensStyle]}>
            <Glass variant="clear" flat lit={travel} radius={theme.radii.seg} style={absoluteFill} />
          </Animated.View>
        </Animated.View>
        <GlassLens
          box={lensBox}
          amount={travel}
          radius={theme.radii.seg}
          ink={theme.colors.textStrong}
          idleInk={theme.colors.segText}
          contentKey={options.map((option) => option.label).join('|')}
          capture="touch"
          style={styles.row}
        >
          {options.map((option, index) => {
            const selected = index === activeIndex;
            const inactive = disabled || Boolean(option.disabled);
            return (
              <PressableScale
                key={option.value}
                accessibilityRole={role}
                accessibilityLabel={option.accessibilityLabel ?? option.label}
                accessibilityState={role === 'tab' ? { selected, disabled: inactive } : { checked: selected, disabled: inactive }}
                disabled={inactive}
                onPress={() => {
                  if (selected) onPressSelected?.();
                  else onChange(option.value);
                }}
                onLayout={(event) => {
                  onSpanLayout(index, event);
                  onItemLayout(index)(event);
                }}
                hitSlop={{ top: 4, bottom: 4 }}
                style={[
                  styles.segment,
                  scrollable ? styles.segmentScrollable : fill ? styles.segmentFill : null,
                  option.disabled ? styles.disabled : null,
                ]}
              >
                <Text
                  variant="segment"
                  numberOfLines={1}
                  // A segment of a scrollable bar is as wide as its label; the others share a fixed row and
                  // would cut a label drawn at a large OS font size («Системн…»): it shrinks instead.
                  adjustsFontSizeToFit={!scrollable}
                  minimumFontScale={minimumFontScale}
                  color={selected ? 'textStrong' : 'segText'}
                >
                  {compact && option.shortLabel ? option.shortLabel : option.label}
                </Text>
              </PressableScale>
            );
          })}
        </GlassLens>
      </View>
    </View>
  );

  if (!scrollable) return track;
  return (
    <ScrollView
      ref={scrollRef}
      horizontal
      onLayout={onViewportLayout}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={[styles.scroll, style]}
      contentContainerStyle={styles.scrollContent}
    >
      {track}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  track: {
    padding: t.space.xxs,
    borderRadius: t.radii.md,
    backgroundColor: t.colors.segBg,
  },
  trackInline: { alignSelf: 'flex-start' },
  trackFill: { alignSelf: 'stretch' },
  // Inside the horizontal scroller: at least as wide as the row, wider when the labels need it.
  scroll: { flexGrow: 0 },
  scrollContent: { flexGrow: 1 },
  trackScrollable: { flexGrow: 1 },
  // The thumb and the labels share one origin: the thumb's box is measured from the labels.
  items: { flexGrow: 1 },
  row: { gap: t.space.xxxs },
  indicator: { position: 'absolute', top: 0, left: 0, pointerEvents: 'none' },
  thumb: { ...absoluteFill, borderRadius: t.radii.seg, backgroundColor: t.colors.segActiveBg },
  segment: {
    minHeight: t.sizes.control.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: t.space.md,
    borderRadius: t.radii.seg,
  },
  // Equal growth from the label's own width: a long label is not truncated while short ones have room.
  segmentFill: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', paddingHorizontal: t.space.xxs },
  // Never narrower than the label; spare room is shared equally, as in `fill`.
  segmentScrollable: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: t.space.sm },
  disabled: { opacity: 0.55 },
}));
