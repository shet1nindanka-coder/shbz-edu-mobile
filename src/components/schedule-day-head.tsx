import { Fragment, type ReactNode } from 'react';
import { View } from 'react-native';

import { formatDayKey } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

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
  /** `{testID}-kicker`, `{testID}-title`. */
  testID: string;
  /** A line under the date: how many lessons the day has. */
  children?: ReactNode;
};

/** The head of the day panel under the month (site: the second part of the calendar card), the same for every role. */
export function ScheduleDayHead({ dayKey, relative, testID, children }: ScheduleDayHeadProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const { kicker, title, date, weekday } = useScheduleDayNames(dayKey, relative);
  // The dictionary orders the two («Monday 21 December»); the weekday is the quieter one.
  const parts = relative ? dict.schedule.calendar.dayWithWeekday.split(/(\{date\}|\{weekday\})/).filter(Boolean) : ['{date}'];
  return (
    <View style={styles.head}>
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
}

const useStyles = makeStyles((t) => ({
  head: { paddingHorizontal: t.space.card, paddingBottom: t.space.xs, gap: t.space.xxxs },
}));
