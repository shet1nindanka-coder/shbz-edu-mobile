import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useEffect } from 'react';
import { Platform, View } from 'react-native';

import { pickerHourAnchor, PICKER_MINUTE_STEP } from '@/domain/datetime-picker-value';
import { makeStyles, useTheme } from '@/theme';

import { Icon } from '../icon';
import { useOverlayCovered } from '../overlay-cover';
import { Text } from '../text';
import {
  currentToday,
  dayKeyParts,
  formatDateDisplay,
  formatDateTimeValue,
  formatDayValue,
  formatTimeDisplay,
  isDayInBounds,
  parseFieldValue,
  partsToPickerDate,
  pickerDateToParts,
  PICKER_TIME_ZONE,
  todayParts,
  withPickedClock,
  withPickedDay,
  type DateTimeLocale,
  type DateTimeParts,
  type TodayInput,
} from './date-time';
import { PressableScale } from './pressable-scale';

export type DateTimePickerBodyProps = {
  value: string;
  /** The caller's "today" (`YYYY-MM-DD`), a function read at use time; see `DateTimeField`. */
  today?: TodayInput;
  onChange: (value: string) => void;
  locale: DateTimeLocale;
  dateLabel: string;
  timeLabel: string;
  /**
   * Buttons of the Android system dialogs, in the app's language (the system's own «ОК / ОТМЕНА» follow the
   * device language). Month and weekday names inside the dialogs cannot be set from JS: they stay in the
   * device language.
   */
  okLabel?: string;
  cancelLabel?: string;
  /** A lesson start: a day alone until a time is picked, minutes by 5, a past hour bumped (see `DateTimeField`). */
  requireTime?: boolean;
  /** `date`: the day alone (`YYYY-MM-DD`), no time control. */
  mode?: 'datetime' | 'date';
  /** Effective day bounds (`YYYY-MM-DD`), past days and `minDay` / `maxDay` already folded in. */
  minDay?: string | null;
  maxDay?: string | null;
};

/** A day of the field as a device-local `Date` (the domain picker rules read the device clock). */
function localDay(parts: DateTimeParts): Date {
  return new Date(parts.year, parts.month - 1, parts.day);
}

/**
 * Native picker body. iOS: the platform's inline calendar (with the time wheel of the inline picker for a
 * plain date-time; a separate 5-minute wheel for a lesson start, shown once a time is chosen). Android: rows
 * that open the system date and time dialogs. The site's rules: a day picked with no time → 23:59, except a
 * lesson start, which keeps the day alone; `mode="date"` has no time at all.
 */
