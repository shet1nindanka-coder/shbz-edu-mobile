import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { isApiError, isRateLimited, qk, useApi } from '@/api';
import { useDurationLock } from '@/components/retry-wait';
import { MAX_PASSWORD_LENGTH } from '@/domain/password-policy';
import { MAX_LOGIN_LENGTH, normalizeLoginInput } from '@/domain/text';
import { validateLoginInput } from '@/domain/account-validation';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import {
  Hint,
  IS_MOCK_BUILD,
  getDemoPersonas,
  subscribeLoginPrefill,
  takeLoginPrefill,
  usePreferences,
  useSession,
} from '@/providers';
import { isOnline, useIsOnline } from '@/services/network';
import { makeStyles, useTheme } from '@/theme';
import {
  Button,
  Card,
  Icon,
  ListRow,
  Logo,
  Notice,
  PasswordField,
  PressableScale,
  Screen,
  Segmented,
  Text,
  TextButton,
  TextField,
  useCopyFeedback,
  useEventAnnouncement,
} from '@/ui';

import { emptyFieldOf, keepsPassword, loginFailureOf, loginFailureText, loginWaitMinutes, type LoginFailure } from './login-error';
import { roleWord } from './role-word';

const LOCALE_OPTIONS = [
  { value: 'ru', label: 'RU' },
  { value: 'en', label: 'EN' },
] as const;

/** The school's contact as it was last read: no person's data, so it outlives a sign-out. */
let knownContact: string | null = null;

/**
 * `auth.login` (docs/spec/01-shell-auth.md §1.2, §3.1; 90-addendum-6 §7.2): login + password, nothing
 * else — no registration, no password recovery. The error line is rendered from its code (`login-error.ts`),
 * so it follows the language switch. An empty field is named and takes the cursor; so does the password after a refusal, which has
 * cleared it. What is typed next answers the refusal, and it goes; a lost connection goes when it is back. Its place stays, or «Войти»
 * would leave the finger. The form keeps the login, and the password only when the server did not answer. A rate-limit refusal disables the button until the wait is over or the login is changed (the client
 * cannot tell which bucket refused).
 */
