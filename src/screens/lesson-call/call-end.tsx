import { View } from 'react-native';

import { useI18n } from '@/i18n';
import type { CallEnd } from '@/services/call';
import { makeStyles, useTheme } from '@/theme';
import { Button, Icon, IconButton, Text, useStatusAnnouncement } from '@/ui';

export type CallEndCardProps = {
  ended: CallEnd | null;
  /** The way back into the call: «Перенести звонок сюда», «Вернуться в звонок». */
  onReturn?: () => void;
  /** The window: the text and the buttons in a row, with «✕» among them. */
  onClose?: () => void;
};

/** How the call ended, in one line, and what can be done about it (95 §3.9.4). */
export function CallEndCard({ ended, onReturn, onClose }: CallEndCardProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.call;
  const compact = onClose !== undefined;
  const title = ended === 'moved' || ended === 'removed' || ended === 'lost' ? t.ended[ended] : t.ended.finished;
  const help = ended === 'lost' ? t.help.lost : null;
  const label = ended === 'moved' ? t.ended.moveHere : ended === 'lost' ? t.rejoin : null;
  useStatusAnnouncement(help ? `${title} ${help}` : title);

  const button =
    label && onReturn ? (
      <Button label={label} size={compact ? 'md' : 'lg'} leftIcon="video" onPress={onReturn} style={compact ? styles.grow : styles.wide} testID="call-return" />
    ) : null;

  if (compact) {
    return (
      <View style={styles.compact} accessibilityRole="alert">
        <View style={styles.compactHead}>
          <Text variant="smallBold" color="textStrong" style={styles.grow}>
            {title}
          </Text>
          <IconButton icon="close" variant="ghost" accessibilityLabel={t.hide} onPress={onClose} style={styles.close} testID="call-end-close" />
        </View>
        {help ? (
          <Text variant="small" color="label">
            {help}
          </Text>
        ) : null}
        {button}
      </View>
    );
  }
  return (
    <View style={styles.page} accessibilityRole="alert" testID="call-end">
      <View style={styles.mark}>
        <Icon name={ended === 'lost' ? 'wifiOff' : 'phoneOff'} size={theme.sizes.icon.lg} color="label" />
      </View>
      <Text variant="cardTitle" color="textStrong" align="center" style={styles.text}>
        {title}
      </Text>
      {help ? (
        <Text variant="body" color="label" align="center" style={styles.text}>
          {help}
        </Text>
      ) : null}
      {button}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  page: { alignItems: 'center', gap: t.space.md, width: '100%', maxWidth: 360 },
  mark: {
    width: t.sizes.control.lg,
    height: t.sizes.control.lg,
    borderRadius: t.radii.full,
    backgroundColor: t.colors.soft2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space.xxs,
  },
  /** On a phone narrow on purpose: one word is not left alone on the last line. A tablet holds the title in one. */
  text: { maxWidth: t.tablet ? '100%' : 300 },
  wide: { alignSelf: 'stretch', marginTop: t.space.sm },
  grow: { flex: 1, minWidth: 0 },
  compact: { gap: t.space.sm, padding: t.space.lg },
  compactHead: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  close: { marginVertical: -t.space.md, marginRight: -t.space.md },
}));
