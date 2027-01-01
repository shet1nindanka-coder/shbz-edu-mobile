import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Glass, Icon, PressableScale, Text, useStatusAnnouncement } from '@/ui';

export type ResumeChipProps = {
  /** From an edge of the screen: the bottom one, or — said on a phone — the top one. */
  at: { bottom: number } | { top: number };
  right: number;
  /** How wide it may be. */
  room: number;
  /** «Тебя больше не видно и не слышно» over the button: he has just hung up. Null — the app was closed in the call. */
  said: string | null;
  /** The way back is a button of the page under it: here are the words alone, and a touch goes through them. */
  onlySaid: boolean;
  onResume: () => void;
  onDismiss: () => void;
};

/**
 * The way back into a call, over any screen: for twenty minutes into one the app was closed in (95 §3.8.3), and for a few seconds into one he
 * has just hung up. The red handset closed the call at once and nothing said so, and from the whiteboard the way back was three presses
 * (Даша, Софья, round 8).
 */
export function ResumeChip({ at, right, room, said, onlySaid, onResume, onDismiss }: ResumeChipProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.call;
  useStatusAnnouncement(said);
  if (onlySaid && said !== null) {
    return (
      <View style={[styles.place, at, { right, maxWidth: room, pointerEvents: 'none' }]} testID="call-resume-chip">
        <Glass variant="regular" contentStyle={styles.line}>
          <Text variant="smallMedium" color="label" testID="call-left-said">
            {said}
          </Text>
        </Glass>
      </View>
    );
  }
  return (
    <View style={[styles.place, at, { right, maxWidth: room }]} testID="call-resume-chip">
      <Glass variant="regular" radius={said ? theme.radii.xl : undefined}>
        {said ? (
          <Text variant="smallMedium" color="label" style={styles.said} testID="call-left-said">
            {said}
          </Text>
        ) : null}
        <View style={styles.row}>
          <PressableScale accessibilityRole="button" onPress={onResume} style={[styles.resume, said ? styles.wide : null]} pressedStyle={styles.pressed} testID="call-resume">
            <Icon name="video" size={theme.sizes.icon.md} />
            <Text variant="buttonSm" color="textStrong" numberOfLines={1}>
              {t.rejoin}
            </Text>
          </PressableScale>
          <PressableScale accessibilityRole="button" accessibilityLabel={t.dismissRejoin} onPress={onDismiss} style={styles.dismiss} pressedStyle={styles.pressed} testID="call-resume-dismiss">
            <Icon name="close" size={theme.sizes.icon.md} color="textMuted" />
          </PressableScale>
        </View>
      </Glass>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  place: { position: 'absolute' },
  row: { flexDirection: 'row', alignItems: 'center' },
  line: { minHeight: t.sizes.control.sm, justifyContent: 'center', paddingVertical: t.space.xs, paddingHorizontal: t.space.lg },
  said: { paddingTop: t.space.md, paddingHorizontal: t.space.lg },
  resume: { height: t.sizes.control.md, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingLeft: t.space.lg, paddingRight: t.space.xs, borderRadius: t.radii.full },
  wide: { flex: 1 },
  dismiss: { width: t.sizes.control.md, height: t.sizes.control.md, borderRadius: t.radii.full, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: t.colors.glassPressed },
}));
