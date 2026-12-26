import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';

import { failedActionText, isRateLimited, useApi } from '@/api';
import { useDurationLock, useWaitText } from '@/components/retry-wait';
import { keepEnd } from '@/domain/keep-together';
import { MAX_PASSWORD_LENGTH, passwordProblemText } from '@/domain/password-policy';
import { useI18n } from '@/i18n';
import { Hint, useCurrentUser, useSession } from '@/providers';
import { isOnline } from '@/services/network';
import { makeStyles } from '@/theme';
import { Button, Notice, PasswordField, Text, type PasswordFieldProps } from '@/ui';

import { passwordFormProblem, type PasswordFormField, type PasswordFormProblem } from './password-problem';

/** `field` — the one it is about, when nothing has been sent. */
type Result = { tone: 'success' | 'error'; text: string; field?: PasswordFormField } | null;

export type PasswordSectionProps = {
  /**
   * The person has just signed in with a password made from his name or login: the block starts with the request to change it
   * (95-sync-shell §2.3).
   */
  weak?: boolean;
  /**
   * An answer has come over the button: the owner of the scroller brings the end of the form into sight, or `field` — the one that
   * the answer is about, with the cursor in it — and as much under it as fits.
   */
  onAnswer?: (field: TextInputInstance | null) => void;
};

/**
 * "Change password" (docs/spec/01-shell-auth.md §1.5 item 5, §3.4; 90-addendum-6 §7.2). The three fields
 * are checked before the request, so a typo does not burn one of the five attempts per 15 minutes: the first thing that is wrong is
 * said, in the order of the fields (`passwordFormProblem`), and its field takes the cursor. On success every other device is signed out and this one
 * continues on the rotated token. A rate-limit refusal keeps the fields and disables the button for
 * `retryAfterSeconds`.
 *
 * The rules stand under the new password from the start, and every field has an eye. The answer stands over the button, not over
 * the three fields: there it pushed the button off a small phone (Тимур); it goes as soon as he types again. Its place stays: the sheet is
 * scrolled to its end by then, and a form that got shorter pulled the field down from under his finger.
 *
 * Without a connection nothing has been changed, and it says so. With one, and no answer, it cannot know: the password may be the new
 * one by now, and who types the old one at the next sign-in must have read that.
 */
