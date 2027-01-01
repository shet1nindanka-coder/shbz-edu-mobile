import { Linking, View } from 'react-native';

import type { Operator } from '@/api/types';
import { legalTypography } from '@/components/legal';
import { useI18n } from '@/i18n';
import { requestsEmail } from '@/lib/legal/operator';
import { makeStyles } from '@/theme';
import { Card, PressableScale, Text, useCopyFeedback, useEventAnnouncement } from '@/ui';

/**
 * Who runs the platform (the site's section of `/legal`): the name, then the requisites the owner has given — one that is not known has no row and no
 * mark in its place. Mail and phone are pressed; on a device that has nothing to open them with they are copied.
 */
export function OperatorCard({ operator }: { operator: Operator }) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.legal.operator;
  // SPEC-GAP: the education licence has no words in the dictionary (the site keeps them in its page) and is not given yet.
  const facts: [label: string, value: string | null][] = [
    [t.inn, operator.inn],
    [t.ogrn, operator.ogrn],
    [t.address, operator.legalAddress],
  ];
  const mail = (address: string, testID: string) => <ContactLink text={address} href={`mailto:${address}`} testID={testID} />;
  return (
    <Card style={styles.card} testID="legal-operator">
      <Text variant="sectionTitle" accessibilityRole="header">
        {t.title}
      </Text>
      <Text variant="bodyStrong" accessibilityLanguage="ru" selectable>
        {legalTypography(operator.fullName)}
      </Text>
      {facts.map(([label, value]) =>
        value ? (
          <View key={label} style={styles.fact}>
            <Text variant="small" color="textMuted">
              {label}
            </Text>
            <Text selectable>{legalTypography(value)}</Text>
          </View>
        ) : null,
      )}
      <View>
        <Text variant="small" color="textMuted">
          {t.privacyEmail}
        </Text>
        {mail(requestsEmail(operator), 'legal-requests-mail')}
      </View>
      <View>
        <Text variant="small" color="textMuted">
          {t.contacts}
        </Text>
        <View style={styles.contacts}>
          {mail(operator.email, 'legal-mail')}
          <ContactLink text={operator.phone} href={`tel:${operator.phone.replace(/[^+\d]/g, '')}`} testID="legal-phone" />
        </View>
      </View>
    </Card>
  );
}

function ContactLink({ text, href, testID }: { text: string; href: string; testID: string }) {
  const styles = useStyles();
  const { m } = useI18n();
  const { copied, copy } = useCopyFeedback();
  const announce = useEventAnnouncement();
  const open = async () => {
    try {
      await Linking.openURL(href);
    } catch {
      if (await copy(href, text)) announce(m.shell.contact.copied);
    }
  };
  return (
    <PressableScale accessibilityRole="link" accessibilityLabel={text} onPress={() => void open()} scaleTo={1} pressedStyle={styles.pressed} style={styles.link} testID={testID}>
      <Text color="accentSolid">{copied === null ? legalTypography(text) : m.shell.contact.copied}</Text>
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  fact: { gap: t.space.xxxs },
  contacts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: t.space.lg },
  link: { minHeight: t.sizes.minTouch, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
}));
