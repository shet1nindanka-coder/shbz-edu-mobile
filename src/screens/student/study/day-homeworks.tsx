import { View } from 'react-native';

import { deadlineCaption } from '@/domain/deadline-caption';
import { formatClockTime } from '@/domain/dates';
import { keepLead } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { ListRow, Text } from '@/ui';

import { HomeworkStateCaption } from '../work/homework-state-caption';
import { markToneOf, type DeadlineItem } from './deadline-model';
import { HomeworkTopics } from './homework-topics';
import type { HomeworkStates } from './use-homework-states';

export type DayHomeworksProps = {
  /** Homeworks due on one day. */
  items: readonly DeadlineItem[];
  /** «фото не сдано», «новое» of the homeworks (`useHomeworkStates`). */
  states?: HomeworkStates;
  /** The server-corrected clock, for «просрочено». */
  now: number;
  onOpenHomework: (item: DeadlineItem) => void;
  /** Something stands under the last row. */
  divided?: boolean;
  /** Horizontal padding of the rows; 0 inside an already padded sheet. */
  inset?: number;
};

/**
 * The homework deadlines of one calendar day as rows (the day panel of the schedule), after its lessons and without a
 * caption over them: the title — under it, small, the topics of one the teacher has named himself —, «до 23:59» — or «просрочено …» in red, «выполнено» —, before it what the row says in «дз», «фото не
 * сдано»; of one that is with the teacher nothing is red: «сдано, ждёт проверки · после срока»; and «1/3» on the right, grey as there: what is wrong is said by the caption. The day itself is the title above the rows. A row opens its homework.
 */
export function DayHomeworks({ items, states, now, onOpenHomework, divided = false, inset }: DayHomeworksProps) {
  const styles = useStyles();
  const { m, locale, zone } = useI18n();
  return (
    <>
      {items.map((item, index) => {
        const tone = markToneOf(item, now);
        const state = tone === 'done' ? undefined : states?.get(item.assignmentId);
        const deadline =
          state?.deadline ??
          (tone === 'due'
            ? format(m.common.deadline.date, { date: formatClockTime(item.deadlineAt, locale, zone) })
            : deadlineCaption(item.deadlineAt, tone === 'done', now, locale, m.common.deadline, zone).text);
        const caption = state?.running ? state.text : [state?.text, deadline].filter(Boolean).join(', ');
        const late = tone === 'late' && !state?.running && !state?.settled;
        const captionNode =
          state && !state.running ? (
            <HomeworkStateCaption state={state.text} calm={state.settled} deadline={deadline} tone={late ? 'attention' : 'muted'} />
          ) : (
            <Text variant="small" color={late ? 'redText' : 'textMuted'}>
              {caption}
            </Text>
          );
        const done = format(m.common.numbers.doneOf, { done: item.solvedNumbers, total: item.totalNumbers });
        return (
          <ListRow
            key={item.id}
            title={keepLead(item.name)}
            titleLines={3}
            // Here no «Выполненные» stands over a done one, as in «дз»: without the word its row was one more thing to do.
            subtitleNode={
              <View style={styles.lines}>
                <HomeworkTopics topics={item.topics} />
                {captionNode}
              </View>
            }
            right={
              <Text variant="small" color="textMuted" tabular numberOfLines={1}>
                {done}
              </Text>
            }
            inset={inset}
            divider={divided || index < items.length - 1}
            onPress={() => onOpenHomework(item)}
            accessibilityLabel={format(m.studentWork.list.rowA11y, { title: item.label, caption, done })}
            testID={`schedule-deadline-${item.id}`}
          />
        );
      })}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  lines: { gap: t.space.xxxs },
}));
