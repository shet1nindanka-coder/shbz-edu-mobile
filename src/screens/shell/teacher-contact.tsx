import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, Icon, ListRow, PressableScale, Text, useCopyFeedback, useEventAnnouncement } from '@/ui';

/** The school's contact as it was last read: no person's data, so it outlives a sign-out. */
let knownContact: string | null = null;

/** Rarely changed: the settings of the school. */
const CONTACT_STALE_MS = 5 * 60 * 1000;

export type TeacherContactProps = {
  /**
   * `signIn` — two centred lines under the form of the sign-in. `row` — a row of a `ListCard`: «Написать учителю», the contact under it.
   * `button` — an outline button on a page that has nothing else to press; after the press it names what was copied.
   */
  variant: 'signIn' | 'row' | 'button';
  /** Horizontal padding of the `row` (`ListRow`). */
  inset?: number;
};

/**
 * Whom a student writes to when he cannot go on: the contact the school has set (`loginHelpContact`). It was on the page of the sign-in
 * alone, and who was signed in had to sign out to find it (Марк, round 8). It reads the contact itself; a press copies it — a nickname, a
 * phone or an address, the app does not know which. A school without a contact has nothing here. While it is being read its place stands
 * empty: «Демо-аккаунты» and RU / EN went down from under the finger (Тимур).
 */
export function TeacherContact({ variant, inset }: TeacherContactProps) {
  const theme = useTheme();
  const styles = useStyles();
  const api = useApi();
  const { m } = useI18n();
  const t = m.shell.contact;
  const announce = useEventAnnouncement();
  const { copied, copy } = useCopyFeedback();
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

  const press = async () => {
    if (await copy('contact', contact)) announce(t.copied);
  };
  const glyph = <Icon name={done ? 'check' : 'copy'} size={theme.sizes.icon.sm} color="textMuted" />;
  // What is spoken of the row and of the button: the contact itself is what one has come for.
  const label = done ? t.copied : `${t.write}: ${contact}`;

  const reading = contact === '';
  const shown = (() => {
    switch (variant) {
      case 'row':
        return (
          <ListRow
            left={<Icon name="message" size={theme.sizes.icon.md} color="label" />}
            title={t.write}
            subtitle={reading ? '\u00a0' : done ? t.copied : contact}
            right={glyph}
            inset={inset}
            disabled={reading}
            onPress={() => void press()}
            accessibilityLabel={label}
            accessibilityHint={t.copyHint}
            testID="teacher-contact"
          />
        );
      case 'button':
        return (
          <Button
            label={done ? format(t.copiedContact, { contact }) : t.write}
            variant="outline"
            leftIcon={done ? 'check' : 'message'}
            disabled={reading}
            onPress={press}
            accessibilityLabel={label}
            accessibilityHint={t.copyHint}
            testID="teacher-contact"
          />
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
  room: { opacity: 0, pointerEvents: 'none' },
  contact: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space.sm, paddingHorizontal: t.space.md, maxWidth: '100%' },
  contactText: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
}));