export function DateTimePickerBody({
  value,
  today,
  onChange,
  locale,
  dateLabel,
  timeLabel,
  okLabel,
  cancelLabel,
  requireTime = false,
  mode = 'datetime',
  minDay = null,
  maxDay = null,
}: DateTimePickerBodyProps) {
  const theme = useTheme();
  const styles = useStyles();
  const dateOnly = mode === 'date';
  const parsed = parseFieldValue(value);
  const hasTime = parsed?.hasTime ?? false;
  const todayKey = () => currentToday(today, new Date());
  const dayParts = parsed?.parts ?? todayParts(new Date(), todayKey());
  // What the pickers open on when no time is chosen: a deadline 23:59; a lesson start the site's hour anchor
  // (18:00, today the current hour).
  const shownParts: DateTimeParts = hasTime
    ? dayParts
    : requireTime
      ? { ...dayParts, hour: pickerHourAnchor(localDay(dayParts), new Date()), minute: 0 }
      : { ...dayParts, hour: 23, minute: 59 };
  // The pickers show `PICKER_TIME_ZONE` (Moscow) and get the real instant of that wall clock; every result is
  // read back in the same zone. Nothing goes through the device zone, whose DST gap would move a 02:30 to
  // 03:30 (or a date by a day far from UTC+3). The field's value is a plain wall clock either way.
  const shown = partsToPickerDate(shownParts);
  const minParts = minDay ? dayKeyParts(minDay, 0, 0) : null;
  const maxParts = maxDay ? dayKeyParts(maxDay, 23, 59) : null;
  const bounds = {
    ...(minParts ? { minimumDate: partsToPickerDate(minParts) } : null),
    ...(maxParts ? { maximumDate: partsToPickerDate(maxParts) } : null),
  };
  const covered = useOverlayCovered();

  // Android: the system date / time dialog is a window above every window of the app, so the lock cover
  // cannot be drawn over it — it is closed instead (the pick in progress is dropped, the value stays).
  useEffect(() => {
    if (!covered || Platform.OS !== 'android') return;
    void DateTimePickerAndroid.dismiss('date').catch(() => undefined);
    void DateTimePickerAndroid.dismiss('time').catch(() => undefined);
  }, [covered]);

  const pickDay = (date: Date) => {
    const picked = pickerDateToParts(date);
    if (!isDayInBounds(formatDayValue(picked.year, picked.month, picked.day), minDay, maxDay)) return;
    onChange(dateOnly ? formatDayValue(picked.year, picked.month, picked.day) : withPickedDay(value, picked.year, picked.month, picked.day, requireTime));
  };
  const pickTime = (date: Date) => {
    const picked = pickerDateToParts(date);
    onChange(withPickedClock(value, picked.hour, picked.minute, requireTime, new Date(), todayKey()));
  };

  if (Platform.OS === 'ios') {
    const common = {
      timeZoneName: PICKER_TIME_ZONE,
      locale: locale === 'ru' ? 'ru-RU' : 'en-GB',
      themeVariant: theme.name,
      accentColor: theme.colors.accentSolid,
    } as const;
    if (!dateOnly && !requireTime) {
      return (
        <DateTimePicker
          mode="datetime"
          display="inline"
          value={shown}
          {...common}
          {...bounds}
          onValueChange={(_event, date) => {
            const picked = pickerDateToParts(date);
            if (!isDayInBounds(formatDayValue(picked.year, picked.month, picked.day), minDay, maxDay)) return;
            onChange(formatDateTimeValue(picked));
          }}
        />
      );
    }
    return (
      <View style={styles.rows}>
        <DateTimePicker mode="date" display="inline" value={shown} {...common} {...bounds} onValueChange={(_event, date) => pickDay(date)} />
        {dateOnly ? null : hasTime ? (
          <DateTimePicker
            mode="time"
            display="spinner"
            minuteInterval={PICKER_MINUTE_STEP}
            value={shown}
            {...common}
            onValueChange={(_event, date) => pickTime(date)}
          />
        ) : (
          // No time yet: the wheel is not shown with a time that is not chosen (it would read as chosen).
          // Tapping the row picks the hour the site's list opens on, then the wheel appears.
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={timeLabel}
            accessibilityValue={{ text: '—' }}
            onPress={() => pickTime(shown)}
            testID="date-time-time-row"
            style={styles.row}
          >
            <Text variant="kickerSm" style={styles.rowLabel}>
              {timeLabel}
            </Text>
            <Text variant="bodyMedium" color="placeholder" tabular>
              --:--
            </Text>
            <Icon name="clock" size={16} color="kicker" />
          </PressableScale>
        )}
      </View>
    );
  }

  // Only labels that are given replace the system ones (the library keeps the system text otherwise).
  const buttons = {
    ...(okLabel ? { positiveButton: { label: okLabel } } : null),
    ...(cancelLabel ? { negativeButton: { label: cancelLabel } } : null),
  };
  const openDate = () =>
    DateTimePickerAndroid.open({
      mode: 'date',
      value: shown,
      timeZoneName: PICKER_TIME_ZONE,
      firstDayOfWeek: 1,
      ...bounds,
      ...buttons,
      onValueChange: (_event, date) => pickDay(date),
    });
  const openTime = () =>
    DateTimePickerAndroid.open({
      mode: 'time',
      value: shown,
      timeZoneName: PICKER_TIME_ZONE,
      is24Hour: true,
      ...buttons,
      onValueChange: (_event, date) => pickTime(date),
    });
  const dateText = parsed ? formatDateDisplay(parsed.parts, locale) : '—';
  const timeText = parsed && hasTime ? formatTimeDisplay(parsed.parts) : requireTime && parsed ? '--:--' : '—';

  return (
    <View style={styles.rows}>
      {/* The label replaces the children for TalkBack: the chosen value is its `accessibilityValue`. */}
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={dateLabel}
        accessibilityValue={{ text: dateText }}
        onPress={openDate}
        testID="date-time-date-row"
        style={styles.row}
      >
        <Text variant="kickerSm" style={styles.rowLabel}>
          {dateLabel}
        </Text>
        <Text variant="bodyMedium" color={parsed ? 'textStrong' : 'placeholder'} tabular>
          {dateText}
        </Text>
        <Icon name="calendar" size={16} color="kicker" />
      </PressableScale>
      {dateOnly ? null : (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={timeLabel}
          accessibilityValue={{ text: timeText }}
          onPress={openTime}
          testID="date-time-time-row"
          style={styles.row}
        >
          <Text variant="kickerSm" style={styles.rowLabel}>
            {timeLabel}
          </Text>
          <Text variant="bodyMedium" color={hasTime ? 'textStrong' : 'placeholder'} tabular>
            {timeText}
          </Text>
          <Icon name="clock" size={16} color="kicker" />
        </PressableScale>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  rows: { gap: t.space.md },
  row: {
    height: t.sizes.dateTrigger,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    paddingHorizontal: t.space.md,
    borderRadius: t.radii.md,
    borderWidth: t.borders.interactive,
    borderColor: t.colors.inputBorder,
    backgroundColor: t.colors.inputBg,
  },
  rowLabel: { flex: 1 },
}));
