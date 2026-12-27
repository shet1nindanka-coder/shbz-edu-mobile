import { View } from 'react-native';

import { makeStyles } from '@/theme';

/** The side of the small tile. */
const SIDE = 12;

/**
 * Before «2 у учителя»: a small tile with the outline of the ones that wait for the teacher (`NumberTile`), its corner as round for its size.
 * Nothing else on a page says what that outline is (Полина, round 8). The words beside it are what is spoken.
 */
export function WaitingGlyph() {
  const styles = useStyles();
  return <View style={styles.tile} importantForAccessibility="no" accessibilityElementsHidden testID="waiting-glyph" />;
}

const useStyles = makeStyles((t) => ({
  tile: { width: SIDE, height: SIDE, borderWidth: t.borders.interactive, borderColor: t.colors.textStrong, borderRadius: t.space.xxs },
}));
