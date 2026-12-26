import { View } from 'react-native';

import type { ClassOverviewSegment } from '@/domain/lesson-class-overview';
import { makeStyles, useTheme } from '@/theme';

export type SegmentScaleProps = {
  main: readonly ClassOverviewSegment[];
  extra: readonly ClassOverviewSegment[];
  /** Numbers with a solution nobody has looked at (`unseenSolution`), part by part: outlined over their red. */
  unseen?: { main: readonly boolean[]; extra: readonly boolean[] };
  /** The row under the scale has the soft fill of the selected one: the empty track would melt into it. */
  selected?: boolean;
  testID?: string;
};

/** From this many numbers on the gaps would eat the segments: they shrink to a hairline. */
const DENSE_FROM = 25;

/**
 * The set of one student as a scale (95-sync-lessons §2.4.2 item 5): one equal segment per number, 8 high, the extra
 * part after a wider gap. A result is its status colour, «не успел» is grey; a number that waits for the teacher is an
 * outline — the only thing an outline means here; one that is being checked is a shade darker than the empty track of an untouched
 * one. Decorative — the row says the same in words (`describeSegments`).
 */
export function SegmentScale({ main, extra, unseen, selected = false, testID }: SegmentScaleProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { colors, status } = theme;
  const dense = main.length + extra.length >= DENSE_FROM;
  const gap = dense ? theme.borders.hairline : theme.space.xxxs;

  const segment = (state: ClassOverviewSegment, key: string, fresh = false) => {
    const fill =
      state === 'SOLVED'
        ? status.GREEN.solid
        : state === 'PARTIAL'
          ? status.YELLOW.solid
          : state === 'NOT_SOLVED'
            ? status.RED.solid
            : state === 'SKIPPED'
              ? colors.textMuted
              : state === 'checking'
                ? selected
                  ? colors.textMuted
                  : colors.line2
                : selected
                  ? colors.line2
                  : colors.progressTrack;
    return <View key={key} style={[styles.segment, dense ? styles.dense : null, { backgroundColor: fill }, state === 'awaiting' || fresh ? styles.outlined : null, state === 'checking' && selected ? styles.quiet : null]} />;
  };

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.scale, { gap }]} testID={testID}>
      {main.map((state, index) => segment(state, `main-${index}`, unseen?.main[index]))}
      {main.length > 0 && extra.length > 0 ? <View style={styles.between} /> : null}
      {extra.map((state, index) => segment(state, `extra-${index}`, unseen?.extra[index]))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  scale: { alignSelf: 'stretch', flexDirection: 'row', height: t.sizes.progress.sm },
  segment: { flexGrow: 1, flexBasis: 0, minWidth: 0, borderRadius: t.radii.full },
  // A narrow segment with round ends would be a row of dots.
  dense: { borderRadius: 0 },
  outlined: { borderWidth: t.borders.interactive, borderColor: t.colors.textStrong },
  // On the picked row the empty track is `line2` itself: a shade darker still, and far from the full grey of «не успел».
  quiet: { opacity: 0.4 },
  between: { width: t.space.xxs },
}));
