import { View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme, type HomeworkNumberStatus } from '@/theme';

import { Icon, type IconName } from './icon';
import { PressableScale } from './internal/pressable-scale';
import { Text } from './text';

/** Mark of a status: «решено» — check, «с ошибками» — turn-back arrow, «не решено» — cross. */
export const STATUS_ICONS: Record<HomeworkNumberStatus, IconName> = { GREEN: 'check', YELLOW: 'rotateCcw', RED: 'close' };

export type NumberTileProps = {
  /** What the tile shows: the number as recorded («051004» — a string, leading zeros kept) or its tail («004»). */
  label: string;
  /** Status of the number; `null` = not marked (neutral tile). */
  status: HomeworkNumberStatus | null;
  /** The number the card below shows: an ink tile. */
  current?: boolean;
  /**
   * A hand-in the check could not judge waits for the teacher: the tile is outlined, like the segment of the class scale.
   * Drawn only without a status. The caller says it in `accessibilityLabel`.
   */
  waiting?: boolean;
  /** Show the status mark before the label. Default on; switch off in dense grids. */
  icon?: boolean;
  onPress?: (event: GestureResponderEvent) => void;
  /** The full number and its status: «051004, не решено». */
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Number tile (`.nt`): 44 high, radius 12, 13 / 700 tabular digits on the soft status fill. The colour is
 * the status and nothing else; a student cannot change it — the tile only selects the number.
 *
 * The ink tile keeps the mark of the status: a selected number says how it was solved like any other, and a tile is as wide
 * selected as not, so its neighbours stay where they are under the finger.
 */
export function NumberTile({ label, status, current = false, waiting = false, icon = true, onPress, accessibilityLabel, testID, style }: NumberTileProps) {
  const theme = useTheme();
  const styles = useStyles();
  const palette = current
    ? { bg: theme.colors.tabActiveBg, text: theme.colors.tabActiveText }
    : status
      ? theme.status[status]
      : theme.status.none;
  const marked = icon && status !== null;
  const content = (
    <>
      {marked ? <Icon name={STATUS_ICONS[status]} size={theme.sizes.icon.sm} tint={palette.text} /> : null}
      <Text variant="tile" tabular numberOfLines={1} style={{ color: palette.text }}>
        {label}
      </Text>
      {/* Over the box, not a border of it: the tile is one size with the outline and without. */}
      {waiting && status === null ? <View style={[styles.outline, current ? styles.outlineOnInk : null, { borderColor: current ? palette.text : theme.colors.textStrong }]} /> : null}
    </>
  );
  const box = [styles.tile, marked ? styles.marked : null, { backgroundColor: palette.bg }, style];
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={accessibilityLabel ?? label} testID={testID} style={box}>
        {content}
      </View>
    );
  }
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: current }}
      onPress={onPress}
      testID={testID}
      style={box}
    >
      {content}
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  tile: {
    height: t.sizes.tile,
    minWidth: t.sizes.tile,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.xxs,
    paddingHorizontal: t.space.md,
    borderRadius: t.radii.md,
  },
  // The mark brings its own air; a six-digit number beside it has to fit a third of a small phone's card whole.
  marked: { paddingHorizontal: t.space.sm },
  outline: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    pointerEvents: 'none',
    borderWidth: t.borders.interactive,
    borderRadius: t.radii.md,
  },
  // On the ink tile the line is light: at the very edge it would merge with the page and only make the tile smaller.
  outlineOnInk: {
    top: t.space.xxxs,
    right: t.space.xxxs,
    bottom: t.space.xxxs,
    left: t.space.xxxs,
    borderRadius: t.radii.md - t.space.xxxs,
  },
}));
