import { View } from 'react-native';

import { MAX_NUMBER_LEVEL } from '@/domain/topic-progress';
import { makeStyles } from '@/theme';

import type { LevelView } from '../logic';

export type LevelDotsProps = {
  level: LevelView;
  /** The row around it says the level itself: the dots leave the accessibility tree. */
  silent?: boolean;
  testID?: string;
};

/**
 * The level of a topic as three dots, ●●○ — the second of three. Not a status, so not a status colour: filled dots are
 * ink, empty ones an outline. Nothing is drawn when the level is unknown, and none when nothing is solved: three empty circles read as
 * something that has not loaded (`levelView`).
 */
export function LevelDots({ level, silent = false, testID }: LevelDotsProps) {
  const styles = useStyles();
  if (!level || level.level === 0) return null;
  return (
    <View
      accessible={!silent}
      accessibilityRole={silent ? undefined : 'image'}
      accessibilityLabel={silent ? undefined : level.label}
      style={styles.dots}
      testID={testID}
    >
      {Array.from({ length: MAX_NUMBER_LEVEL }, (_, index) => (
        <View key={index} style={[styles.dot, index < level.level ? styles.filled : null]} />
      ))}
    </View>
  );
}

/** 95-sync-developer §3.6.2: a dot is 6 pt — a glyph, not a control of the size scale. */
const DOT = 6;

const useStyles = makeStyles((t) => ({
  dots: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs, flexShrink: 0 },
  dot: { width: DOT, height: DOT, borderRadius: t.radii.full, borderWidth: t.borders.hairline, borderColor: t.colors.textMuted },
  filled: { backgroundColor: t.colors.textStrong, borderColor: t.colors.textStrong },
}));
