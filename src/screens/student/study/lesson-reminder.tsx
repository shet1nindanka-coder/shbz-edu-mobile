import { useI18n } from '@/i18n';
import { useReminders } from '@/screens/shell';
import { makeStyles } from '@/theme';
import { Text, TextButton, useEventAnnouncement } from '@/ui';

export type LessonReminderProps = {
  /** Reminders were refused for good: «Профиль» says so and leads to the settings of the device. */
  onOpenProfile: () => void;
};

/**
 * Whether the phone reminds of this lesson, in its window right after the sign-up (Вера: the switch was at the end of the profile, and
 * nobody had seen it): «Напомним за 10 минут», or the button that switches the reminders of lessons on, as the profile does. Nothing
 * where the device has none.
 */
export function LessonReminder({ onOpenProfile }: LessonReminderProps) {
  const styles = useStyles();
  const { m } = useI18n();
  const copy = m.student.schedule;
  const announce = useEventAnnouncement();
  const reminders = useReminders();
  if (!reminders.supported) return null;
  if (reminders.isOn('lessonStart')) {
    return (
      <Text variant="small" color="textMuted" testID="schedule-sheet-reminder">
        {copy.reminderOn}
      </Text>
    );
  }
  return (
    <TextButton
      label={copy.reminderAsk}
      onPress={async () => {
        if (reminders.denied) onOpenProfile();
        else if (await reminders.toggle('lessonStart', true)) announce(copy.reminderOn);
      }}
      style={styles.button}
      testID="schedule-sheet-reminder-ask"
    />
  );
}

const useStyles = makeStyles(() => ({
  button: { alignSelf: 'flex-start' },
}));
