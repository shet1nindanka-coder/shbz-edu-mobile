import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { isApiError, isRateLimited, useApi } from '@/api';
import { useDurationLock } from '@/components/retry-wait';
import { normalizeUserName } from '@/domain/account-validation';
import { MAX_USER_NAME_LENGTH } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { Hint, useCurrentUser, useSession } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, CopyRow, Notice, SectionCaption, Text, TextField } from '@/ui';

type Result = { tone: 'success' | 'error'; text: string } | null;

/**
 * "Personal information" (docs/spec/01-shell-auth.md §1.5 item 4, §3.3): the display name can be
 * changed; the login is read-only and copies on tap. The name is validated like the server does
 * (one line, 1..120 characters) before anything is sent; that a student took a teacher's name only the
 * server can tell. After too many changes the button waits out `retryAfterSeconds` — the notice names the
 * ten minutes, so there is no countdown next to it (95-sync-shell §2.4).
 */
export function ProfileSection() {
  const styles = useStyles();
  const api = useApi();
  const { dict, m } = useI18n();
  const t = dict.settings;
  const user = useCurrentUser();
  const { applyUser } = useSession();
  const [name, setName] = useState(user.name);
  const [result, setResult] = useState<Result>(null);
  // A duration, not a deadline on the device clock: setting the clock back must not lengthen the lock.
  const lock = useDurationLock();

  // Set before the request and cleared when it settles: `isPending` read in a handler is the last render's
  // value, so a second submit (return key + button) in the same frame would pass it.
  const inFlight = useRef(false);
  const save = useMutation({
    mutationFn: (value: string) => api.shell.updateProfile({ name: value }),
    onSuccess: ({ user: updated }) => {
      applyUser(updated);
      setName(updated.name);
      setResult({ tone: 'success', text: t.notices.infoUpdated });
    },
    onError: (error) => {
      setResult({ tone: 'error', text: isApiError(error) ? error.message : m.common.errors.generic });
      if (isRateLimited(error)) lock.start(error.retryAfterSeconds);
    },
    onSettled: () => {
      inFlight.current = false;
    },
  });

  const submit = () => {
    if (inFlight.current || lock.locked) return;
    const normalized = normalizeUserName(name);
    if (normalized === null) {
      setResult({ tone: 'error', text: t.notices.infoInvalid });
      return;
    }
    setResult(null);
    inFlight.current = true;
    save.mutate(normalized);
  };

  const copy = dict.topics.widgets.copy;

  return (
    // A plain block under its caption: the account sheet is already the card (a soft panel on its glass
    // would not show, leaving the fields indented in nothing).
    <View style={styles.section}>
      <SectionCaption style={styles.caption}>{t.personalInfo}</SectionCaption>
      <View style={styles.form}>
        {result ? (
          <View accessibilityLiveRegion="polite">
            <Notice tone={result.tone} text={result.text} testID="settings-profile-notice" />
          </View>
        ) : null}
        <TextField
          label={t.name}
          value={name}
          onChangeText={setName}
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
          label={t.loginLabel}
          value={user.email}
          copiedLabel={copy.copied}
          copiedAnnouncement={format(copy.copiedAria, { label: t.loginCopyLabel })}
          hint={copy.title}
          testID="settings-login"
        />
        <View style={styles.actions}>
          {/* The sheet's one primary action is the password's: the name is an ordinary save. */}
          <Button
            label={save.isPending ? m.common.states.saving : dict.common.save}
            variant="outline"
            onPress={submit}
            loading={save.isPending}
            disabled={lock.locked}
            style={styles.button}
            testID="settings-save-name"
          />
          <Hint>
            <Text variant="hint" style={styles.hint}>
              {t.nameHint}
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
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.md },
  button: { alignSelf: 'flex-start' },
  hint: { flexShrink: 1 },
}));
