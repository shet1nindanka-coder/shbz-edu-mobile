import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Glass, Icon, PressableScale, Text } from '@/ui';

export type ResumeChipProps = {
  /** From the bottom edge of the screen. */
  bottom: number;
  right: number;
  onResume: () => void;
  onDismiss: () => void;
};

/** The app was closed in a call: the way back, over any screen, for twenty minutes (95 §3.8.3). */
export function ResumeChip({ bottom, right, onResume, onDismiss }: ResumeChipProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.call;
  return (
    <View style={[styles.place, { bottom, right }]} testID="call-resume-chip">
      <Glass variant="regular" contentStyle={styles.row}>
        <PressableScale accessibilityRole="button" onPress={onResume} style={styles.resume} pressedStyle={styles.pressed} testID="call-resume">
          <Icon name="video" size={theme.sizes.icon.md} />
          <Text variant="buttonSm" color="textStrong" numberOfLines={1}>
            {t.rejoin}
          </Text>
        </PressableScale>
        <PressableScale accessibilityRole="button" accessibilityLabel={t.dismissRejoin} onPress={onDismiss} style={styles.dismiss} pressedStyle={styles.pressed} testID="call-resume-dismiss">
          <Icon name="close" size={theme.sizes.icon.md} color="textMuted" />
        </PressableScale>
      </Glass>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  place: { position: 'absolute' },
  row: { flexDirection: 'row', alignItems: 'center' },
  resume: { height: t.sizes.control.md, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingLeft: t.space.lg, paddingRight: t.space.xs, borderRadius: t.radii.full },
  dismiss: { width: t.sizes.control.md, height: t.sizes.control.md, borderRadius: t.radii.full, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: t.colors.glassPressed },
}));