export function PasswordSection({ weak = false, onAnswer }: PasswordSectionProps) {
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
  const [result, setResult] = useState<Result>(null);
  // How high the last answer stood: once it is gone, its place is kept.
  const [answerHeight, setAnswerHeight] = useState(0);
  // The request to change a weak password is met once: the answer that said so goes with the next letter, the request does not come back.
  const [changed, setChanged] = useState(false);
  // A duration, not a deadline on the device clock: setting the clock back must not lengthen the lock.
  const lock = useDurationLock();
  const waitSeconds = lock.seconds;
  const locked = lock.locked;

  const currentRef = useRef<TextInputInstance>(null);
  const newRef = useRef<TextInputInstance>(null);
  const repeatRef = useRef<TextInputInstance>(null);

  // After the commit that has drawn it, or the end of the form is still where it was.
  const answered = useRef<(field: PasswordFormField | undefined) => void>(() => undefined);
  useEffect(() => {
    answered.current = (field) => onAnswer?.(field ? { current: currentRef, new: newRef, repeat: repeatRef }[field].current : null);
  });
  useEffect(() => {
    if (result === null) return;
    const frame = requestAnimationFrame(() => answered.current(result.field));
    return () => cancelAnimationFrame(frame);
  }, [result]);

  // Set before the request and cleared when it settles: `isPending` read in a handler is the last render's
  // value, so a second submit (return key + button) in the same frame would pass it.
  const inFlight = useRef(false);
  // The request has left the phone, for all we know.
  const sent = useRef(false);
  const change = useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string; confirmPassword: string }) =>
      api.shell.changePassword(input),
    onSuccess: async ({ token }) => {
      await applyRotatedToken(token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setChanged(true);
      setResult({ tone: 'success', text: t.notices.passwordUpdated });
    },
    onError: (error) => {
      // The fields are kept: the user corrects one of them instead of typing all three again.
      setResult({ tone: 'error', text: failedActionText(error, sent.current ? m.shell.settings.passwordUnknown : m.shell.settings.passwordNotChanged) });
      if (isRateLimited(error)) lock.start(error.retryAfterSeconds);
    },
    onSettled: () => {
      inFlight.current = false;
    },
  });

  const problemText = ({ reason }: PasswordFormProblem): string => {
    switch (reason) {
      case 'currentEmpty':
        return m.shell.settings.passwordCurrentEmpty;
      case 'fromName':
        return m.shell.settings.passwordFromName;
      case 'repeatEmpty':
        return m.shell.settings.passwordRepeatEmpty;
      case 'mismatch':
        return t.notices.passwordMismatch;
      default:
        return passwordProblemText(reason, dict.passwordPolicy);
    }
  };

  const submit = () => {
    if (inFlight.current || change.isPending || locked) return;
    const input = { currentPassword, newPassword, confirmPassword };
    const problem = passwordFormProblem(input, { name: user.name, login: user.email });
    if (problem) {
      setResult({ tone: 'error', text: problemText(problem), field: problem.field });
      ({ current: currentRef, new: newRef, repeat: repeatRef })[problem.field].current?.focus();
      return;
    }
    setResult(null);
    inFlight.current = true;
    sent.current = isOnline();
    change.mutate(input);
  };

  // What he types answers the last refusal. A wait goes on, whatever he types: without its line the button would be grey for nothing.
  const typed = (change: (value: string) => void) => (value: string) => {
    change(value);
    if (!locked) setResult(null);
  };
  const field = (label: string): PasswordFieldProps => ({
    label,
    showLabel: dict.login.showPassword,
    hideLabel: dict.login.hidePassword,
    // Three eyes one under another: each says whose it is.
    showAccessibilityLabel: `${dict.login.showPassword}: ${label}`,
    hideAccessibilityLabel: `${dict.login.hidePassword}: ${label}`,
    spellCheck: false,
    maxLength: MAX_PASSWORD_LENGTH,
  });

  return (
    // A plain block without a caption: «Текущий пароль» and «Обновить пароль» say what it is.
    <View accessibilityLabel={t.changePassword} style={styles.form}>
      {weak && !changed ? (
        <Notice tone="error" text={t.notices.passwordWeak} announcement={t.notices.passwordWeak} testID="settings-password-weak" />
      ) : null}
      <PasswordField
        ref={currentRef}
        {...field(t.currentPassword)}
        value={currentPassword}
        onChangeText={typed(setCurrentPassword)}
        testID="settings-current-password"
      />
      <PasswordField
        ref={newRef}
        {...field(t.newPassword)}
        value={newPassword}
        onChangeText={typed(setNewPassword)}
        autoComplete="new-password"
        textContentType="newPassword"
        // «слов» does not go down alone on a small phone.
        helper={keepEnd(m.shell.settings.passwordRules)}
        accessibilityHint={m.shell.settings.passwordRules}
        testID="settings-new-password"
      />
      <PasswordField
        ref={repeatRef}
        {...field(t.repeatPassword)}
        value={confirmPassword}
        onChangeText={typed(setConfirmPassword)}
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        onSubmitEditing={submit}
        testID="settings-repeat-password"
      />
      {result ? (
        // The notice announces itself (also the success, which a VoiceOver user must hear: iOS has no live
        // regions); the countdown under it must not be spoken at every tick.
        <View onLayout={(event) => setAnswerHeight(event.nativeEvent.layout.height)}>
          <Notice tone={result.tone} text={result.text} announcement={result.text} testID="settings-password-notice" />
          {locked ? (
            <Text variant="caption" color="textMuted" style={styles.wait} testID="settings-password-wait">
              {waitText.retryIn(waitSeconds)}
            </Text>
          ) : null}
        </View>
      ) : answerHeight > 0 ? (
        <View style={{ height: answerHeight }} testID="settings-password-notice-place" />
      ) : null}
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
  );
}

const useStyles = makeStyles((t) => ({
  form: { gap: t.space.field },
  wait: { marginTop: t.space.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.md },
  button: { alignSelf: 'flex-start' },
  hint: { flexShrink: 1 },
}));
