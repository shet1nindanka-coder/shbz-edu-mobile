import { useEffect, useRef, useState } from 'react';
import { View, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { IS_MOCK_BUILD, useCurrentUser, useLessonCall, usePendingWritesCount, useSession, useUnsentPhotosCount } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Avatar, BottomSheet, Button, Card, Dialog, Divider, Icon, ListCard, ListRow, Panel, Panels, Screen, Text, navIcons } from '@/ui';

import { DetailAppBar } from './DetailAppBar';
import { roleWord } from './role-word';
import { AppSection } from './settings/AppSection';
import { InterfaceSection } from './settings/InterfaceSection';
import { PasswordSection } from './settings/PasswordSection';
import { ProfileSection } from './settings/ProfileSection';
import { useAiSetting } from './settings/use-ai-setting';
import { useClearCache } from './settings/use-clear-cache';
import { TeacherContact } from './teacher-contact';

/** The keyboard has come under a field that has just got the cursor: the sheet is lower than it was. */
const KEYBOARD_SETTLE_MS = 350;

/**
 * `shell.settings` — «Профиль» (docs/spec/01-shell-auth.md §1.5; layout: docs/design/glass-over-paper.md
 * §8): opened by the avatar of a screen header. Top to bottom: who is signed in; the rows that lead on —
 * «Имя и пароль», «Написать учителю» and «Баллы ЕГЭ и ОГЭ» for a student, «Документы», the demo data of mock builds; a student's word
 * about the AI (`useAiSetting`); the interface switches; the app-only blocks (biometric lock, reminders, saved data); and «Выйти», last,
 * where no thumb passes on the way to a switch.
 *
 * The forms — the display name and the password — are folded behind «Имя и пароль»: the screen starts
 * with what one looks at, not with what one rarely edits.
 *
 * `passwordWeak` — opened by the shell after a sign-in with a password that is easy to guess (95-sync-shell §2.3): the
 * sheet is open from the first frame, with the request above the password form (the second one, under the line). Closing it leads on as usual, and the
 * request is not repeated.
 *
 * Logout asks first (mobile-only; test people, round 4: the row is under the thumb, and the sign-in page does not know the login any
 * more). The question names the login: a phone may be shared, so nothing of it is kept. Changes typed offline that are still
 * waiting to be sent are deleted by a sign-out: then it says how many. A video call ends with the session, and that is said first.
 *
 * The sheet and the questions stand beside the page, not in it: a tablet's window that gets narrower than 768 is another page, and
 * with it went the passwords that were being typed (Мария).
 */
