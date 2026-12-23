// The state of the board next to its title — on a phone at the head of «⋯» (93-sync-whiteboard §3.8.3, 95-sync-whiteboard
// C6): the dot of the connection and its word, «Хранится до …»; once the board has closed — a grey dot and «Доска закрыта».
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui';

import type { BoardConnection } from './board-logic';

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  dot: { width: t.space.xs, height: t.space.xs, borderRadius: t.radii.full },
}));

export type BoardStatusProps = {
  connection: BoardConnection;
  closed: boolean;
  /** «Хранится до 19:30»; null — not shown (no room, or the board has closed). */
  keptUntil: string | null;
};

export function BoardStatus({ connection, closed, keptUntil }: BoardStatusProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict } = useI18n();
  const t = dict.whiteboard;
  const live = connection === 'live' ? theme.status.GREEN.solid : connection === 'connecting' ? theme.status.YELLOW.solid : theme.status.RED.solid;
  const label = closed ? t.closedTitle : t.status[connection];
  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: closed ? theme.colors.textMuted : live }]} />
      <Text variant="caption" numberOfLines={1}>
        {keptUntil && !closed ? `${label} · ${keptUntil}` : label}
      </Text>
    </View>
  );
}