export function LoginScreen() {
  const styles = useStyles();
  const api = useApi();
  const { locale, dict, m } = useI18n();
  const { preferences, localePending, setLocale } = usePreferences();
  const { signIn, notice, tokenNotRemoved, dismissNotice, dismissTokenNotice } = useSession();
  const navigation = useAppNavigation();

  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  // Kept as a code, not as text: the notice must follow the language switch above the form.
  const [failure, setFailure] = useState<LoginFailure | null>(null);
  // How high the last refusal stood: once it is gone, its place is kept.
  const [failureHeight, setFailureHeight] = useState(0);
  const online = useIsOnline();
  if (failure?.offline && online) setFailure(null);
  const [pending, setPending] = useState(false);
  // `pending` is the last render's value: a second submit in the same frame (return key + button) passes it.
  const inFlight = useRef(false);
  // A duration, not a deadline on the device clock: setting the clock back must not lengthen the lock.
  const lock = useDurationLock();
  const { start: startLock, clear: clearLock } = lock;
  const [demoOpen, setDemoOpen] = useState(false);
  const loginRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const waitSeconds = lock.seconds;
  const locked = lock.locked;

  const meta = useQuery({
    queryKey: qk('shell', 'getMeta'),
    queryFn: async () => {
      const read = await api.shell.getMeta();
      knownContact = read.loginHelpContact;
      return read;
    },
    staleTime: 5 * 60 * 1000,
  });
  // Read before, on this visit of the app: a sign-out drops every answer, and the contact came anew under his eye.
  const [contactBefore] = useState(knownContact);
  const helpContact = (meta.data?.loginHelpContact ?? contactBefore ?? '').trim();

  // A persona picked on the demo screen fills the form once.
  useEffect(() => {
    const apply = () => {
      const prefill = takeLoginPrefill();
      if (!prefill) return;
      setLogin(prefill.login);
      setPassword(prefill.password);
      setFailure(null);
      clearLock();
    };
    apply();
    return subscribeLoginPrefill(apply);
  }, [clearLock]);

  const changeLogin = (value: string) => {
    setLogin(value);
    setFailure(null);
    // Another login may not be limited: let the user try it right away.
    if (locked) clearLock();
  };
  const changePassword = (value: string) => {
    setPassword(value);
    // A wait goes on, whatever he types here: without its line the button would be grey for nothing.
    if (!locked) setFailure(null);
  };

  const submit = async () => {
    // A double tap must not burn rate-limit attempts.
    if (inFlight.current || pending || locked) return;
    const input = validateLoginInput(login, password);
    if (!input.ok) {
      const code = emptyFieldOf(normalizeLoginInput(login), password);
      setFailure({ code });
      (code === 'emptyPassword' ? passwordRef : loginRef).current?.focus();
      return;
    }
    inFlight.current = true;
    setPending(true);
    setFailure(null);
    dismissNotice();
    try {
      await signIn({ login: input.login, password: input.password });
      // The session change swaps the auth stack for the role's tree; nothing to do here.
    } catch (error) {
      const refusal: LoginFailure = { ...(isApiError(error) ? loginFailureOf(error) : { code: 'unknown' }), offline: !isOnline() };
      setFailure(refusal);
      if (!keepsPassword(refusal)) setPassword('');
      if (isRateLimited(error)) startLock(error.retryAfterSeconds);
      // It is typed anew: the cursor is there already. Of a wait there is nothing to type yet.
      else if (!keepsPassword(refusal)) passwordRef.current?.focus();
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  const personas = getDemoPersonas();
  const texts = { login: dict.login, field: m.shell.login, network: dict.connection.offlineAny, serverFailed: dict.connection.serverFailed };
  // A timed refusal says the wait once, in its own words, and counts down in them (the site's text, minutes
  // only); it goes away with the wait — or with the login it was about. Screen readers hear the text as it
  // came, not every minute of the countdown.
  const timed = failure?.code === 'rateLimited' && failure.minutes !== undefined;
  const shownFailure = timed && !locked ? null : failure;
  const error = shownFailure
    ? loginFailureText(timed ? { ...shownFailure, minutes: loginWaitMinutes(waitSeconds) } : shownFailure, locale, texts)
    : null;
  const errorAnnouncement = failure && timed ? loginFailureText(failure, locale, texts) : undefined;

  return (
    <Screen testID="login-screen" dock={false} contentContainerStyle={styles.page}>
      <View style={styles.block}>
        <Logo size={34} />
        <View style={styles.titles}>
          <Hint>
            <Text variant="body" color="textMuted">
              {dict.login.subtitle}
            </Text>
          </Hint>
        </View>

        {notice ? (
          <Notice
            tone="warning"
            // The only forced sign-out is an expired session; rendered from the dictionary, so it follows
            // the language switch (the stored text is in the language of the request that failed).
            text={dict.apiCommon.sessionExpired}
            onDismiss={dismissNotice}
            dismissLabel={m.shell.login.sessionNoticeDismiss}
            style={styles.notice}
            testID="login-session-notice"
          />
        ) : null}
        {tokenNotRemoved ? (
          <Notice
            tone="warning"
            text={m.shell.login.tokenNotRemoved}
            onDismiss={dismissTokenNotice}
            dismissLabel={m.shell.login.sessionNoticeDismiss}
            style={styles.notice}
            testID="login-token-notice"
          />
        ) : null}

        {/* The form sits on the page itself: the sign-in screen has one thing on it. */}
          <View style={styles.form}>
            <TextField
              ref={loginRef}
              size="lg"
              label={dict.login.loginLabel}
              // The site's placeholder «Логин или почта» is not shown — a field has one name (design doc §1a) —
              // so «или почта» is kept for the screen reader (93-sync-shell §2.10).
              accessibilityHint={dict.login.loginPlaceholder}
              value={login}
              onChangeText={changeLogin}
              keyboardType="email-address"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              autoComplete="username"
              textContentType="username"
              maxLength={MAX_LOGIN_LENGTH}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passwordRef.current?.focus()}
              testID="login-input"
            />
            <PasswordField
              ref={passwordRef}
              size="lg"
              label={dict.login.passwordLabel}
              value={password}
              onChangeText={changePassword}
              showLabel={dict.login.showPassword}
              hideLabel={dict.login.hidePassword}
              showAccessibilityLabel={dict.login.showPasswordAria}
              hideAccessibilityLabel={dict.login.hidePasswordAria}
              maxLength={MAX_PASSWORD_LENGTH}
              returnKeyType="go"
              onSubmitEditing={() => void submit()}
              testID="password-input"
            />
            {error ? (
              // The notice announces itself (live region on Android, `useAnnounce` on iOS); a counting one says
              // its first text only.
              <View onLayout={(event) => setFailureHeight(event.nativeEvent.layout.height)}>
                <Notice tone="error" text={error} announcement={errorAnnouncement} testID="login-error" />
              </View>
            ) : failureHeight > 0 ? (
              <View style={{ height: failureHeight }} testID="login-error-place" />
            ) : null}
            <Button
              label={pending ? dict.login.submitting : dict.login.submit}
              onPress={() => void submit()}
              size="lg"
              fullWidth
              loading={pending}
              disabled={locked}
              testID="login-submit"
            />
          </View>

        {/* Its place stands empty while it is being read: «Демо-аккаунты» and RU / EN went down from under the finger (Тимур). */}
        {helpContact ? <HelpContact contact={helpContact} /> : meta.isLoading ? <HelpRoom /> : null}

        {IS_MOCK_BUILD ? (
          <Card variant="soft" padded={false} style={styles.demo} testID="login-demo">
            <View style={styles.demoHeader}>
              <Text variant="smallBold">{m.shell.login.demoTitle}</Text>
              <TextButton
                label={demoOpen ? m.shell.login.demoHide : m.shell.login.demoShow}
                accessibilityLabel={demoOpen ? m.shell.login.demoHideAria : m.shell.login.demoShowAria}
                expanded={demoOpen}
                onPress={() => setDemoOpen((open) => !open)}
                testID="login-demo-toggle"
              />
            </View>
            {demoOpen ? (
              <>
                {personas.map((persona) => {
                  const who = persona.role ? roleWord({ name: persona.name, role: persona.role }, dict.roles, m.shell.settings.roleStudentFemale) : m.shell.login.demoNoAccount;
                  return (
                    <ListRow
                      key={persona.login}
                      title={persona.name || persona.login}
                      // The login goes into the form on a tap; the row only says who this is.
                      meta={who}
                      accessibilityLabel={`${persona.name || persona.login}, ${persona.login}, ${who}`}
                      chevron={false}
                      onPress={() => {
                        changeLogin(persona.login);
                        setPassword(persona.password);
                        // The list is long: folding it brings the filled form back into view.
                        setDemoOpen(false);
                      }}
                      testID={`login-demo-${persona.login}`}
                    />
                  );
                })}
                <ListRow title={m.shell.login.demoData} onPress={navigation.openDemoData} divider={false} testID="login-demo-data" />
              </>
            ) : null}
          </Card>
        ) : null}
        <View style={styles.locale}>
          <Segmented
            options={LOCALE_OPTIONS}
            value={localePending ?? preferences.locale}
            onChange={setLocale}
            disabled={localePending !== null}
            accessibilityLabel={m.shell.login.languageAria}
            testID="login-locale"
            style={styles.localeSwitch}
          />
        </View>
      </View>
    </Screen>
  );
}

/** As high as `HelpContact`, at any size of the OS font. */
function HelpRoom() {
  const styles = useStyles();
  const { m } = useI18n();
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.help, styles.room]} testID="login-help-room">
      <Text variant="small" align="center">
        {m.shell.login.help}
      </Text>
      <View style={styles.contact} />
    </View>
  );
}

