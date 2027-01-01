import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { RECOMMENDATION_NOTICE } from '@/lib/legal/documents/recommendations';
import { OPERATOR } from '@/lib/legal/operator';
import { useAppNavigation } from '@/navigation';
import { makeStyles } from '@/theme';
import { PressableScale, Text } from '@/ui';

/** The year of the notice «© 2026»: the clock of the device is enough for it. */
const thisYear = () => new Date().getFullYear();

/**
 * Who runs the platform, and its documents (site `components/legal-footer.tsx`): last in the column of the sign-in and of the rules of the platform —
 * the operator has to be named and the policy reachable where personal data are asked for. The phrase about the recommendations is prescribed word for
 * word and in Russian, in the English interface too. The documents open over the form: what was typed stays.
 *
 * `short` — under the rules of the platform, whose text has links to the policy and to the rules in it already: ©, «Документы» and the phrase.
 */
export function LegalLinks({ short = false }: { short?: boolean }) {
  const styles = useStyles();
  const { dict } = useI18n();
  const navigation = useAppNavigation();
  const t = dict.legal.footer;
  const link = (label: string, open: () => void, testID: string, language?: 'ru') => (
    <PressableScale key={testID} accessibilityRole="link" accessibilityLabel={label} onPress={open} scaleTo={1} pressedStyle={styles.pressed} style={styles.link} testID={testID}>
      <Text variant="caption" color="textMuted" align="center" accessibilityLanguage={language} style={styles.underlined}>
        {label}
      </Text>
    </PressableScale>
  );
  return (
    <View style={styles.links} testID="legal-links">
      <Text variant="caption" color="textMuted" align="center" accessibilityLanguage="ru">
        {`© ${thisYear()} ${OPERATOR.shortName}`}
      </Text>
      {short ? null : link(t.privacy, () => navigation.open({ screen: 'legal.document', slug: 'privacy' }), 'legal-link-privacy')}
      {short ? null : link(t.terms, () => navigation.open({ screen: 'legal.document', slug: 'terms' }), 'legal-link-terms')}
      {link(t.documents, () => navigation.open({ screen: 'legal.index' }), 'legal-link-documents')}
      {link(RECOMMENDATION_NOTICE, () => navigation.open({ screen: 'legal.document', slug: 'recommendations' }), 'legal-link-recommendations', 'ru')}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  links: { alignItems: 'center' },
  // Each is a target of its own under the finger, not a word in a line.
  link: { minHeight: t.sizes.minTouch, justifyContent: 'center', paddingHorizontal: t.space.sm },
  underlined: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
}));
