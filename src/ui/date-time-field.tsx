import { useState } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';

import { pickerTimeMissing, pickerValueInPast } from '@/domain/datetime-picker-value';
import { makeStyles, useTheme } from '@/theme';

import { withErrorHint } from './a11y';
import { BottomSheet } from './bottom-sheet';
import { Button } from './button';
import { Icon } from './icon';
import { mskToday } from '@/domain/moscow-time';

import {
  currentToday,
  dayOfFieldValue,
  fieldDisplayEms,
  formatFieldDisplay,
  isDayInBounds,
  laterDay,
  withPickedToday,
  type DateTimeLocale,
  type TodayAnchor,
  type TodayInput,
} from './internal/date-time';
import { DateTimePickerBody } from './internal/date-time-picker-body';
import { FieldShell } from './internal/field-shell';
import { PressableScale } from './internal/pressable-scale';
import { Text } from './text';
import { TextButton } from './text-button';
import { useTextScale } from './use-text-scale';

export type DateTimeFieldLabels = {
  /** `dict.topics.widgets.datetime.clear` — «Очистить». */
  clear: string;
  /** `…datetime.today` — «Сегодня». */
  today: string;
  /** `…datetime.done` — «Готово». */
  done: string;
  /** Accessible name of the sheet backdrop / close button. */
  close: string;
  /** Caption of the date control (Android, web). */
  date: string;
  /** `…datetime.time` — «Время». */
  time: string;
  /** Buttons of the Android system date / time dialogs («ОК» / «Отмена»), in the app's language. */
  ok?: string;
  cancel?: string;
  /**
   * Spoken value of an empty field («не выбрано»). Without it an empty field has no spoken value — never
   * the placeholder, which screen readers would read as if it were the value («Дедлайн, Дедлайн»).
   */
  notSet?: string;
  /** `…datetime.timeRequired` — under a `requireTime` field holding a day without a time. */
  timeRequired?: string;
  /** `…datetime.timeInPast` — under a `requireTime` field whose time has passed. */
  timeInPast?: string;
};

/** A value offered in words over the picker: «Как в прошлый раз: ср, 30 дек., 20:00». */
export type DateTimeSuggestion = { label: string; value: string };

