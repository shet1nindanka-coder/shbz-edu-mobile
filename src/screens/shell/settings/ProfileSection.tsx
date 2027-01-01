import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { failedActionText, isNetworkError, isRateLimited, useApi } from '@/api';
import { useDurationLock } from '@/components/retry-wait';
import { normalizeUserName } from '@/domain/account-validation';
import { MAX_USER_NAME_LENGTH } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { Hint, useCurrentUser, useSession } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Button, CopyRow, Icon, Text, TextField, useEventAnnouncement, useStatusAnnouncement } from '@/ui';

/** What came of the last press; `error` — the text of it. */
type Result = { saved: true } | { saved: false; error: string } | null;

/**
 * "Personal information" (docs/spec/01-shell-auth.md §1.5 item 4, §3.3): the display name can be
 * changed; the login is read-only and copies on tap. The name is validated like the server does
 * (one line, 1..120 characters) before anything is sent; that a student took a teacher's name only the
 * server can tell. After too many changes the button waits out `retryAfterSeconds` — the notice names the
 * ten minutes, so there is no countdown next to it (95-sync-shell §2.4).
 *
 * The answer stands beside the button until the next letter: over the field it pushed both down under the finger, and under the button
 * it raised the sheet. A name that is his already is saved, and nothing is sent. A failure says what has not been done; the typed name
 * stays.
 */
export function ProfileSection() {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const { dict, m } = useI18n();
  const t = dict.settings;
  const user = useCurrentUser();
  const { applyUser, refreshUser } = useSession();
  const announce = useEventAnnouncement();
  const [name, setName] = useState(user.name);
  const [result, setResult] = useState<Result>(null);
  // A duration, not a deadline on the device clock: setting the clock back must not lengthen the lock.
  const lock = useDurationLock();

  useStatusAnnouncement(result?.saved === false ? result.error : null);

  // Set before the request and cleared when it settles: `isPending` read in a handler is the last render's
  // value, so a second submit (return key + button) in the same frame would pass it.
  const inFlight = useRef(false);
  const save = useMutation({
    mutationFn: (value: string) => api.shell.updateProfile({ name: value }),
    onSuccess: ({ user: updated }) => {
      applyUser(updated);
      saved(updated.name);
    },
    onError: (error) => {
      setResult({ saved: false, error: failedActionText(error, m.shell.settings.nameNotSaved) });
      if (isRateLimited(error)) lock.start(error.retryAfterSeconds);
      // Only the answer may have been lost.
      if (isNetworkError(error)) void refreshUser();
    },
    onSettled: () => {
      inFlight.current = false;
    },
  });

  const saved = (value: string) => {
    setName(value);
    setResult({ saved: true });
    announce(m.shell.settings.nameSaved);
  };

  const submit = () => {
    if (inFlight.current || lock.locked) return;
    const normalized = normalizeUserName(name);
    if (normalized === null) {
      // The field holds no more letters than a name may have: it is empty.
      setResult({ saved: false, error: m.shell.settings.nameEmpty });
      return;
    }
    if (normalized === user.name) {
      saved(normalized);
      return;
    }
    setResult(null);
    inFlight.current = true;
    save.mutate(normalized);
  };

  const copy = dict.topics.widgets.copy;

  return (
    // A plain block: the account sheet is already the card (a soft panel on its glass would not show, leaving the fields
    // indented in nothing), and its title «Имя и пароль» names both forms.
    <View accessibilityLabel={t.personalInfo} style={styles.form}>
      <TextField
        label={t.name}
        value={name}
        onChangeText={(value) => {
          setName(value);
          // A wait goes on, whatever he types: without its line the button would be grey for nothing.
          if (!lock.locked) setResult(null);
        }}
        maxLength={MAX_USER_NAME_LENGTH}
        autoComplete="name"
        textContentType="name"
        returnKeyType="done"
        onSubmitEditing={submit}
        testID="settings-name"
      />
      <CopyRow
        // Not a field: its soft fill is the sheet's own glass and would only indent the text in nothing.
        variant="plain"
        label={m.shell.settings.login}
        value={user.email}
        copiedLabel={copy.copied}
        copiedAnnouncement={format(copy.copiedAria, { label: t.loginCopyLabel })}
        hint={copy.title}
        testID="settings-login"
      />
      <View style={styles.actions}>
        {/* The sheet's one primary action is the password's: the name is an ordinary save, and says what it saves — «Сохранено» stood
            over the typed passwords, and the sheet was closed with them (Тимур). */}
        <Button
          label={save.isPending ? m.common.states.saving : m.shell.settings.saveName}
          variant="outline"
          onPress={submit}
          loading={save.isPending}
          disabled={lock.locked}
          style={styles.button}
          testID="settings-save-name"
        />
        {result ? (
          result.saved ? (
            <View style={styles.saved} testID="settings-name-saved">
              <Icon name="check" size={theme.sizes.icon.sm} color="greenText" />
              <Text variant="small" color="label">
                {m.shell.settings.nameSaved}
              </Text>
            </View>
          ) : (
            <Text variant="smallMedium" color="redText" accessibilityRole="alert" style={styles.failed} testID="settings-profile-notice">
              {result.error}
            </Text>
          )
        ) : (
          <Hint>
            <Text variant="hint" style={styles.hint}>
              {t.nameHint}
            </Text>
          </Hint>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  form: { gap: t.space.field },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.md },
  button: { alignSelf: 'flex-start' },
  // The rest of the row, and a long refusal of the server goes on under itself.
  failed: { flex: 1, minWidth: 0 },
  saved: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  hint: { flexShrink: 1 },
}));
