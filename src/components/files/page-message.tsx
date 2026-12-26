import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Button, Text, useAnnounce } from '@/ui';

export type PageMessageProps = { text: string; actionLabel: string; onAction: () => void };

/** A page that has nothing to show: why, and the one thing to do about it. */
export function PageMessage({ text, actionLabel, onAction }: PageMessageProps) {
  const styles = useStyles();
  // `role="alert"` speaks it on web; VoiceOver needs it said (iOS has no live regions).
  useAnnounce(text);
  return (
    <View style={[styles.page, styles.centered]}>
      <Text variant="small" color="textMuted" align="center" accessibilityRole="alert">
        {text}
      </Text>
      <Button variant="outline" label={actionLabel} onPress={onAction} style={styles.retry} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  page: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center', gap: t.space.md, padding: 24 },
  retry: { alignSelf: 'center' },
}));
