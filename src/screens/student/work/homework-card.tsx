import type { HomeworkSummaryDto } from '@/api/types';
import { homeworkLabelWithTopics } from '@/domain/auto-title';
import { deadlineCaption } from '@/domain/deadline-caption';
import { format, useI18n } from '@/i18n';
import { ListRow, Text } from '@/ui';

import { isCheckRunning, isHomeworkCompleted } from './logic';
import { daysLeftText, deadlineTone, homeworkUrgency } from './sync-model';

export type HomeworkCardProps = {
  homework: HomeworkSummaryDto;
  /** Server-corrected "now" — the overdue caption never trusts the device clock alone. */
  nowMs: number;
  onOpen: (homework: HomeworkSummaryDto) => void;
  /** Hairline under the row; a `ListCard` switches it off on its last row. */
  divider?: boolean;
  /** Tablet: this homework is shown in the panel next to the list. */
  selected?: boolean;
};

/**
 * Row of the homework list (docs/spec/03-student-homework-lesson.md §1 H1; layout: docs/design/
 * glass-over-paper.md §7, principles 2 – 3): «ДЗ N · topics», ONE caption — the deadline, in red when it
 * has passed and in yellow when a day or less is left (93-sync-student §2.4, 94 R25), or the running check —
 * and the neutral fact «37/50» on the right. Days left and the numbers with mistakes are said to a screen
 * reader only. The whole row opens the homework; the numbers and their statuses live inside it.
 */
export function HomeworkCard({ homework, nowMs, onOpen, divider, selected }: HomeworkCardProps) {
  const { dict, m, locale, zone } = useI18n();

  // «ДЗ 2 · Логарифмы, Дроби»: every topic of the homework, numbered by the main one (91 §2.6).
  const title = homeworkLabelWithTopics(homework, dict.common);
  const completed = isHomeworkCompleted(homework);
  const deadline = deadlineCaption(homework.deadlineAt, completed, nowMs, locale, m.common.deadline, zone);
  // SPEC-GAP: the site list has no "check running" mark; `latestCheckStatus` exists in the mobile DTO for
  // the list, so a homework whose check is in flight says so with the site's own wording.
  const running = isCheckRunning(homework.latestCheckStatus);
  const caption = running ? dict.student.check.running : deadline.text;
  const done = format(m.common.numbers.doneOf, { done: homework.solvedCount, total: homework.totalNumbers });
  const daysLeft = homeworkUrgency(homework.deadlineAt, completed, nowMs, zone);
  const mistakes = Math.min(homework.mistakesCount, homework.solvedCount);
  const a11y = [
    format(m.studentWork.list.rowA11y, { title, caption, done }),
    daysLeft ? daysLeftText(daysLeft, dict.student.daysLeft, locale) : null,
    mistakes > 0 ? format(dict.student.deadlineList.withMistakes, { n: mistakes }) : null,
  ]
    .filter(Boolean)
    .join('. ');

  return (
    <ListRow
      title={title}
      titleLines={3}
      // A done homework sits under «Выполненные»: «выполнено» would repeat it (design §1 rule 4); it stays
      // in the accessible name.
      subtitle={completed && !running ? undefined : caption}
      right={
        <Text variant="small" color="textMuted" tabular numberOfLines={1}>
          {done}
        </Text>
      }
      subtitleTone={running ? 'muted' : deadlineTone(deadline.attention, daysLeft)}
      divider={divider}
      selected={selected}
      onPress={() => onOpen(homework)}
      accessibilityLabel={a11y}
      accessibilityHint={dict.student.submissions.open}
      testID={`homework-card-${homework.id}`}
    />
  );
}
