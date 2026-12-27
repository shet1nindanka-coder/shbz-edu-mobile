import { View } from 'react-native';

import type { StudentConsentView } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Card, Skeleton, Text } from '@/ui';

import { useSendConsent } from './use-send-consent';
import { consentLine } from './words';

export type ConsentLineProps = {
  /** undefined — on its way: the place of the line is kept. */
  consent: StudentConsentView | undefined;
  now: number;
};

/**
 * The first thing of «Сводка» (100 §6.1): what is known of the AI and of the parent's answer. The parent has answered — one muted line; he has
 * not — a card with the line and the one button that sends him the message. Rare things are in the «⋯» of the header. The words are a legal text:
 * whole, in every width.
 */
export function ConsentLine({ consent, now }: ConsentLineProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const send = useSendConsent(consent);
  if (!consent) {
    return (
      <View style={styles.line} testID="consent-line-loading">
        <Skeleton width="80%" />
      </View>
    );
  }
  const text = consentLine(consent, { texts: dict.consent.teacher, locale, zone, now });
  if (consent.parent === 'answered') {
    return (
      <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" style={styles.line} testID="consent-line">
        {text}
      </Text>
    );
  }
  return (
    <Card style={styles.card} testID="consent-card">
      <Text variant="small" color="label" accessibilityLiveRegion="polite" testID="consent-line">
        {text}
      </Text>
      <Button label={send.label} leftIcon={send.icon} variant="outline" wrapLabel loading={send.pending} onPress={send.send} testID="consent-send" style={styles.button} />
      {/* Under the button: over it the button moved from under the finger. */}
      {send.copied ? (
        <Text variant="small" color="textMuted" accessibilityLiveRegion="polite" testID="consent-copied">
          {send.copied}
        </Text>
      ) : null}
      {send.error ? (
        <Text variant="smallMedium" color="redText" accessibilityLiveRegion="polite" testID="consent-send-error">
          {send.error}
        </Text>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  // On the page, a little inside the edge of the cards, as every line of information.
  line: { paddingHorizontal: t.space.xxs },
  button: { alignSelf: 'flex-start' },
}));
