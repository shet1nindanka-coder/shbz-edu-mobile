import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { Text, useTextScale, widthForText } from '@/ui';

/** What a phone's row holds of a lesson's name beside this column and the seats (`nameLines`). */
export const SCHEDULE_NAME_LINE = 20;

export type ScheduleRowTimeProps = {
  /** «Сегодня», «Пт, 18 дек.» (`lessonRowDay`): a list of many days says the day in the row; the panel of one day does not. */
  day?: string;
  /** «17:00». */
  time: string;
  /** «60 мин». */
  duration: string;
};

/**
 * The left column of every schedule row, the student's and the staff's (98 §3.3): the day, the time, the duration. The day
 * stands here instead of a heading over the rows of one day (owner 23.12.2026). The column is one width in every row of a
 * list, so the titles beside it stand on one edge; only a far date («Сб, 15 ноября 2025») needs a second line.
 */
export function ScheduleRowTime({ day, time, duration }: ScheduleRowTimeProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { scale } = useTextScale();
  const width = theme.sizes.control.lg + theme.space.md + (day ? theme.space.xl : 0);
  return (
    <View style={{ width: widthForText(width, scale) }}>
      {day ? (
        <Text variant="captionStrong" color="textStrong" numberOfLines={2} style={styles.day}>
          {day}
        </Text>
      ) : null}
      <Text variant="bodyBold" tabular numberOfLines={1}>
        {time}
      </Text>
      <Text variant="caption" color="textMuted" tabular numberOfLines={1}>
        {duration}
      </Text>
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
