import Constants from 'expo-constants';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, View } from 'react-native';

import { format, plural, useI18n } from '@/i18n';
import { useRefetchOnFocus } from '@/navigation';
import { Hint, useCurrentUser, useHintsEnabled, usePendingWritesSummary, usePreferences } from '@/providers';
import { authenticateWithBiometrics, getBiometricAvailability, type BiometricAvailability } from '@/services/biometrics';
import { useIsOnline } from '@/services/network';
import { localNotifications, type ExactTimingState } from '@/services/notifications';
import type { ReminderCategory } from '@/services/preferences';
import { makeStyles, useTheme } from '@/theme';
import { Card, Icon, ListCard, ListRow, Notice, Switch, Text, TextButton, useRowInset } from '@/ui';

import { useReminders } from '../use-reminders';

type ReminderRow = { category: ReminderCategory; label: string; when: string };

export type AppSectionProps = {
  /** What is kept on the device has been removed on this visit (`useClearCache`). */
  cacheCleared: boolean;
  /** «Освободить память» was pressed: the page asks first. */
  onClearCache: () => void;
};

/**
 * The app-only blocks of the profile screen — what exists only in the mobile app: the biometric lock,
 * local reminders with their permission state, and the data kept on the device. Each is a card of its own; the reminders have
 * their title inside it. «Освободить память» is a row like the ones above it: a card for one small button pushed «Выйти» to the edge of
 * an iPad's panel (Полина).
 */
