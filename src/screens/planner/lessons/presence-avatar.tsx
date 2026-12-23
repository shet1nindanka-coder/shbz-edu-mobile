import { View } from 'react-native';

import { initialsOf, makeStyles } from '@/theme';
import { Text } from '@/ui';

export type PresenceAvatarProps = {
  name: string;
  /** At the lesson: he has entered it, or the teacher has marked him so. */
  present: boolean;
  /** The lesson is open for work: only then «в классе» is a fact to show with the dot. */
  live: boolean;
};

/**
 * The avatar of a class row (docs/design/glass-over-paper.md §7): a mint dot = in class, muted initials = not here yet.
 * Decorative: the row's label says the time he entered.
 */
export function PresenceAvatar({ name, present, live }: PresenceAvatarProps) {
  const styles = useStyles();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.circle}>
      <Text variant="avatarSm" color={present || !live ? 'textStrong' : 'textMuted'}>
        {initialsOf(name)}
      </Text>
      {live && present ? <View style={styles.dot} /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  circle: {
    width: t.sizes.avatarSm,
    height: t.sizes.avatarSm,
    borderRadius: t.radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.soft2,
  },
  dot: {
    position: 'absolute',
    right: -t.space.xxxs,
    bottom: -t.space.xxxs,
    width: t.space.md,
    height: t.space.md,
    borderRadius: t.radii.full,
    borderWidth: t.borders.strong,
    borderColor: t.colors.cardBg,
    backgroundColor: t.colors.accentSolid,
  },
}));
