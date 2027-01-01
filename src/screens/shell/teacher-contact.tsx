import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, Icon, ListRow, PressableScale, Text, useCopyFeedback, useEventAnnouncement } from '@/ui';

/** The school's contact as it was last read: no person's data, so it outlives a sign-out. */
let knownContact: string | null = null;

/** What was copied is read, not only noticed: the word about it went in a second, and the press seemed to have done nothing (Вера, round 10). */
const COPIED_MS = 4000;

/** Rarely changed: the settings of the school. */
const CONTACT_STALE_MS = 5 * 60 * 1000;

export type TeacherContactProps = {
  /**
   * `signIn` — two centred lines under the form of the sign-in. `row` — a row of a `ListCard`: «Контакт учителя», the contact under it.
   * `button` — an outline button on a page that has nothing else to press, the contact under it. After a press the line of the contact says
   * that it was copied.
   */
  variant: 'signIn' | 'row' | 'button';
  /** Horizontal padding of the `row` (`ListRow`). */
  inset?: number;
};

/**
 * Whom a student writes to when he cannot go on: the contact the school has set (`loginHelpContact`). It was on the page of the sign-in
 * alone, and who was signed in had to sign out to find it (Марк, round 8). It reads the contact itself; a press copies it — a nickname, a
 * phone or an address, the app does not know which, and so it promises to copy it, not to write: «Написать учителю» was pressed for a letter, and
 * nobody had seen that a nickname was copied. A school without a contact has nothing here. While it is being read its place stands
 * empty: «Демо-аккаунты» and RU / EN went down from under the finger (Тимур).
 */
export function TeacherContact({ variant, inset }: TeacherContactProps) {
  const theme = useTheme();
  const styles = useStyles();
  const api = useApi();
  const { m } = useI18n();
  const t = m.shell.contact;
  const announce = useEventAnnouncement();
  const { copied, copy } = useCopyFeedback(variant === 'signIn' ? undefined : COPIED_MS);
  const done = copied !== null;
  const meta = useQuery({
    queryKey: qk('shell', 'getMeta'),
    queryFn: async () => {
      const read = await api.shell.getMeta();
      knownContact = read.loginHelpContact;
      return read;
    },
    staleTime: CONTACT_STALE_MS,
  });
  // Read before, on this visit of the app: a sign-out drops every answer, and the contact came anew under his eye.
  const [before] = useState(knownContact);
  const contact = (meta.data?.loginHelpContact ?? before ?? '').trim();
  if (contact === '' && !meta.isLoading) return null;

  const copiedText = format(t.copiedContact, { contact });
  const press = async () => {
    if (await copy('contact', contact)) announce(variant === 'signIn' ? t.copied : copiedText);
  };
  const glyph = <Icon name={done ? 'check' : 'copy'} size={theme.sizes.icon.sm} color="textMuted" />;
  // Under the name of the row and of the button, and spoken with it: the contact itself is what one has come for.
  const line = done ? copiedText : contact;
  const spoken = (name: string) => (done ? copiedText : `${name}: ${contact}`);

  const reading = contact === '';
  const shown = (() => {
    switch (variant) {
      case 'row':
        return (
          <ListRow
            left={<Icon name="message" size={theme.sizes.icon.md} color="label" />}
            title={t.title}
            subtitle={reading ? '\u00a0' : line}
            right={glyph}
            inset={inset}
            disabled={reading}
            onPress={() => void press()}
            accessibilityLabel={spoken(t.title)}
            accessibilityHint={t.copyHint}
            testID="teacher-contact"
          />
        );
      case 'button':
        return (
          <View style={styles.button}>
            <Button
              label={t.copy}
              variant="outline"
              leftIcon={done ? 'check' : 'copy'}
              disabled={reading}
              onPress={press}
              accessibilityLabel={spoken(t.copy)}
              testID="teacher-contact"
            />
            {/* Said with the button. */}
            <Text variant="small" color={done ? 'label' : 'textMuted'} accessibilityElementsHidden importantForAccessibility="no" aria-hidden testID="teacher-contact-line">
              {reading ? '\u00a0' : line}
            </Text>
          </View>
        );
      default:
        return (
          <View style={styles.help}>
            <Text variant="small" color="textMuted" align="center">
              {t.signInHelp}
            </Text>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={done ? t.copied : contact}
              accessibilityHint={t.copyHint}
              disabled={reading}
              onPress={press}
              scaleTo={1}
              style={styles.contact}
              pressedStyle={styles.pressed}
              testID="login-help-contact"
            >
              <Text variant="smallStrong" color="textStrong" style={styles.contactText}>
                {done ? t.copied : contact}
              </Text>
              {glyph}
            </PressableScale>
          </View>
        );
    }
  })();
  if (!reading) return shown;
  return (
    // As high as what will stand here, at any size of the OS font.
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.room} testID={variant === 'signIn' ? 'login-help-room' : 'teacher-contact-room'}>
      {shown}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  help: { alignItems: 'center' },
  button: { alignItems: 'flex-start', gap: t.space.xs, maxWidth: '100%' },
  room: { opacity: 0, pointerEvents: 'none' },
  contact: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space.sm, paddingHorizontal: t.space.md, maxWidth: '100%' },
  contactText: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
}));
