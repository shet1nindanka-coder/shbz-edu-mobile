import { View } from 'react-native';

import type { AvailabilitySlotDto } from '@/api/types';
import { makeStyles, useTheme, type Theme } from '@/theme';
import { Card, Text } from '@/ui';

export type ServerAvailabilityStripProps = {
  slots: readonly AvailabilitySlotDto[];
  title: string;
  /** «Доступность сайта по внешним проверкам: Доступен — 140, …». */
  accessibilityLabel: string;
  axis: readonly [string, string, string];
  onPress: () => void;
};

/** A slot's colour: the status solids, UNKNOWN muted and faded, no check — the bare track. */
export function slotColor(status: AvailabilitySlotDto['status'], theme: Theme): string | undefined {
  switch (status) {
    case 'UP':
      return theme.status.GREEN.solid;
    case 'DEGRADED':
      return theme.status.YELLOW.solid;
    case 'DOWN':
      return theme.status.RED.solid;
    case 'UNKNOWN':
      return theme.colors.textMuted;
    default:
      return undefined;
  }
}

/**
 * The strip of external checks (93-sync-developer §3.5.2): one bar per slot of the period (144 for the day,
 * 84 for the week) on a track — green / yellow / red by the worst check of the slot, muted for «нет данных»,
 * the bare track where nothing was checked — with the period's start, middle and end under it. There is no
 * hover on touch: a tap opens the list of slots.
 */
export function ServerAvailabilityStrip({ slots, title, accessibilityLabel, axis, onPress }: ServerAvailabilityStripProps) {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <Card onPress={onPress} accessibilityLabel={accessibilityLabel} style={styles.box} testID="server-strip">
      <Text variant="small" color="textMuted" numberOfLines={2}>
        {title}
      </Text>
      <View style={styles.track}>
        {slots.map((slot, index) => {
          const color = slotColor(slot.status, theme);
          return (
            <View
              key={index}
              style={[styles.slot, color ? { backgroundColor: color } : null, slot.status === 'UNKNOWN' ? styles.faded : null]}
            />
          );
        })}
      </View>
      <View style={styles.axis}>
        {axis.map((label, index) => (
          <Text key={index} variant="chip" color="textMuted" tabular>
            {label}
          </Text>
        ))}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  box: { gap: t.space.xs },
  // A solid track under the slots: an empty slot is the track itself, not a dense hatching.
  track: {
    flexDirection: 'row',
    height: t.sizes.control.xs,
    borderRadius: t.radii.sm,
    overflow: 'hidden',
    backgroundColor: t.colors.soft2,
  },
  slot: { flex: 1, minWidth: 0 },
  faded: { opacity: 0.45 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
}));
