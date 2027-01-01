import { createContext, use, type ReactNode } from 'react';
import { View, type GestureResponderEvent, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme, type HomeworkNumberStatus } from '@/theme';

import { Icon, type IconName } from './icon';
import { PressableScale } from './internal/pressable-scale';
import { Spinner } from './spinner';
import { Text } from './text';

const DenseContext = createContext(false);

/**
 * Tiles that share a width four in a row (`TileGrid`): the air at the sides is what the cell leaves, not a padding, or a six-digit
 * number beside its mark was cut to «0102…».
 */
export function DenseTiles({ dense = true, children }: { dense?: boolean; children: ReactNode }) {
  return <DenseContext value={dense}>{children}</DenseContext>;
}

/** The ring of a running check, inside the 16-point place of a mark. */
const SPINNER_SIZE = 14;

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
  /**
   * The outline over the colour of the status: the number is red, and nobody has looked at its last solution. The caller says it in
   * `accessibilityLabel`.
   */
  unseen?: boolean;
  /**
   * The lesson ended before it («не успел»): the grey tile with a dash, its number muted. Drawn only without a status. The
   * caller says it in `accessibilityLabel` («124, не успел»).
   */
  skipped?: boolean;
  /**
   * The student had solved it before this set («решён раньше», on a lesson): a muted check in the place of the mark, and the tile stays neutral —
   * a colour is what was done here. Drawn only without a status. The caller says it in `accessibilityLabel`.
   */
  solvedBefore?: boolean;
  /**
   * A check of the number runs («проверяется»): a ring in the place of the mark, and no colour — the old mark may be about to
   * change. The caller says it in `accessibilityLabel`.
   */
  busy?: boolean;
  /**
   * A solution of it was sent and has not arrived: a crossed cloud in the place of the mark, where the ring of `busy` has just been; the
   * colour stays. The caller says it in `accessibilityLabel`.
   */
  unsent?: boolean;
  /** Show the mark before the label. Default on; switch off in dense grids. */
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
 *
 * One tile shows one thing, the first that applies: `busy`, the status, `skipped`, `solvedBefore`, `waiting`. Only `unseen` is drawn over a status, and
 * `unsent` in the place of any mark.
 */
export function NumberTile({
  label,
  status: marking,
  current = false,
  waiting: awaited = false,
  unseen = false,
  skipped: left = false,
  solvedBefore = false,
  busy = false,
  unsent = false,
  icon = true,
  onPress,
  accessibilityLabel,
  testID,
  style,
}: NumberTileProps) {
  const theme = useTheme();
  const styles = useStyles();
  const dense = use(DenseContext);
  const status = busy ? null : marking;
  const skipped = left && !busy && status === null;
  const before = solvedBefore && !busy && !skipped && status === null;
  const waiting = (awaited && !busy && !skipped && !before && status === null) || (unseen && !busy);
  const palette = current
    ? { bg: theme.colors.tabActiveBg, text: theme.colors.tabActiveText }
    : status
      ? theme.status[status]
      : skipped
        ? { bg: theme.status.none.bg, text: theme.colors.textMuted }
        : theme.status.none;
  const mark = unsent && !busy ? 'cloudOff' : status ? STATUS_ICONS[status] : skipped ? 'minus' : before ? STATUS_ICONS.GREEN : null;
  const marked = icon && (busy || mark !== null);
  const content = (
    <>
      {marked && busy ? (
        // As wide as the mark it stands for: the number does not move when the check ends.
        <View style={styles.ring}>
          <Spinner size={SPINNER_SIZE} tint={palette.text} />
        </View>
      ) : null}
      {marked && mark ? <Icon name={mark} size={theme.sizes.icon.sm} tint={before && !current ? theme.colors.textMuted : palette.text} /> : null}
      {/* In a tight cell the digits stand as wide as they are: equal ones take six points more. */}
      <Text variant="tile" tabular={!dense} numberOfLines={1} style={{ color: palette.text }}>
        {label}
      </Text>
      {/* Over the box, not a border of it: the tile is one size with the outline and without. */}
      {waiting ? <View style={[styles.outline, current ? styles.outlineOnInk : null, { borderColor: current ? palette.text : theme.colors.textStrong }]} /> : null}
    </>
  );
  const box = [styles.tile, marked ? styles.marked : null, dense ? styles.dense : null, { backgroundColor: palette.bg }, style];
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
  // Any mark brings its own air; a six-digit number beside it has to fit a third of a small phone's card whole.
  marked: { paddingHorizontal: t.space.sm },
  dense: { paddingHorizontal: t.space.xxxs, gap: t.space.xxxs },
  ring: { width: t.sizes.icon.sm, height: t.sizes.icon.sm, alignItems: 'center', justifyContent: 'center' },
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
