import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Text, useTextScale, widthForText } from '@/ui';

/** What a phone's row holds of a lesson's name beside this column and the seats (`nameLines`). */
export const SCHEDULE_NAME_LINE = 20;

export type ScheduleRowTimeProps = {
  /** The row stands in a list of many days: the column is as wide as a day, also in a row that does not say it. Implied by `day`. */
  inList?: boolean;
  /**
   * «Сегодня», «Пт, 18 дек.» (`lessonRowDay`), where the row says its day: the first one of it (`dayOnce`). Its spoken name begins with the day always.
   * The panel of one day has none.
   */
  day?: string;
  /** Homeworks stand among the rows of a day's panel: «до 23:59» in the line of the hour needs a little more. Said of every row of that panel. */
  withDue?: boolean;
  /** «17:00»; of a homework «до 23:59» (`m.common.schedule.dueBy`), and nothing under it. */
  time: string;
  /** «до 18:25» (`lessonUntilText`); null or absent — there is no end to say, and the line is not drawn. */
  until?: string | null;
};

/** How wide the column is, for whoever has to know what it leaves for the name beside it. */
export function useScheduleTimeWidth({ inList = false, withDue = false }: Pick<ScheduleRowTimeProps, 'inList' | 'withDue'>): number {
  const { sizes, space } = useTheme();
  const { scale } = useTextScale();
  return widthForText(sizes.control.lg + space.md + (inList ? space.xl : withDue ? space.xs : 0), scale);
}

/**
 * The left column of every schedule row, the student's and the staff's (98 §3.3): the day, the hour, the end. The day
 * stands here instead of a heading over the rows of one day (owner 23.12.2026), and once: at the first of them (102 · 6.1). The column is one width in
 * every row of a list, so the titles beside it stand on one edge; only a far date («Сб, 15 ноября 2025») needs a second line. «до 18:25» and not «60 мин»:
 * the length left everybody to count until when it is (102 · 3.3).
 */
export function ScheduleRowTime({ day, inList = day !== undefined, withDue = false, time, until }: ScheduleRowTimeProps) {
  const styles = useStyles();
  const width = useScheduleTimeWidth({ inList, withDue });
  return (
    <View style={{ width }}>
      {day ? (
        <Text variant="captionStrong" color="textStrong" numberOfLines={2} style={styles.day}>
          {day}
        </Text>
      ) : null}
      <Text variant="bodyBold" tabular numberOfLines={1}>
        {time}
      </Text>
      {until ? (
        <Text variant="caption" color="textMuted" tabular numberOfLines={1}>
          {until}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * A phone with a large OS font: the time column grows with the text and leaves the name about 170 pt, so the figure of the
 * seats goes from the right of the row into its caption — beside it «Математика» was torn in two.
 */
export function useTightScheduleRow(): boolean {
  const theme = useTheme();
  const { large } = useTextScale();
  return large && !theme.tablet;
}

const useStyles = makeStyles((t) => ({
  day: { paddingBottom: t.space.xxxs },
}));
