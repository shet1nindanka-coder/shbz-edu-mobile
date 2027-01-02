import { formatDayKey } from '@/domain/dates';
import { dayKeyToDate } from '@/domain/moscow-time';
import { nextZonedMidnight, yearMatters, zonedDayKey } from '@/domain/time-zone';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, TextButton } from '@/ui';

export type ScheduleDayJumpProps = {
  /** Where it leads (`jumpDay`). */
  dayKey: string;
  /** The empty day the button stands on. */
  pickedKey: string;
  /** The server-corrected clock: today and tomorrow are called by their names. */
  now: number;
  onJump: (dayKey: string) => void;
  /** A template with {date} in place of «Ближайшее — {date}»: where the page knows better what is there. */
  label?: string;
  /**
   * Beside a button that asks for something else («Составить», 102 · 4.3): words alone, or the day would end in two buttons. Without the arrow — which side
   * the day lies on is said by its date.
   */
  quiet?: boolean;
  testID: string;
};

/**
 * «Ближайшее — 1 января →»: the way out of a day with nothing on it, the same for every role. The arrow stands on the side the day
 * lies: «← Ближайшее — сегодня» when it is earlier than the picked one. The year is said when the two are ten months apart, as
 * everywhere (`yearMatters`): from 31 December «1 января» is tomorrow, not a date of another year.
 */
export function ScheduleDayJump({ dayKey, pickedKey, now, onJump, label, quiet = false, testID }: ScheduleDayJumpProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const t = dict.schedule.calendar;
  const relative = dayKey === zonedDayKey(now, zone) ? t.today : dayKey === zonedDayKey(nextZonedMidnight(now, zone), zone) ? t.tomorrow : null;
  const farAway = yearMatters(dayKeyToDate(dayKey), dayKeyToDate(pickedKey));
  const date = relative?.toLocaleLowerCase() ?? formatDayKey(dayKey, farAway ? 'shortDate' : 'dayMonth', locale) ?? dayKey;
  const earlier = dayKey < pickedKey;
  const words = format(label ?? t.jumpNearest, { date });
  if (quiet) return <TextButton label={words} onPress={() => onJump(dayKey)} testID={testID} />;
  return (
    <Button
      label={words}
      variant="outline"
      size="sm"
      leftIcon={earlier ? 'back' : undefined}
      rightIcon={earlier ? undefined : 'forward'}
      onPress={() => onJump(dayKey)}
      style={styles.jump}
      testID={testID}
    />
  );
}

const useStyles = makeStyles(() => ({
  jump: { alignSelf: 'flex-start' },
}));
