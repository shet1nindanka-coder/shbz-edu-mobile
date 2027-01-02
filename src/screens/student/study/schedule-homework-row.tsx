import { useWindowDimensions, View } from 'react-native';

import { ScheduleRowTime, useScheduleTimeWidth, useTightScheduleRow } from '@/components/schedule-row-time';
import { formatClockTime } from '@/domain/dates';
import { deadlineCaption } from '@/domain/deadline-caption';
import { lineWidth, longestWordWidth, titleLines } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { ListRow, Text, accessibilityLabelOf, useTextScale } from '@/ui';

import { HomeworkStateCaption } from '../work/homework-state-caption';
import type { HomeworkRowWords } from '../work/use-homework-row-state';
import { markToneOf, type DeadlineItem } from './deadline-model';
import { HomeworkTopics } from './homework-topics';

export type ScheduleHomeworkRowProps = {
  item: DeadlineItem;
  /** «фото не сдано», «новое» of it (`useHomeworkStates`). */
  state?: HomeworkRowWords;
  /** The server-corrected clock, for «просрочено». */
  now: number;
  onPress: (item: DeadlineItem) => void;
  /** «Сегодня», «Пт, 18 дек.»: the row stands in a list of many days, and its spoken name begins with the day. The panel of one day has none. */
  day?: string;
  /** The day is drawn too: this row is the first one of it (`dayOnce`). */
  showDay?: boolean;
  divider?: boolean;
  /** Horizontal padding of the row; 0 inside an already padded panel. */
  inset?: number;
};

/**
 * A homework among the lessons (102 · 4.11), the same in the list ahead and in the panel of its day: «до 23:59» where a lesson has its hour, then the
 * name — under it, small, the topics of one the teacher has named himself —, what the row says in «дз», «фото не сдано», and «0/2» on the right, grey as
 * there. The deadline itself is said once, on the left: nothing to say — no line.
 *
 * In the panel of a day there are also those that are not ahead: «выполнено» — no «Выполненные» stands over it, as in «дз», and without the word it was one
 * more thing to do —, «просрочено 2 дня» in red, and of one that is with the teacher nothing red: «сдано, ждёт проверки · после срока».
 */
export function ScheduleHomeworkRow({ item, state: words, now, onPress, day, showDay = true, divider, inset }: ScheduleHomeworkRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const { scale } = useTextScale();
  const large = useTightScheduleRow();
  const inList = day !== undefined;

  const tone = markToneOf(item, now);
  const state = tone === 'done' ? undefined : words;
  const late = tone === 'late' && !state?.running && !state?.settled;
  // What becomes of a deadline that is not ahead; «Проверяется…» stands in the place of it.
  const outcome = tone === 'due' || state?.running ? null : (state?.deadline ?? deadlineCaption(item.deadlineAt, tone === 'done', now, locale, m.common.deadline, zone).text);

  const time = format(m.common.schedule.dueBy, { time: formatClockTime(item.deadlineAt, locale, zone) });
  const done = format(m.common.numbers.doneOf, { done: item.solvedNumbers, total: item.totalNumbers });
  const progress = format(dict.schedule.nextUp.deadlineProgress, { solved: item.solvedNumbers, total: item.totalNumbers });

  const room = useNameRoom(inList, inset);
  const size = theme.typography.bodyStrong.fontSize * scale;
  const beside = room - theme.space.md - lineWidth(done, theme.typography.small.fontSize * scale);
  // «Логарифмические» has no room beside the figure on a small phone: it goes under the name, in words, as the seats of a lesson do.
  const tight = longestWordWidth(item.name, size) > beside;

  return (
    <ListRow
      title={titleLines(item.name, tight ? room : beside, size)}
      titleLines={large ? 5 : 3}
      subtitleNode={
        item.topics || state || outcome || tight ? (
          <View style={styles.lines}>
            <HomeworkTopics topics={item.topics} />
            {state ? (
              // Bold is what waits for the student; what runs, or is with the teacher, is muted.
              <HomeworkStateCaption state={state.text} calm={state.calm || state.running} deadline={outcome ?? undefined} tone={late ? 'attention' : 'muted'} />
            ) : outcome ? (
              <Text variant="small" color={late ? 'redText' : 'textMuted'}>
                {outcome}
              </Text>
            ) : null}
            {tight ? (
              <Text variant="small" color="textMuted" tabular>
                {progress}
              </Text>
            ) : null}
          </View>
        ) : undefined
      }
      left={<ScheduleRowTime inList={inList} withDue day={showDay ? day : undefined} time={time} />}
      right={
        tight ? undefined : (
          <Text variant="small" color="textMuted" tabular numberOfLines={1}>
            {done}
          </Text>
        )
      }
      divider={divider}
      inset={inset}
      onPress={() => onPress(item)}
      accessibilityLabel={accessibilityLabelOf([accessibilityLabelOf([day, time, item.label]), accessibilityLabelOf([state?.text, outcome]), progress], '. ')}
      testID={`schedule-deadline-${item.id}`}
    />
  );
}

/** What is left for the name and the figure beside the column of the time (`ScheduleRowTime`): of the page on a phone, of one of its two equal panels on a tablet. */
function useNameRoom(inList: boolean, inset: number | undefined): number {
  const { space, tablet } = useTheme();
  const { width } = useWindowDimensions();
  const column = useScheduleTimeWidth({ inList, withDue: true });
  const card = tablet ? (width - 2 * space.gutter - space.lg) / 2 : width - 2 * space.gutter;
  // A row that lies flat on the padding of its panel has as much of it around as one that brings its own.
  const padding = inset === undefined || inset === 0 ? space.card : inset;
  return card - 2 * padding - column - space.md;
}

const useStyles = makeStyles((t) => ({
  lines: { gap: t.space.xxxs },
}));
