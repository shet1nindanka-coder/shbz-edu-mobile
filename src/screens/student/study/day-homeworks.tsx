import { deadlineCaption } from '@/domain/deadline-caption';
import { formatClockTime } from '@/domain/dates';
import { keepLead } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { ListRow, Text } from '@/ui';

import { markToneOf, type DeadlineItem } from './deadline-model';

export type DayHomeworksProps = {
  /** Homeworks due on one day. */
  items: readonly DeadlineItem[];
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
 * caption over them: the title, «до 23:59» — or «просрочено …» in red, «выполнено» — and «1/3» on the right, grey as in «дз»: what is
 * wrong is said by the caption. The day itself is the title above the rows. A row opens its homework.
 */
export function DayHomeworks({ items, now, onOpenHomework, divided = false, inset }: DayHomeworksProps) {
  const { m, locale, zone } = useI18n();
  return (
    <>
      {items.map((item, index) => {
        const tone = markToneOf(item, now);
        const caption =
          tone === 'due'
            ? format(m.common.deadline.date, { date: formatClockTime(item.deadlineAt, locale, zone) })
            : deadlineCaption(item.deadlineAt, tone === 'done', now, locale, m.common.deadline, zone).text;
        const done = format(m.common.numbers.doneOf, { done: item.solvedNumbers, total: item.totalNumbers });
        return (
          <ListRow
            key={item.id}
            title={keepLead(item.label)}
            titleLines={3}
            // Here no «Выполненные» stands over a done one, as in «дз»: without the word its row was one more thing to do.
            subtitle={caption}
            subtitleTone={tone === 'late' ? 'attention' : 'muted'}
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
