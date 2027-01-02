// The small controls of the whiteboard's islands (the site's `.wb-island`, `.wb-tool`, `.wb-swatch`,
// `.wb-divider`): a glass island (navigation and controls — where the design doc allows glass), a tool
// button whose pressed state is the site's dark fill, a colour swatch and a divider.
import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Glass, Icon, PressableScale, Spinner, hitSlopFor, type IconName } from '@/ui';

import { BOARD_SHEET } from './board-palette';

/** So much white is seen round a dot in the dark theme. */
const PAPER_EDGE = 3;

const useStyles = makeStyles((t) => ({
  island: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxxs, padding: t.space.xxs },
  islandWrap: { flexWrap: 'wrap', justifyContent: 'center' },
  tool: {
    height: t.sizes.control.md,
    borderRadius: t.radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: t.space.xxs,
  },
  toolOn: { backgroundColor: t.colors.textStrong },
  toolMarked: { backgroundColor: t.colors.segBg },
  toolPressed: { backgroundColor: t.colors.segBg },
  disabled: { opacity: 0.35 },
  divider: { width: 1, height: 24, marginHorizontal: t.space.xxs, backgroundColor: t.colors.line2 },
  swatch: {
    width: t.sizes.control.sm,
    height: t.sizes.control.sm,
    borderRadius: t.radii.full,
    borderWidth: t.borders.strong,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchOn: { borderColor: t.colors.textStrong },
  // The ring sits outside the dot (the site's `box-shadow`); in the dark theme the dot lies on the paper it will draw on, or the black pen
  // and its three widths melted into the dark island.
  ring: { borderRadius: t.radii.full, borderWidth: t.borders.hairline, borderColor: t.colors.line2 },
  paper: { borderWidth: 0, padding: PAPER_EDGE, backgroundColor: BOARD_SHEET },
  dot: { borderRadius: t.radii.full },
}));

export function BoardIsland({ children, wrap = false, style, testID }: { children: ReactNode; wrap?: boolean; style?: StyleProp<ViewStyle>; testID?: string }) {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <Glass variant="regular" interactive radius={theme.radii.lg} style={style} testID={testID} contentStyle={[styles.island, wrap ? styles.islandWrap : null]}>
      {children}
    </Glass>
  );
}

export function BoardDivider() {
  const styles = useStyles();
  return <View style={styles.divider} />;
}

export type BoardToolButtonProps = {
  icon?: IconName;
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  /** What it has asked for is on its way: a spinner in the place of the icon. It is `disabled` by its owner. */
  busy?: boolean;
  /** A soft fill: it has something to say («Учитель на листе 3 →»), and it is not switched on. */
  marked?: boolean;
  /** 44, or 36 on a phone when the tool row would not fit (93-sync-whiteboard §3.8.3). */
  width?: number;
  /** With `children`: a name in it gives way. */
  maxWidth?: number;
  children?: ReactNode;
  testID?: string;
};

export function BoardToolButton({ icon, label, onPress, selected, disabled, busy = false, marked = false, width, maxWidth, children, testID }: BoardToolButtonProps) {
  const styles = useStyles();
  const theme = useTheme();
  const size = width ?? theme.sizes.control.md;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ ...(selected === undefined ? null : { selected }), ...(busy ? { busy } : null), disabled: !!disabled }}
      hitSlop={hitSlopFor(size, theme.sizes.control.md)}
      style={[
        styles.tool,
        { minWidth: size, maxWidth, paddingHorizontal: children ? theme.space.xs : 0 },
        marked ? styles.toolMarked : null,
        selected ? styles.toolOn : null,
        disabled && !busy ? styles.disabled : null,
      ]}
      pressedStyle={selected ? null : styles.toolPressed}
      testID={testID}
    >
      {busy ? <Spinner size={20} color="textStrong" /> : icon ? <Icon name={icon} size={20} color={selected ? 'pageBg' : 'textStrong'} /> : null}
      {children}
    </PressableScale>
  );
}

export function BoardSwatch({
  color,
  label,
  selected,
  onPress,
  dot = 20,
  opacity = 1,
}: {
  color: string;
  label: string;
  selected: boolean;
  onPress: () => void;
  /** The dot's diameter (the width buttons show the stroke's size). */
  dot?: number;
  opacity?: number;
}) {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={hitSlopFor(theme.sizes.control.sm, theme.sizes.control.sm)}
      style={[styles.swatch, selected ? styles.swatchOn : null]}
    >
      <View style={[styles.ring, theme.dark ? styles.paper : { opacity }]}>
        <View style={[styles.dot, { width: dot, height: dot, backgroundColor: color, opacity: theme.dark ? opacity : 1 }]} />
      </View>
    </PressableScale>
  );
}
