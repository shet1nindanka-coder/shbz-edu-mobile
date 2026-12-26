import { useState, type CSSProperties } from 'react';
import { View } from 'react-native';

import { PICKER_MINUTE_STEP } from '@/domain/datetime-picker-value';
import { makeStyles, useTheme } from '@/theme';

import { Text } from '../text';
import { currentToday, formatDayValue, isDayInBounds, parseFieldValue, withPickedClock, withPickedDay } from './date-time';
import type { DateTimePickerBodyProps } from './date-time-picker-body';

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Web fallback of the picker body: the browser's own date and time inputs, themed. The native module
 * `@react-native-community/datetimepicker` has no web implementation. Bounds go to the date input's
 * `min` / `max`; a lesson start's time input steps by 5 minutes (`step=300`).
 */
export function DateTimePickerBody({
  value,
  today,
  onChange,
  dateLabel,
  timeLabel,
  requireTime = false,
  mode = 'datetime',
  minDay = null,
  maxDay = null,
}: DateTimePickerBodyProps) {
  const theme = useTheme();
  const styles = useStyles();
  const parsed = parseFieldValue(value);
  const parts = parsed?.parts ?? null;
  // The year is typed digit by digit, and «0002» is a date the browser reports: put back to the value of the field it threw the
  // digits away, and no day could be typed. A day out of bounds stays in the input until it is whole, or is left.
  const [typed, setTyped] = useState<string | null>(null);
  const input: CSSProperties = {
    width: '100%',
    height: theme.sizes.dateTrigger,
    boxSizing: 'border-box',
    padding: '0 14px',
    borderRadius: theme.radii.md,
    border: `${theme.borders.interactive}px solid ${theme.colors.inputBorder}`,
    background: theme.colors.inputBg,
    color: theme.colors.textStrong,
    colorScheme: theme.name,
    accentColor: theme.colors.accentSolid,
    fontFamily: theme.fonts.medium,
    fontSize: 16,
  };

  return (
    <View style={styles.rows}>
      <View style={styles.field}>
        <Text variant="kickerSm">{dateLabel}</Text>
        <input
          type="date"
          aria-label={dateLabel}
          style={input}
          min={minDay ?? undefined}
          max={maxDay ?? undefined}
          value={typed ?? (parts ? formatDayValue(parts.year, parts.month, parts.day) : '')}
          onBlur={() => setTyped(null)}
          onChange={(event) => {
            const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(event.target.value);
            if (!match) return;
            if (match[1] < '1000' || !isDayInBounds(event.target.value, minDay, maxDay)) {
              setTyped(event.target.value);
              return;
            }
            setTyped(null);
            const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
            onChange(mode === 'date' ? formatDayValue(year, month, day) : withPickedDay(value, year, month, day, requireTime));
          }}
        />
      </View>
      {mode === 'date' ? null : (
        <View style={styles.field}>
          <Text variant="kickerSm">{timeLabel}</Text>
          <input
            type="time"
            aria-label={timeLabel}
            style={input}
            step={requireTime ? PICKER_MINUTE_STEP * 60 : undefined}
            value={parts && parsed?.hasTime ? `${pad(parts.hour)}:${pad(parts.minute)}` : ''}
            onChange={(event) => {
              const match = /^(\d{2}):(\d{2})/.exec(event.target.value);
              if (match) {
                onChange(withPickedClock(value, Number(match[1]), Number(match[2]), requireTime, new Date(), currentToday(today, new Date())));
              }
            }}
          />
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  rows: { gap: t.space.md },
  field: { gap: t.space.xs },
}));
