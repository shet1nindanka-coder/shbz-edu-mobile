import { Fragment, type ReactNode } from 'react';
import { View } from 'react-native';

import { formatDayKey } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { IconButton, Text } from '@/ui';

/**
 * How the picked day of a «Расписание» is called: «Сегодня» / «Завтра» (`relative`) or the weekday over the date. Under
 * the first two the weekday joins the date, «16 декабря, среда».
 */
export function useScheduleDayNames(dayKey: string, relative: string | null): { kicker: string; title: string; date: string; weekday: string } {
  const { dict, locale } = useI18n();
  const weekday = formatDayKey(dayKey, 'weekday', locale) ?? '';
  const date = formatDayKey(dayKey, 'dayMonth', locale) ?? dayKey;
  return {
    kicker: relative ?? weekday.charAt(0).toUpperCase() + weekday.slice(1),
    title: relative ? format(dict.schedule.calendar.dayWithWeekday, { date, weekday }) : date,
    date,
    weekday,
  };
}

export type ScheduleDayHeadProps = {
  dayKey: string;
  /** «Сегодня» / «Завтра»; null for any other day. */
  relative: string | null;
  /**
   * ‹ and › at the right edge: the day before and the day after. They only change the day — nothing scrolls, so the finger stays where it is and goes on
   * through the week (round 9). Both or none.
   */
  onPrev?: () => void;
  onNext?: () => void;
  /** `{testID}-kicker`, `{testID}-title`, `{testID}-prev`, `{testID}-next`. */
  testID: string;
  /** A line under the date: how many lessons the day has. */
  children?: ReactNode;
};

/** The head of the day panel under the month (site: the second part of the calendar card), the same for every role. */
export function ScheduleDayHead({ dayKey, relative, onPrev, onNext, testID, children }: ScheduleDayHeadProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const { kicker, title, date, weekday } = useScheduleDayNames(dayKey, relative);
  // The dictionary orders the two («Monday 21 December»); the weekday is the quieter one.
  const parts = relative ? dict.schedule.calendar.dayWithWeekday.split(/(\{date\}|\{weekday\})/).filter(Boolean) : ['{date}'];
  const names = (
    <View style={styles.names}>
      <Text variant="caption" color="textMuted" testID={`${testID}-kicker`}>
        {kicker}
      </Text>
      <Text variant="sectionTitle" accessibilityRole="header" accessibilityLabel={title} testID={`${testID}-title`}>
        {parts.map((part, index) =>
          part === '{date}' ? (
            <Fragment key={index}>{date}</Fragment>
          ) : (
            <Text key={index} variant="sectionTitle" color="textMuted">
              {part === '{weekday}' ? weekday : part}
            </Text>
          ),
        )}
      </Text>
      {children}
    </View>
  );
  return (
    <View style={styles.head}>
      {names}
      {onPrev && onNext ? (
        // At the top of the head: a day whose sum takes a second line must not move them.
        <View style={styles.arrows}>
          <IconButton icon="chevronLeft" variant="ghost" accessibilityLabel={m.common.schedule.prevDay} onPress={onPrev} testID={`${testID}-prev`} />
          <IconButton icon="chevronRight" variant="ghost" accessibilityLabel={m.common.schedule.nextDay} onPress={onNext} testID={`${testID}-next`} />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  head: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: t.space.card, paddingBottom: t.space.xs },
  names: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  // Right under the two of the month (`MonthCalendar`), which stand in its narrower padding.
  arrows: { flexDirection: 'row', gap: t.space.xxs, marginRight: -t.space.sm },
}));
