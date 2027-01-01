// The state of the board next to its title — on a phone at the head of «⋯» (93-sync-whiteboard §3.8.3, 95-sync-whiteboard
// C6): the dot of the connection and its word; once the board has closed — a grey dot and «Доска закрыта». [MOBILE] Until when it is
// open and what stays after it — «Открыта до 18:10, потом PDF в расписании» — is a line of its own in the menu, on a wide tablet too, and «Открыта до
// 18:10» beside the word in the title island: «Хранится до 18:20» said neither. Without the internet the island has only the time: the
// strip right over it says «Нет интернета», and «Нет связи» with a red dot was the same once more.
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { useIsOnline } from '@/services/network';
import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui';

import type { BoardConnection } from './board-logic';

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.xxxs },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  dot: { width: t.space.xs, height: t.space.xs, borderRadius: t.radii.full },
}));

export type BoardUntil = {
  /** «Открыта до 18:10» */
  short: string;
  /** «Открыта до 18:10, потом PDF в расписании» */
  full: string;
};

export type BoardStatusProps = {
  connection: BoardConnection;
  closed: boolean;
  /** Null — the lesson has no time, or there is no room for it. */
  until: BoardUntil | null;
  /** In one line, short (the title island), or with a line of its own (the menu). */
  inline?: boolean;
};

export function BoardStatus({ connection, closed, until, inline = false }: BoardStatusProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict } = useI18n();
  const t = dict.whiteboard;
  const live = connection === 'live' ? theme.status.GREEN.solid : connection === 'connecting' ? theme.status.YELLOW.solid : theme.status.RED.solid;
  const label = closed ? t.closedTitle : t.status[connection];
  const known = closed ? null : until;
  const saidAbove = !useIsOnline() && inline && known !== null && connection === 'offline';
  return (
    <View style={styles.block} accessible accessibilityLabel={known ? `${label}. ${known.full}` : label}>
      <View style={styles.row}>
        <View style={[styles.dot, { backgroundColor: closed || saidAbove ? theme.colors.textMuted : live }]} />
        <Text variant="caption" numberOfLines={1}>
          {known && inline ? (saidAbove ? known.short : `${label} · ${known.short}`) : label}
        </Text>
      </View>
      {known && !inline ? <Text variant="caption">{known.full}</Text> : null}
    </View>
  );
}
