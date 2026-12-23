import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { isApiError, isRateLimited, useApi } from '@/api';
import { useDurationLock, useWaitText } from '@/components/retry-wait';
import { validatePasswordChangeInput } from '@/domain/account-validation';
import { MAX_PASSWORD_LENGTH, passwordProblemText } from '@/domain/password-policy';
import { useI18n } from '@/i18n';
import { Hint, useCurrentUser, useSession } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Notice, SectionCaption, Text, TextField } from '@/ui';

type Result = { tone: 'success' | 'error'; text: string } | null;

/**
 * "Change password" (docs/spec/01-shell-auth.md §1.5 item 5, §3.4; 90-addendum-6 §7.2). The three fields
 * are checked in the server's order before the request (shape → mismatch → strength), so a typo does not
 * burn one of the five attempts per 15 minutes. On success every other device is signed out and this one
 * continues on the rotated token. A rate-limit refusal keeps the fields and disables the button for
 * `retryAfterSeconds`.
 *
 * `weak` — the person has just signed in with a password made from his name or login: the block starts with the request
 * to change it (95-sync-shell §2.3).
 */
export function PasswordSection({ weak = false }: { weak?: boolean }) {
  const styles = useStyles();
  const api = useApi();
  const { dict, m } = useI18n();
  const waitText = useWaitText();
  const t = dict.settings;
  const user = useCurrentUser();
  const { applyRotatedToken } = useSession();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [result, setResult] = useState<Result>(() => (weak ? { tone: 'error', text: t.notices.passwordWeak } : null));
  // A duration, not a deadline on the device clock: setting the clock back must not lengthen the lock.
  const lock = useDurationLock();
  const waitSeconds = lock.seconds;
  const locked = lock.locked;

  // Set before the request and cleared when it settles: `isPending` read in a handler is the last render's
  // value, so a second submit (return key + button) in the same frame would pass it.
  const inFlight = useRef(false);
  const change = useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string; confirmPassword: string }) =>
      api.shell.changePassword(input),
    onSuccess: async ({ token }) => {
      await applyRotatedToken(token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setResult({ tone: 'success', text: t.notices.passwordUpdated });
    },
    onError: (error) => {
      // The fields are kept: the user corrects one of them instead of typing all three again.
      setResult({ tone: 'error', text: isApiError(error) ? error.message : m.common.errors.generic });
      if (isRateLimited(error)) lock.start(error.retryAfterSeconds);
    },
    onSettled: () => {
      inFlight.current = false;
    },
  });

  const submit = () => {
    if (inFlight.current || change.isPending || locked) return;
    const input = { currentPassword, newPassword, confirmPassword };
    const checked = validatePasswordChangeInput({ ...input, owner: { name: user.name, login: user.email } });
    if (!checked.ok) {
      const text =
        checked.error === 'mismatch'
          ? t.notices.passwordMismatch
          : // The specific problem when the new password itself is the reason, else the site's combined text.
            checked.passwordProblem && currentPassword
            ? passwordProblemText(checked.passwordProblem, dict.passwordPolicy)
            : t.notices.passwordInvalid;
      setResult({ tone: 'error', text });
      return;
    }
    setResult(null);
    inFlight.current = true;
    change.mutate(input);
  };

  return (
    // A plain block under its caption: the account sheet is already the card (a soft panel on its glass
    // would not show, leaving the fields indented in nothing).
    <View style={styles.section}>
      <SectionCaption style={styles.caption}>{t.changePassword}</SectionCaption>
      <View style={styles.form}>
        {result ? (
          // The notice announces itself (also the success, which a VoiceOver user must hear: iOS has no live
          // regions); the countdown under it must not be spoken at every tick.
          <View>
            <Notice tone={result.tone} text={result.text} announcement={result.text} testID="settings-password-notice" />
            {locked ? (
              <Text variant="caption" color="textMuted" style={styles.wait} testID="settings-password-wait">
                {waitText.retryIn(waitSeconds)}
              </Text>
            ) : null}
          </View>
        ) : null}
        <TextField
          label={t.currentPassword}
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="current-password"
          textContentType="password"
          maxLength={MAX_PASSWORD_LENGTH}
          testID="settings-current-password"
        />
        <TextField
          label={t.newPassword}
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="new-password"
          textContentType="newPassword"
          maxLength={MAX_PASSWORD_LENGTH}
          testID="settings-new-password"
        />
        <TextField
          label={t.repeatPassword}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          spellCheck={false}
          autoComplete="new-password"
          textContentType="newPassword"
          maxLength={MAX_PASSWORD_LENGTH}
          returnKeyType="done"
          onSubmitEditing={submit}
          testID="settings-repeat-password"
        />
        <View style={styles.actions}>
          <Button
            label={change.isPending ? m.common.states.saving : t.updatePassword}
            onPress={submit}
            loading={change.isPending}
            disabled={locked}
            style={styles.button}
            testID="settings-update-password"
          />
          <Hint>
            <Text variant="hint" style={styles.hint}>
              {t.passwordHint}
            </Text>
          </Hint>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space.sm },
  // Level with the field labels: there is no card edge for the caption's inset to follow.
  caption: { paddingHorizontal: 0 },
  form: { gap: t.space.field },
  wait: { marginTop: t.space.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.md },
  button: { alignSelf: 'flex-start' },
  hint: { flexShrink: 1 },
}));