export type DateTimeFieldProps = {
  /**
   * Wall-clock `YYYY-MM-DDTHH:mm` on the device's clock; empty string = no value. A date-only `YYYY-MM-DD`
   * is the value of `mode="date"` and of a `requireTime` field whose time is not picked yet (never send it:
   * `parseLocalDateTimeInput` returns null for it).
   */
  value: string;
  /**
   * The calendar day (`YYYY-MM-DD`) that is "today" for «Сегодня», a time picked with no date and the
   * picker's preselected day. It is resolved when it is USED, not when the screen rendered
   * (`currentToday`): a function (`today={mskToday}`) is called then; a string is taken as today at the
   * render that passed it and moves on with the Moscow calendar (a screen left open past midnight still
   * gets the new day). Default: the current Moscow day — deadlines and lesson starts are Moscow wall clock
   * on every device, so screens need not pass it.
   */
  today?: TodayInput;
  onChange: (value: string) => void;
  /** Fires once when the sheet closes, with the final value. */
  onCommit?: (value: string) => void;
  /** `dict.topics.widgets.datetime.placeholder` — «Выбрать дату и время». */
  placeholder: string;
  labels: DateTimeFieldLabels;
  /** Display format: `ru` → dd.MM.yyyy, HH:mm · `en` → dd/MM/yyyy, HH:mm. */
  locale?: DateTimeLocale;
  /** Label above the trigger; also the sheet title. */
  label?: string;
  error?: string | null;
  helper?: string;
  /** `field` — 46 high form control (default); `compact` — inline chip-sized trigger. */
  variant?: 'field' | 'compact';
  /**
   * A lesson start (owner 09.12.2026): picking a day keeps the day alone — no 23:59 — until a time is
   * picked; past days are off; minutes go by 5; an hour picked on today moves to its nearest future step.
   * The field shows `labels.timeRequired` while the time is missing and `labels.timeInPast` once the time
   * has passed (always visible, not hints); the form refuses to save on `pickerTimeMissing` /
   * `pickerValueInPast` itself.
   */
  requireTime?: boolean;
  /** Days before today cannot be picked (homework deadlines; implied by `requireTime`). */
  disablePastDays?: boolean;
  /** `date`: the day alone, value `YYYY-MM-DD`, no time control; the sheet closes on the picked day. */
  mode?: 'datetime' | 'date';
  /** Bounds of the day (`YYYY-MM-DD`, inclusive). */
  minDay?: string;
  maxDay?: string;
  /**
   * The first line of the sheet: one press sets this value and closes the sheet, as a day does in `mode="date"` — it is the whole answer,
   * and the field with the date is what is seen of it; to correct it one presses the field. Not shown while it is the value already,
   * and never for a moment that has passed or a day that cannot be picked.
   */
  suggestion?: DateTimeSuggestion | null;
  /**
   * The sheet opened from outside too — the form's own button «Поставить срок». Without `open` the field keeps the state itself;
   * `onOpenChange` is told either way.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  disabled?: boolean;
  /** Required when there is no `label`. */
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Date-time field (`ShbzDateTimePicker`). The trigger is the site's; the picker is a bottom sheet with
 * the platform's date/time controls and the site's footer: Clear · Today · Done. Rules kept from the
 * site: a day picked with no time gets 23:59 (a `requireTime` lesson start keeps the day alone), "Today" =
 * today 23:59 (a lesson start: today with its time or none; `mode="date"`: today's day), "Clear" empties
 * and closes. «Сегодня» is not offered when today is outside the bounds.
 */
export function DateTimeField({
  value,
  today,
  onChange,
  onCommit,
  placeholder,
  labels,
  locale = 'ru',
  label,
  error,
  helper,
  variant = 'field',
  disabled = false,
  requireTime = false,
  disablePastDays = false,
  mode = 'datetime',
  minDay,
  maxDay,
  suggestion,
  open: openFromOutside,
  onOpenChange,
  accessibilityLabel,
  testID,
  style,
}: DateTimeFieldProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { scale, minimumFontScale } = useTextScale();
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openFromOutside ?? ownOpen;
  const setOpen = (next: boolean) => {
    setOwnOpen(next);
    onOpenChange?.(next);
  };
  /** Width of the text in the field, 0 until measured. */
  const [room, setRoom] = useState(0);
  const dateOnly = mode === 'date';
  // The site's `futureOnly`: a lesson start has no past days or hours.
  const futureOnly = requireTime && !dateOnly;
  const display = formatFieldDisplay(value, locale, mode);
  const compact = variant === 'compact';
  // «пт, 01.01.2027, 23:59». Where even the shrunken text has no room for it the weekday goes, never the year. (A browser does
  // not shrink a text.)
  const textScale = scale * (Platform.OS === 'web' ? 1 : minimumFontScale);
  const cramped = !compact && room > 0 && room < fieldDisplayEms(display) * theme.typography.bodyMedium.fontSize * textScale;
  const fieldText = cramped ? formatFieldDisplay(value, locale, mode, { weekday: false }) : display;
  const resolveToday = useTodayResolver(today);
  const todayKey = resolveToday();
  const lowerDay = laterDay(disablePastDays || futureOnly ? todayKey : null, minDay ?? null);
  const upperDay = maxDay ?? null;
  const ownError = !futureOnly
    ? null
    : pickerTimeMissing(value)
      ? (labels.timeRequired ?? null)
      : pickerValueInPast(value, new Date())
        ? (labels.timeInPast ?? null)
        : null;
  const shownError = error ?? ownError;
  const suggestedDay = suggestion ? dayOfFieldValue(suggestion.value) : null;
  const suggested =
    suggestion && suggestedDay !== null && suggestion.value !== value && !pickerValueInPast(suggestion.value, new Date()) && isDayInBounds(suggestedDay, lowerDay, upperDay)
      ? suggestion
      : null;

  const close = (finalValue: string) => {
    setOpen(false);
    onCommit?.(finalValue);
  };
  const change = (next: string) => {
    onChange(next);
    // A day is all there is to pick in date mode (the site closes its popover too).
    if (dateOnly && next) close(next);
  };
  const done = () => {
    // The iOS inline picker always shows a selection; "Done" on an untouched picker takes what it shows.
    if (!value && Platform.OS === 'ios' && isDayInBounds(todayKey, lowerDay, upperDay)) {
      const shown = withPickedToday('', requireTime, mode, new Date(), resolveToday());
      onChange(shown);
      close(shown);
      return;
    }
    close(value);
  };

  const trigger = (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label ?? placeholder}
      accessibilityValue={display ? { text: display } : labels.notSet ? { text: labels.notSet } : undefined}
      accessibilityHint={withErrorHint(shownError, undefined)}
      accessibilityState={{ disabled, expanded: open }}
      disabled={disabled}
      onPress={() => setOpen(true)}
      hitSlop={compact ? { top: 8, bottom: 8 } : undefined}
      testID={testID}
      style={[
        compact ? styles.compact : styles.field,
        open ? (compact ? styles.compactOpen : styles.fieldOpen) : null,
        disabled ? styles.disabled : null,
        compact ? style : null,
      ]}
    >
      {compact ? <Icon name="calendar" size={12} color="kicker" /> : null}
      <Text
        variant={compact ? 'badgeMuted' : 'bodyMedium'}
        color={display ? 'textStrong' : 'placeholder'}
        numberOfLines={1}
        // Two fields share a row («С» · «По»): on a small phone or in a large text a date shrinks, it never loses its year.
        adjustsFontSizeToFit={!compact}
        minimumFontScale={minimumFontScale}
        tabular
        onLayout={compact ? undefined : (event) => setRoom(Math.round(event.nativeEvent.layout.width))}
        style={compact ? null : styles.value}
      >
        {fieldText || placeholder}
      </Text>
      {compact ? null : <Icon name="calendar" size={16} color="kicker" />}
    </PressableScale>
  );

  const sheet = (
    <BottomSheet
      visible={open}
      onClose={() => close(value)}
      closeLabel={labels.close}
      title={label ?? placeholder}
      footer={
        <View style={styles.footer}>
          <TextButton
            label={labels.clear}
            tone="danger"
            onPress={() => {
              onChange('');
              close('');
            }}
          />
          <View style={styles.footerRight}>
            {isDayInBounds(todayKey, lowerDay, upperDay) ? (
              <TextButton label={labels.today} onPress={() => onChange(withPickedToday(value, requireTime, mode, new Date(), resolveToday()))} />
            ) : null}
            <Button label={labels.done} onPress={done} />
          </View>
        </View>
      }
    >
      {suggested ? (
        <Button
          label={suggested.label}
          variant="outline"
          size="sm"
          leftIcon="calendar"
          onPress={() => {
            onChange(suggested.value);
            close(suggested.value);
          }}
          testID={testID ? `${testID}-suggestion` : undefined}
          style={styles.suggestion}
        />
      ) : null}
      <DateTimePickerBody
        value={value}
        today={resolveToday}
        onChange={change}
        locale={locale}
        dateLabel={labels.date}
        timeLabel={labels.time}
        okLabel={labels.ok}
        cancelLabel={labels.cancel}
        requireTime={futureOnly}
        mode={mode}
        minDay={lowerDay}
        maxDay={upperDay}
      />
    </BottomSheet>
  );

  if (compact) {
    return (
      <>
        {trigger}
        {sheet}
      </>
    );
  }
  return (
    <FieldShell label={label} error={shownError} helper={helper} style={style}>
      {trigger}
      {sheet}
    </FieldShell>
  );
}

/**
 * `() => today` read at the moment of use (`currentToday`). A string prop is anchored to the Moscow day on
 * which the field first rendered with it, so a value computed at the screen's last render keeps up with
 * the calendar while only the field re-renders.
 */
function useTodayResolver(today: TodayInput | undefined): () => string {
  const [anchor, setAnchor] = useState<TodayAnchor | null>(() => (typeof today === 'string' ? { value: today, day: mskToday() } : null));
  // A new string from the screen: anchored now (state derived from props, set during render).
  if (typeof today === 'string' && anchor?.value !== today) setAnchor({ value: today, day: mskToday() });
  return () => currentToday(today, new Date(), anchor);
}

const useStyles = makeStyles((t) => ({
  field: {
    height: t.sizes.dateTrigger,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xxs,
    alignSelf: 'stretch',
    // The left edge and the text size of `TextField` and `Select`: fields of a form stand under one another.
    paddingHorizontal: t.space.md,
    borderRadius: t.radii.md,
    borderWidth: t.borders.interactive,
    borderColor: t.colors.inputBorder,
    backgroundColor: t.colors.inputBg,
  },
  fieldOpen: { borderColor: t.colors.inputBorderFocus, boxShadow: `0 0 0 4px ${t.colors.inputRing}` },
  compact: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: t.radii.sm,
    borderWidth: t.borders.hairline,
    borderColor: t.colors.inputBorder,
    backgroundColor: t.colors.inputBg,
  },
  compactOpen: { borderColor: t.colors.inputBorderFocus, boxShadow: `0 0 0 3px ${t.colors.inputRing}` },
  value: { flex: 1, minWidth: 0 },
  suggestion: { alignSelf: 'stretch', marginBottom: t.space.md },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md },
  footerRight: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
  disabled: { opacity: 0.55 },
}));
