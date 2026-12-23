import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Glass, Spinner, Text, useStatusAnnouncement } from '@/ui';

import { SMALL_LETTER, balancedWidth, type CallMessage } from './logic';

/** The words of a message; the stage needs them to find a place where they fit. */
export function useMessageText(message: CallMessage | null): string | null {
  const { dict } = useI18n();
  const t = dict.call;
  if (!message) return null;
  switch (message.kind) {
    case 'failed':
      return t.moderate.failed;
    case 'link':
      return message.address ?? t.linkCopied;
    case 'notice':
      return t.notices[message.notice];
    case 'connecting':
      return t.status.connecting;
    case 'reconnecting':
      return t.status.reconnecting;
    case 'alone':
      return t.status.alone;
    default:
      return t.tile[message.kind];
  }
}

/** The one line over the picture (95 §3.9.2): a dark glass capsule, spoken once. */
export function CallMessageLine({ message, room, compact = false }: { message: CallMessage | null; /** How wide the capsule may be. */ room: number; compact?: boolean }) {
  const theme = useTheme();
  const styles = useStyles();
  const text = useMessageText(message);
  useStatusAnnouncement(text);
  if (!text) return null;
  const busy = message?.kind === 'connecting' || message?.kind === 'reconnecting';
  const padding = compact ? theme.space.xs : theme.space.md;
  const maxWidth = balancedWidth(text, room - 2 * padding - (busy ? theme.sizes.icon.sm + theme.space.xs : 0), compact ? SMALL_LETTER : undefined);
  return (
    <View accessibilityRole="alert" style={styles.place} pointerEvents="box-none" testID="call-message">
      <Glass variant="regular" radius={compact ? theme.radii.md : theme.radii.lg} contentStyle={[styles.line, compact ? styles.compact : null]}>
        {busy ? <Spinner size={theme.sizes.icon.sm} color="textStrong" /> : null}
        <Text variant={compact ? 'chip' : 'smallStrong'} color="textStrong" align="center" selectable={message?.kind === 'link' && message.address !== null} style={[styles.text, { maxWidth }]}>
          {text}
        </Text>
      </Glass>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  place: { alignItems: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, minHeight: t.sizes.control.sm, paddingHorizontal: t.space.md, paddingVertical: t.space.xs },
  compact: { minHeight: t.sizes.control.xs, paddingHorizontal: t.space.xs, paddingVertical: t.space.xxs, gap: t.space.xxs },
  text: { flexShrink: 1, minWidth: 0 },
}));
