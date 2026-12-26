import type { HomeworkPlanBoardModel } from '@/api/types';
import { shortDateTime, weekdayShort } from '@/domain/dates';
import { keepWhen } from '@/domain/keep-together';
import { shortStudentNames } from '@/domain/teacher-attention';
import { zonedParts } from '@/domain/time-zone';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useTheme } from '@/theme';
import { Icon, ListCard, ListRow } from '@/ui';

import { givenHomework } from '../drafts/drafts-logic';

export type LessonHomeworkRowsProps = {
  /** The drafts made from this lesson (`useLessonHomework`), the newest first; never empty. */
  plans: readonly HomeworkPlanBoardModel[];
  /** In the footer of a tablet panel the rows lie on its padding; on the page they are a card. */
  flat: boolean;
  /** The board's clock: the year of a deadline. */
  now: number;
};

/**
 * What homework was made from this lesson, over its button: «ДЗ выдано: Артём, Кирилл, Полина» and until when, for whom it is still
 * a draft, or that nobody has seen it yet. A press opens the draft. Who has the homework is what the server says now, so one
 * that was cancelled leaves the row.
 */
export function LessonHomeworkRows({ plans, flat, now }: LessonHomeworkRowsProps) {
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { m, locale, zone } = useI18n();
  const t = m.planner.lessonBoard.homework;

  const rows = plans.map((plan, index) => {
    const { issued, drafted } = givenHomework(plan);
    const names = (of: readonly string[]) => shortStudentNames(of).join(', ');
    const title = issued.length > 0 ? format(t.issued, { names: names(issued) }) : plan.participants.length > 1 ? t.draftMany : t.draftSolo;
    const until = plan.deadlineAt
      ? format(t.until, { when: keepWhen(`${weekdayShort(zonedParts(plan.deadlineAt, zone).weekday, locale)}, ${shortDateTime(plan.deadlineAt, locale, zone, now)}`) })
      : null;
    const caption = issued.length === 0 ? null : drafted.length > 0 ? format(t.drafted, { names: names(drafted) }) : until;
    return (
      <ListRow
        key={plan.id}
        left={<Icon name="notebookPen" size={theme.sizes.icon.md} color="textMuted" />}
        title={title}
        titleLines={3}
        subtitle={caption ?? undefined}
        subtitleLines={2}
        chevron
        divider={index < plans.length - 1}
        inset={flat ? 0 : undefined}
        onPress={() => navigation.open({ screen: 'planner.draftBoard', planId: plan.id })}
        testID={`lesson-homework-${plan.id}`}
      />
    );
  });
  return flat ? <>{rows}</> : <ListCard testID="lesson-homework">{rows}</ListCard>;
}
