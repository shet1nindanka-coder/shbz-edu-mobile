import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Glass, PressableScale, Spinner, Text, useStatusAnnouncement } from '@/ui';

import { SMALL_LETTER, balancedWidth, type CallMessage } from './logic';

/** The words of a message; the stage needs them to find a place where they fit. */
export function useMessageText(message: CallMessage | null, student: boolean): string | null {
  const { dict, m } = useI18n();
  const t = dict.call;
  const own = m.lessonCall;
  if (!message) return null;
  switch (message.kind) {
    case 'failed':
      return t.moderate.failed;
    case 'link':
      return message.address ?? t.linkCopied;
    case 'notice':
      return t.notices[message.notice];
    case 'said':
      return own.said[message.said === 'unseen' && student ? 'unseenStudent' : message.said];
    case 'sharing':
      return format(own.sharing.text, { name: message.name });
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

export type CallMessageLineProps = {
  message: CallMessage | null;
  /** «Тебя…» of a student. */
  student: boolean;
  /** How wide the capsule may be. */
  room: number;
  compact?: boolean;
  /** «Открыть» of a shared screen: the whole capsule is pressed. */
  onOpen?: () => void;
};

/** The one line over the picture (95 §3.9.2): a dark glass capsule, spoken once. */
export function CallMessageLine({ message, student, room, compact = false, onOpen }: CallMessageLineProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { m } = useI18n();
  const text = useMessageText(message, student);
  useStatusAnnouncement(text);
  if (!text) return null;
  const busy = message?.kind === 'connecting' || message?.kind === 'reconnecting';
  const padding = compact ? theme.space.xs : theme.space.md;
  const maxWidth = balancedWidth(text, room - 2 * padding - (busy ? theme.sizes.icon.sm + theme.space.xs : 0), compact ? SMALL_LETTER : undefined);
  if (message?.kind === 'sharing' && onOpen) {
    return (
      <View style={styles.place} pointerEvents="box-none" testID="call-message">
        <Glass variant="regular" interactive radius={theme.radii.lg}>
          <PressableScale accessibilityRole="button" accessibilityLabel={`${text}. ${m.lessonCall.sharing.open}`} onPress={onOpen} style={styles.sharing} pressedStyle={styles.pressed} testID="call-shared-open">
            <Text variant="smallStrong" color="textStrong" style={styles.text}>
              {text}
            </Text>
            <Text variant="smallBold" color="accentSolid">
              {m.lessonCall.sharing.open}
            </Text>
          </PressableScale>
        </Glass>
      </View>
    );
  }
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
  sharing: { minHeight: t.sizes.minTouch, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', justifyContent: 'center', columnGap: t.space.sm, paddingHorizontal: t.space.md, paddingVertical: t.space.xs, borderRadius: t.radii.lg },
  pressed: { backgroundColor: t.colors.glassPressed },
}));
