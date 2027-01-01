import { View } from 'react-native';

import type { StudentConsentView } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Card, Skeleton, Text } from '@/ui';

import { useConsentLine } from './use-consent-line';

export type ConsentLineProps = {
  /** undefined — on its way: the place of the line is kept. */
  consent: StudentConsentView | undefined;
  now: number;
  /** «Сообщение родителю»: the same window as in «Согласия родителей» (`ConsentSheet`), which the page renders beside itself. */
  onMessage: () => void;
};

/**
 * The first thing of «Сводка» (100 §6.1): what is known of the AI and of the parent's answer. The parent has answered — one muted line; he has
 * not — a card with the line and the one button that opens the message: it is read before it is sent. The button sent at once, and a teacher who only
 * wanted to see the letter had written down that she had prepared it (Светлана, round 9). Rare things are in the «⋯» of the header. The words are a
 * legal text: whole, in every width.
 */
export function ConsentLine({ consent, now, onMessage }: ConsentLineProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const lineOf = useConsentLine();
  if (!consent) {
    return (
      <View style={styles.line} testID="consent-line-loading">
        <Skeleton width="80%" />
      </View>
    );
  }
  const text = lineOf(consent, now);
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
      <Button label={dict.consent.teacher.messageTitle} leftIcon="message" variant="outline" wrapLabel onPress={onMessage} testID="consent-message" style={styles.button} />
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  // On the page, a little inside the edge of the cards, as every line of information.
  line: { paddingHorizontal: t.space.xxs },
  button: { alignSelf: 'flex-start' },
}));