export function AppSection({ cacheCleared, onClearCache }: AppSectionProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { locale, dict, m } = useI18n();
  const t = m.shell.settings;
  const hints = useHintsEnabled();
  const user = useCurrentUser();
  // On the page the rows are padded like a card; inside a tablet panel, which pads its content, they are not.
  const inset = useRowInset();
  const edge = { paddingHorizontal: inset ?? theme.space.card };
  const { preferences, setBiometricLock } = usePreferences();
  const reminders = useReminders();
  const online = useIsOnline();
  // Refused writes are not «waiting»: the queue never sends them by itself (the student retries in the editor).
  const pending = usePendingWritesSummary();

  const [biometrics, setBiometrics] = useState<BiometricAvailability | null>(null);
  const [biometricError, setBiometricError] = useState<string | null>(null);
  const [exactTiming, setExactTiming] = useState<ExactTimingState | null>(null);

  const mounted = useRef(true);

  // The biometric enrolment and the exact-alarm access can change in the system settings — the screen's own notices send the
  // user there — while this screen stays mounted. So can the permission of the reminders (`useReminders`).
  const readDeviceState = useCallback(() => {
    void getBiometricAvailability().then((value) => {
      if (mounted.current) setBiometrics(value);
    });
    void localNotifications.getExactTiming().then((value) => {
      if (mounted.current) setExactTiming(value);
    });
  }, []);

  useEffect(() => {
    mounted.current = true;
    readDeviceState();
    // Back from the system settings (or any other app).
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') readDeviceState();
    });
    return () => {
      mounted.current = false;
      subscription.remove();
    };
  }, [readDeviceState]);
  // Back on this screen from one pushed above it.
  useRefetchOnFocus(readDeviceState);

  const allowExactTiming = async () => {
    setExactTiming(await localNotifications.requestExactTiming());
  };

  const toggleBiometricLock = async (enabled: boolean) => {
    setBiometricError(null);
    if (!enabled) {
      setBiometricLock(false);
      return;
    }
    // Switching the lock on is itself confirmed, so a passer-by cannot lock the owner out.
    const result = await authenticateWithBiometrics({
      promptMessage: m.shell.biometrics.confirmEnable,
      cancelLabel: m.common.actions.cancel,
    });
    if (result.ok) setBiometricLock(true);
    else if (result.reason !== 'cancelled') {
      setBiometricError(result.reason === 'lockout' ? m.shell.biometrics.lockout : m.shell.biometrics.failed);
    }
  };

  const reminderRows: ReminderRow[] =
    user.role === 'STUDENT'
      ? [
          // Under «Напоминания» a row says what the reminder is about — not where it leads: «Расписание» named the tab.
          { category: 'homeworkDeadlines', label: m.shell.tabs.homeworks, when: t.reminderHomeworkHint },
          { category: 'lessonStart', label: m.shell.tabs.lessons, when: t.reminderLessonHint },
        ]
      : // Parent-call reminders reach the developer only, as on the site (teachers see the states in «Звонки»).
        user.role === 'DEVELOPER'
        ? [{ category: 'parentCalls', label: dict.planner.calls.title, when: t.reminderCallsHint }]
        : [];

  const biometricsReady = biometrics?.status === 'available';
  // A reason is said when the switch cannot be used; how the lock works is a hint (design doc §1a).
  const biometricDescription =
    biometrics?.status === 'notEnrolled'
      ? m.shell.biometrics.notEnrolled
      : biometrics?.status === 'unavailable'
        ? m.shell.biometrics.unavailable
        : hints
          ? m.shell.biometrics.hint
          : undefined;
  // A device without a sensor has nothing to offer here (unless a stored lock must be switched off).
  const lockShown = biometrics?.status !== 'unavailable' || preferences.biometricLock;
  // Android 12+ without the "alarms & reminders" access: the OS may deliver a reminder late.
  const remindersInexact =
    exactTiming?.status === 'denied' &&
    reminders.supported &&
    !reminders.denied &&
    reminderRows.some((row) => preferences.reminders[row.category]);
  const version = Constants.expoConfig?.version ?? '';

  return (
    <View style={styles.sections}>
      {lockShown ? (
        <Card style={styles.card}>
          <Switch
            trailing
            label={m.shell.biometrics.title}
            description={biometricDescription}
            // The lock can always be switched OFF, even if the sensor has since become unavailable: the
            // switch shows the stored value, and only switching it on needs a ready sensor.
            value={preferences.biometricLock}
            disabled={!biometricsReady && !preferences.biometricLock}
            onValueChange={(value) => void toggleBiometricLock(value)}
            testID="settings-biometric-lock"
          />
          {biometricError ? <Notice tone="error" text={biometricError} /> : null}
        </Card>
      ) : null}

      {reminderRows.length > 0 ? (
        <Card style={styles.card}>
          {/* Alike switches that do not say it themselves: «Домашние задания», «Занятия» — of what? (98 §3.1) */}
          <Text variant="sectionTitle" accessibilityRole="header" testID="settings-reminders-title">
            {t.remindersKicker}
          </Text>
          {reminderRows.map((row) => (
            <Switch
              key={row.category}
              trailing
              label={row.label}
              // Not a hint: when a reminder comes is what the switch switches.
              description={row.when}
              value={reminders.isOn(row.category)}
              disabled={!reminders.supported}
              onValueChange={(value) => void reminders.toggle(row.category, value)}
              testID={`settings-reminder-${row.category}`}
            />
          ))}
          {!reminders.supported ? (
            <Text variant="hint" testID="settings-reminders-unavailable">
              {t.remindersUnavailable}
            </Text>
          ) : null}
          {reminders.denied ? (
            <Notice
              tone="warning"
              text={t.remindersDenied}
              action={<TextButton label={m.common.actions.openSettings} onPress={() => void Linking.openSettings()} />}
              testID="settings-reminders-denied"
            />
          ) : null}
          {remindersInexact ? (
            <Notice
              tone="warning"
              text={t.remindersInexact}
              action={
                exactTiming?.canAskAgain ? <TextButton label={t.remindersExactAllow} onPress={() => void allowExactTiming()} testID="settings-reminders-exact-allow" /> : undefined
              }
              testID="settings-reminders-inexact"
            />
          ) : null}
        </Card>
      ) : null}

      <ListCard testID="settings-data">
        {/* A working connection is not news: the row appears when it is lost. */}
        {online ? null : (
          <View style={[styles.row, styles.line, edge]}>
            <Icon name="wifiOff" size={20} color="yellowText" />
            <Text variant="bodyStrong" style={styles.rowText} testID="settings-connection">
              {t.connectionOffline}
            </Text>
          </View>
        )}
        {pending.waiting > 0 ? (
          <Text variant="small" color="textMuted" style={[styles.line, edge]} testID="settings-pending-writes">
            {plural(locale, pending.waiting, t.pendingForms)}
          </Text>
        ) : null}
        {pending.refused > 0 ? (
          <Text variant="small" color="yellowText" style={[styles.line, edge]} testID="settings-refused-writes">
            {plural(locale, pending.refused, user.role === 'STUDENT' ? t.refusedForms : t.refusedStaffForms)}
          </Text>
        ) : null}
        <Hint>
          <Text variant="hint" style={[styles.line, edge]}>
            {t.dataHint}
          </Text>
        </Hint>
        {cacheCleared ? (
          // In the place of the row and as high: a notice over it pushed «Выйти» under the dock (Тимур). Back at the next visit.
          <View style={[styles.row, styles.cleared, edge]} testID="settings-cache-cleared">
            <Icon name="check" size={theme.sizes.icon.sm} color="greenText" />
            <Text variant="small" color="label" style={styles.rowText}>
              {t.cacheCleared}
            </Text>
          </View>
        ) : (
          <ListRow title={t.clearCache} chevron inset={inset} onPress={onClearCache} divider={false} testID="settings-clear-cache" />
        )}
      </ListCard>

      {version ? (
        <Text variant="small" color="textMuted" align="center" style={theme.tablet ? styles.versionInPanel : null} testID="settings-version">
          {format(t.version, { version })}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  sections: { gap: t.space.block },
  card: { gap: t.space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  rowText: { flex: 1 },
  // Lines over the row of the data, as far from the edge and from each other as in a card.
  line: { paddingTop: t.space.md },
  cleared: { minHeight: t.sizes.row, paddingVertical: t.space.sm },
  // In a panel the row over it has no card and brings its own air.
  versionInPanel: { marginTop: -t.space.block },
}));
