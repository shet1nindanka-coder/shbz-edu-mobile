import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { failedActionText, isNetworkError, useApi } from '@/api';
import { LegalLinks } from '@/components/legal';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useSession } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, Checkbox, Logo, Notice, PressableScale, Screen, Text } from '@/ui';

import { LanguageSwitch } from './language-switch';

/**
 * `auth.terms` (100 §8.1, file C §2.2; the site's `/consent`): a teacher and the developer accept the rules of the platform once. The page stands instead
 * of the role's tree — without a dock, a bell and a profile —, after a sign-in, at a start and in the middle of work on a `403 legalRequired`; then the
 * tree is back where a sign-in leads (`SignInLanding`), and what `useKeptForm` holds with it.
 *
 * LEGAL TEXT: `dict.legal.gate`, whole and word for word, never a hint. The tick is off at the start and is his own: a link of the text opens the
 * document over the page and does not tick it, and back leads to the tick as it was. On a phone the text scrolls and the tick with its button stay in sight.
 *
 * «Выйти» asks nothing: nothing is typed here, and what has not been sent stays on the phone with its owner.
 */
export function TermsScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const { dict } = useI18n();
  const t = dict.legal.gate;
  const navigation = useAppNavigation();
  const { applyLegal, refreshUser, signOut } = useSession();
  const [ticked, setTicked] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const accept = useMutation({
    mutationFn: () => api.shell.acceptTerms(),
    onSuccess: applyLegal,
    onError: (error) => {
      // Only the answer may have been lost: then the server has the acceptance, and the page goes by itself.
      if (isNetworkError(error)) void refreshUser();
    },
  });

  const leave = () => {
    if (leaving) return;
    setLeaving(true);
    void signOut();
  };

  const answer = (
    <View style={styles.answer}>
      <View style={styles.tickRow}>
        {/* The words tick as well; for a screen reader the box with the whole sentence is the control, and the link stands beside it. */}
        <Checkbox checked={ticked} onChange={setTicked} accessibilityLabel={`${t.acceptTerms} ${t.termsLink} ${t.pledge}`} testID="terms-tick" />
        <PressableScale accessible={false} focusable={false} tabIndex={-1} scaleTo={1} onPress={() => setTicked(!ticked)} style={styles.tickText} testID="terms-tick-text">
          <Text>
            {`${t.acceptTerms} `}
            <Text color="accentSolid" accessibilityRole="link" onPress={() => navigation.open({ screen: 'legal.document', slug: 'terms' })} testID="terms-link">
              {t.termsLink}
            </Text>
            {` ${t.pledge}`}
          </Text>
        </PressableScale>
      </View>
      {accept.isError ? <Notice tone="error" text={failedActionText(accept.error, t.failed)} testID="terms-error" /> : null}
      <Button
        label={accept.isPending ? t.submitting : t.submit}
        size="lg"
        fullWidth
        loading={accept.isPending}
        disabled={!ticked || leaving}
        onPress={() => accept.mutate()}
        testID="terms-submit"
      />
    </View>
  );

  return (
    <Screen testID="terms-screen" dock={false} maxWidth={COLUMN + 2 * theme.space.gutter} contentContainerStyle={styles.page} footer={theme.tablet ? undefined : answer}>
      <Logo size={34} />
      <Text variant="loginTitle" accessibilityRole="header">
        {t.title}
      </Text>
      <Card style={styles.rules}>
        <Text variant="bodyStrong">{t.lead}</Text>
        {t.points.map((point) => (
          <View key={point} style={styles.point}>
            <Text color="textMuted" aria-hidden accessibilityElementsHidden importantForAccessibility="no">
              •
            </Text>
            <Text style={styles.pointText}>{point}</Text>
          </View>
        ))}
        <Text variant="small" color="textMuted">
          {`${t.policyNote} `}
          <Text variant="small" color="accentSolid" accessibilityRole="link" onPress={() => navigation.open({ screen: 'legal.document', slug: 'privacy' })} testID="terms-privacy-link">
            {dict.legal.footer.privacy}
          </Text>
          .
        </Text>
      </Card>
      {theme.tablet ? answer : null}
      <Button label={t.logout} variant="outline" leftIcon="logout" loading={leaving} disabled={accept.isPending} onPress={leave} style={styles.leave} testID="terms-logout" />
      <LanguageSwitch testID="terms-locale" />
      <LegalLinks />
    </Screen>
  );
}

/** One column on a tablet too, as the sign-in: this page is one question (100 §8.1, an exception of «never half empty»). */
const COLUMN = 520;

const useStyles = makeStyles((t) => ({
  page: { paddingTop: t.tablet ? t.space.xxl : t.space.md, gap: t.space.lg },
  rules: { gap: t.space.md },
  point: { flexDirection: 'row', gap: t.space.xs },
  pointText: { flex: 1, minWidth: 0 },
  answer: { gap: t.space.md },
  tickRow: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.md },
  tickText: { flex: 1, minWidth: 0 },
  leave: { alignSelf: 'center' },
}));