/** Whom to write to when one cannot get in: a press copies the contact, which may be a nickname, a phone or an address. */
function HelpContact({ contact }: { contact: string }) {
  const theme = useTheme();
  const styles = useStyles();
  const { m } = useI18n();
  const t = m.shell.login;
  const announce = useEventAnnouncement();
  const { copied, copy } = useCopyFeedback();
  const done = copied !== null;
  return (
    <View style={styles.help}>
      <Text variant="small" color="textMuted" align="center">
        {t.help}
      </Text>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={done ? t.copied : contact}
        accessibilityHint={t.copyHint}
        onPress={async () => {
          if (await copy('contact', contact)) announce(t.copied);
        }}
        scaleTo={1}
        style={styles.contact}
        pressedStyle={styles.pressed}
        testID="login-help-contact"
      >
        <Text variant="smallStrong" color="textStrong" style={styles.contactText}>
          {done ? t.copied : contact}
        </Text>
        <Icon name={done ? 'check' : 'copy'} size={theme.sizes.icon.sm} color="textMuted" />
      </PressableScale>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  page: { paddingTop: t.space.xxl * 2, paddingHorizontal: t.space.xl },
  block: { width: '100%', maxWidth: 416, alignSelf: 'center', gap: t.space.lg },
  titles: { gap: t.space.xxs, marginTop: t.space.md },
  notice: {},
  form: { gap: t.space.lg },
  help: { alignItems: 'center' },
  room: { opacity: 0, pointerEvents: 'none' },
  contact: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space.sm, paddingHorizontal: t.space.md, maxWidth: '100%' },
  contactText: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  demo: {},
  demoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space.card,
    paddingVertical: t.space.md,
  },
  locale: { alignItems: 'center', marginTop: t.space.lg },
  localeSwitch: { alignSelf: 'center' },
}));