export function SettingsScreen({ passwordWeak = false }: { passwordWeak?: boolean }) {
  const styles = useStyles();
  const theme = useTheme();
  const { locale, dict, m } = useI18n();
  const user = useCurrentUser();
  const navigation = useAppNavigation();
  const { signOut } = useSession();
  const [signingOut, setSigningOut] = useState(false);
  const [accountOpen, setAccountOpen] = useState(passwordWeak);
  const [askPassword, setAskPassword] = useState(passwordWeak);
  const accountScroll = useRef<ScrollViewInstance>(null);
  const clearCache = useClearCache();
  const aiSetting = useAiSetting();
  const reducedMotion = useReducedMotion();
  // The answer of the password form and the field it is about: a small phone holds both only when the field is at the top.
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (settle.current) clearTimeout(settle.current);
    },
    [],
  );
  const showAnswer = (field: TextInputInstance | null) => {
    const animated = !reducedMotion;
    const show = () => {
      const scroll = accountScroll.current;
      const content = scroll?.getInnerViewRef();
      if (!scroll) return;
      if (!field || !content) scroll.scrollToEnd({ animated });
      // Its label stands over it.
      else field.measureLayout(content, (_x, y) => scroll.scrollTo({ y: Math.max(0, y - theme.sizes.minTouch), animated }));
    };
    show();
    if (settle.current) clearTimeout(settle.current);
    if (field) settle.current = setTimeout(show, KEYBOARD_SETTLE_MS);
  };
  const closeAccount = () => {
    setAccountOpen(false);
    setAskPassword(false);
  };

  const inCall = useLessonCall().live;
  const pendingCount = usePendingWritesCount();
  const photosCount = useUnsentPhotosCount();
  const changesCount = pendingCount - photosCount;
  const [confirmOpen, setConfirmOpen] = useState(false);

  const logout = () => {
    if (signingOut) return;
    setConfirmOpen(false);
    setSigningOut(true);
    // The role tree unmounts when the session ends; there is no state to reset afterwards. This sign-out
    // deletes the unsent changes: they were named in the confirmation (or there are none).
    void signOut({ discardUnsentWrites: true });
  };

  const requestLogout = () => {
    if (!signingOut) setConfirmOpen(true);
  };

  const rowIcon = (name: Parameters<typeof Icon>[0]['name']) => <Icon name={name} size={theme.sizes.icon.md} color="label" />;
  // A tablet panel pads its content: its rows lie flat, level with the profile above them.
  const rowInset = theme.tablet ? 0 : undefined;

  // Who is signed in and where to go; then the switches of this device.
  const account = (
    <>
      <Card testID="settings-profile-row">
        <View style={styles.profile}>
          <Avatar name={user.name} size={theme.sizes.avatarLg} />
          <View style={styles.profileText}>
            <Text variant="cardTitle" numberOfLines={1}>
              {user.name}
            </Text>
            {/* The login is in the account sheet: the card says who, nothing more. */}
            <Text variant="small" color="textMuted" numberOfLines={1} testID="settings-role">
              {roleWord(user, dict.roles, m.shell.settings.roleStudentFemale)}
            </Text>
          </View>
        </View>
      </Card>

      <ListCard testID="settings-links">
        <ListRow title={m.shell.settings.account} left={rowIcon('user')} inset={rowInset} chevron onPress={() => setAccountOpen(true)} testID="settings-account" />
        {/* Not the last row: `ListCard` takes the hairline of its own `ListRow` alone. */}
        {user.role === 'STUDENT' ? <TeacherContact variant="row" inset={rowInset} /> : null}
        {user.role === 'STUDENT' ? (
          <ListRow
            title={m.shell.settings.scores}
            titleLines={2}
            left={rowIcon(navIcons.student.info)}
            inset={rowInset}
            chevron
            onPress={() => navigation.open({ screen: 'student.info' })}
            testID="settings-student-info"
          />
        ) : null}
        <ListRow
          title={dict.legal.settings.title}
          left={rowIcon('file')}
          inset={rowInset}
          chevron
          onPress={() => navigation.open({ screen: 'legal.index' })}
          testID="settings-documents"
        />
        {IS_MOCK_BUILD ? (
          <ListRow title={m.shell.demo.title} left={rowIcon('database')} inset={rowInset} chevron onPress={navigation.openDemoData} testID="settings-demo-data" />
        ) : null}
      </ListCard>
      {aiSetting.card}
    </>
  );
  const device = (
    <>
      <InterfaceSection />
      <AppSection cacheCleared={clearCache.cleared} onClearCache={clearCache.ask} />
      <Button
        label={signingOut ? m.shell.settings.signingOut : dict.nav.logout}
        variant="danger"
        leftIcon="logout"
        fullWidth
        loading={signingOut}
        onPress={requestLogout}
        testID="settings-logout"
      />
    </>
  );

  return (
    <>
      <Screen
        testID="settings-screen"
        scroll={!theme.tablet}
        maxWidth={theme.tablet ? 'full' : undefined}
        // The avatar opens the profile over any screen: "back" leads there, and no section is named.
        header={<DetailAppBar title={m.shell.tabs.profile} backTitle={m.common.back} />}
      >
        {theme.tablet ? (
          // A tablet screen is never half empty (design §1.7): two panels down to the dock, each scrolling its own.
          <Panels>
            <Panel testID="settings-panel-account">{account}</Panel>
            <Panel testID="settings-panel-device">{device}</Panel>
          </Panels>
        ) : (
          <View style={styles.column}>
            {account}
            {device}
          </View>
        )}
      </Screen>

      <BottomSheet
        visible={accountOpen}
        onClose={closeAccount}
        closeLabel={m.common.actions.close}
        title={m.shell.settings.account}
        scrollRef={accountScroll}
        testID="settings-account-sheet"
      >
        <View style={styles.forms}>
          <ProfileSection />
          {/* The colour of a line on the sheet's glass; the default one is not seen there. */}
          <Divider color="rowBorder" />
          {/* The last block of the sheet: its answer and its button are the end of the page. */}
          <PasswordSection weak={askPassword} onAnswer={showAnswer} />
        </View>
      </BottomSheet>

      <Dialog
        visible={confirmOpen}
        // Nothing typed offline is lost silently: unsent changes are named before they are deleted.
        title={changesCount > 0 ? m.shell.settings.signOutPendingTitle : photosCount > 0 ? m.shell.settings.signOutPhotosTitle : m.shell.settings.signOutTitle}
        description={[
          inCall ? m.shell.settings.signOutCall : null,
          changesCount > 0 ? plural(locale, changesCount, m.shell.settings.signOutPendingBodyForms) : null,
          photosCount > 0 ? plural(locale, photosCount, m.shell.settings.signOutPhotosBodyForms) : null,
          format(m.shell.settings.signOutBody, { login: user.email }),
        ]
          .filter(Boolean)
          .join('\n')}
        confirmLabel={dict.nav.logout}
        cancelLabel={m.common.actions.cancel}
        // Nothing is deleted by it, unless something has not been sent.
        tone={pendingCount > 0 ? 'danger' : 'neutral'}
        onConfirm={logout}
        onCancel={() => setConfirmOpen(false)}
        testID="settings-logout-confirm"
      />
      {clearCache.dialog}
      {aiSetting.windows}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  profile: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  profileText: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  forms: { gap: t.space.lg, paddingBottom: t.space.sm },
  column: { gap: t.space.block },
}));
