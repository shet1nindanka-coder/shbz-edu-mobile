import { View } from 'react-native';

import type { HomeworkSummaryDto } from '@/api/types';
import { homeworkLabelWithTopics } from '@/domain/auto-title';
import { deadlineCaption } from '@/domain/deadline-caption';
import { format, useI18n } from '@/i18n';
import type { HomeworkNews } from '@/screens/shell';
import { makeStyles } from '@/theme';
import { ListRow, Text } from '@/ui';

import { HomeworkStateCaption } from './homework-state-caption';
import { homeworkRowState, isHomeworkCompleted } from './logic';
import { daysLeftText, deadlineTone, homeworkUrgency } from './sync-model';

/** What the row reads of a homework. */
export type HomeworkCardHomework = Parameters<typeof homeworkLabelWithTopics>[0] &
  Pick<HomeworkSummaryDto, 'id' | 'deadlineAt' | 'totalNumbers' | 'solvedCount' | 'mistakesCount' | 'photosCount' | 'latestCheckStatus'>;

export type HomeworkCardProps<T extends HomeworkCardHomework> = {
  homework: T;
  /** Server-corrected "now" — the overdue caption never trusts the device clock alone. */
  nowMs: number;
  onOpen: (homework: T) => void;
  /** What the bell has unread about it (`useHomeworkNews`). */
  news?: HomeworkNews;
  /** Hairline under the row; a `ListCard` switches it off on its last row. */
  divider?: boolean;
  /** Tablet: this homework is shown in the panel next to the list. */
  selected?: boolean;
  /** Lit for a moment: the row a line over the list has just led to. */
  lit?: boolean;
  /** Horizontal padding of the row (`ListRow`): 0 in a panel that is padded itself. */
  inset?: number;
  testID?: string;
};

/**
 * Row of the homework list (docs/spec/03-student-homework-lesson.md §1 H1; layout: docs/design/
 * glass-over-paper.md §7, principles 2 – 3): «ДЗ N · topics», ONE caption — the deadline, in red when it
 * has passed and in yellow when a day or less is left (93-sync-student §2.4, 94 R25), or the running check; before it stands a
 * state that waits for the student, «фото не отправлено», «новое» or «изменено» (design §1a) — and the neutral fact «37/50» on
 * the right. Days left and the numbers with mistakes are said to a screen reader only. The whole row opens the homework; the
 * numbers and their statuses live inside it.
 */
export function HomeworkCard<T extends HomeworkCardHomework>({ homework, nowMs, onOpen, news, divider, selected, lit = false, inset, testID }: HomeworkCardProps<T>) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();

  // «ДЗ 2 · Логарифмы, Дроби»: every topic of the homework, numbered by the main one (91 §2.6).
  const title = homeworkLabelWithTopics(homework, dict.common);
  const completed = isHomeworkCompleted(homework);
  // With its hour, as on the page of the homework: «до понедельника» leaves a day of doubt.
  const deadline = deadlineCaption(homework.deadlineAt, completed, nowMs, locale, m.common.deadline, zone, { withTime: true });
  // SPEC-GAP: the site list has no "check running" mark; `latestCheckStatus` exists in the mobile DTO for
  // the list, so a homework whose check is in flight says so with the site's own wording.
  const state = homeworkRowState(homework, news);
  const running = state === 'running';
  const words = state === null || state === 'running' ? null : { unsent: m.studentWork.list.unsent, new: m.studentWork.list.isNew, changed: m.studentWork.list.changed }[state];
  const caption = running ? dict.student.check.running : [words, deadline.text].filter(Boolean).join(', ');
  const done = format(m.common.numbers.doneOf, { done: homework.solvedCount, total: homework.totalNumbers });
  const daysLeft = homeworkUrgency(homework.deadlineAt, completed, nowMs, zone);
  const tone = deadlineTone(deadline.attention, daysLeft);
  const mistakes = Math.min(homework.mistakesCount, homework.solvedCount);
  const a11y = [
    format(m.studentWork.list.rowA11y, { title, caption, done }),
    daysLeft ? daysLeftText(daysLeft, dict.student.daysLeft, locale) : null,
    mistakes > 0 ? format(dict.student.deadlineList.withMistakes, { n: mistakes }) : null,
  ]
    .filter(Boolean)
    .join('. ');

  const row = (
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
      subtitleTone={running ? 'muted' : tone}
      subtitleNode={words ? <HomeworkStateCaption state={words} deadline={completed ? undefined : deadline.text} tone={tone} /> : undefined}
      divider={divider}
      selected={selected}
      inset={inset}
      onPress={() => onOpen(homework)}
      accessibilityLabel={a11y}
      accessibilityHint={dict.student.submissions.open}
      testID={testID ?? `homework-card-${homework.id}`}
    />
  );
  return (
    <View>
      {lit ? <View pointerEvents="none" style={[styles.lit, inset === 0 ? styles.litFlat : null]} testID={`homework-lit-${homework.id}`} /> : null}
      {row}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // Of the colour of the line that has led here, and off the edges of the card: a fill of the whole row stuck out of its round
  // corners, and on a tablet it was the fill of the selected one.
  lit: { position: 'absolute', top: t.space.xxs, bottom: t.space.xxs, left: t.space.sm, right: t.space.sm, borderRadius: t.radii.md, backgroundColor: t.colors.dangerBg },
  litFlat: { left: -t.space.sm, right: -t.space.sm },
}));
