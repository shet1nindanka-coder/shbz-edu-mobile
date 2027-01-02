import { View } from 'react-native';

import type { AiMode, HomeworkSummaryDto } from '@/api/types';
import { homeworkLabelWithTopics } from '@/domain/auto-title';
import { formatDayMonth } from '@/domain/dates';
import { deadlineCaption } from '@/domain/deadline-caption';
import { doneDayText } from '@/domain/done-homeworks';
import { capitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import type { HomeworkNews } from '@/screens/shell';
import { makeStyles } from '@/theme';
import { ListRow, Text } from '@/ui';

import { HomeworkStateCaption } from './homework-state-caption';
import { isHomeworkCompleted } from './logic';
import { daysLeftText, deadlineTone, homeworkTitles, homeworkUrgency } from './sync-model';
import { useHomeworkRowWords } from './use-homework-row-state';

/** What the row reads of a homework. */
export type HomeworkCardHomework = Parameters<typeof homeworkLabelWithTopics>[0] &
  Pick<
    HomeworkSummaryDto,
    'id' | 'createdAt' | 'deadlineAt' | 'totalNumbers' | 'solvedCount' | 'mistakesCount' | 'photosCount' | 'photosReviewed' | 'sentWithoutAi' | 'handedIn' | 'latestCheckStatus' | 'numbers'
  >;

export type HomeworkCardProps<T extends HomeworkCardHomework> = {
  homework: T;
  /** Who checks what he sends (`GetHomeworksResponse.aiMode`): without the AI attached photos are handed in. */
  aiMode: AiMode;
  /** Server-corrected "now" — the overdue caption never trusts the device clock alone. */
  nowMs: number;
  onOpen: (homework: T) => void;
  /** What the bell has unread about it (`useHomeworkNews`). */
  news?: HomeworkNews;
  /** Hairline under the row; a `ListCard` switches it off on its last row. */
  divider?: boolean;
  /** Tablet: this homework is shown in the panel next to the list. */
  selected?: boolean;
  /** Lit for a moment: an overdue row «Просрочено: 3» of «Обзор» has just led to. */
  lit?: boolean;
  /** Horizontal padding of the row (`ListRow`): 0 in a panel that is padded itself. */
  inset?: number;
  testID?: string;
};

/**
 * Row of the homework list (docs/spec/03-student-homework-lesson.md §1 H1; layout: docs/design/
 * glass-over-paper.md §7, principles 2 – 3): «ДЗ N · topics», ONE caption — the deadline, in red when it
 * has passed and in yellow when a day or less is left (93-sync-student §2.4, 94 R25), or in its place the running check and «сдано, ждёт проверки»;
 * before it stands a state that waits for the student, «фото не сдано», «перерешать», «новый результат», «новое», «изменено», «можно сдать» or «можно досдать» of an
 * overdue one (design §1a), or, calm, the reason why nothing is to be done, «ошибка в условии», and «1 фото у учителя» of a large homework, whose deadline
 * keeps its colour (102 · 9.13) — and the neutral fact «37/50» on
 * the right, or the day of one that is done: «14 дек.», «до 30 дек.» while it is ahead (`doneDayText`). A homework with a name of the teacher's own has the name alone in bold and its topics grey under it: in one bold title
 * the two read as two homeworks (Полина, Саша). Days left and the numbers with mistakes are said to a screen reader only. The whole row opens the homework; the
 * numbers and their statuses live inside it.
 */
export function HomeworkCard<T extends HomeworkCardHomework>({ homework, aiMode, nowMs, onOpen, news, divider, selected, lit = false, inset, testID }: HomeworkCardProps<T>) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();

  // «ДЗ 2 · Логарифмы, Дроби»: every topic of the homework, numbered by the main one (91 §2.6).
  const title = homeworkLabelWithTopics(homework, dict.common);
  const completed = isHomeworkCompleted(homework);
  // With its hour, as on the page of the homework: «до понедельника» leaves a day of doubt.
  const deadline = deadlineCaption(homework.deadlineAt, completed, nowMs, locale, m.common.deadline, zone, { withTime: true });
  // SPEC-GAP: the site list has no "check running" mark; `latestCheckStatus` exists in the mobile DTO for
  // the list, so a homework whose check is in flight says so with the site's own wording.
  const state = useHomeworkRowWords([homework], aiMode)(homework, news, nowMs);
  const running = state?.running === true;
  const words = running ? null : (state?.text ?? null);
  // Of one that was sent late only that is said, and not in red.
  const due = state?.deadline ?? deadline.text;
  const caption = running ? state.text : [words, due].filter(Boolean).join(', ');
  const own = homework.title?.trim() ? homeworkTitles(homework, dict.common) : null;
  const done = format(m.common.numbers.doneOf, { done: homework.solvedCount, total: homework.totalNumbers });
  // «2/2» says nothing of a done one, and after a year forty of them had the same names: its day stands there (round 9). The figure is still said.
  const daysLeft = homeworkUrgency(homework.deadlineAt, completed, nowMs, zone);
  // What was sent asks for nothing before its deadline, however near it is.
  const tone = state?.settled ? 'muted' : deadlineTone(deadline.attention, daysLeft);
  const mistakes = Math.min(homework.mistakesCount, homework.solvedCount);
  const spokenDay = homework.deadlineAt === null
    ? capitalized(format(dict.students.review.issuedOn, { date: formatDayMonth(homework.createdAt, locale, zone, nowMs) }))
    : format(dict.planner.homeworkPlans.board.deadline, { date: formatDayMonth(homework.deadlineAt, locale, zone, nowMs) });
  const a11y = [
    // The day comes after the state and «выполнено», not in their place: what the row shows is said whole.
    format(m.studentWork.list.rowA11y, { title, caption: completed && !running ? `${caption}. ${spokenDay}` : caption, done }),
    daysLeft ? daysLeftText(daysLeft, dict.student.daysLeft, locale) : null,
    mistakes > 0 ? format(dict.student.deadlineList.withMistakes, { n: mistakes }) : null,
  ]
    .filter(Boolean)
    .join('. ');

  // A done homework sits under «Выполненные»: «выполнено» would repeat it (design §1 rule 4); it stays
  // in the accessible name.
  const line = completed && !running ? undefined : caption;
  const stateLine = words ? <HomeworkStateCaption state={words} calm={state?.calm} deadline={completed ? undefined : due} tone={tone} /> : undefined;
  const lineTone = running ? 'muted' : tone;

  const row = (
    <ListRow
      title={own?.title ?? title}
      titleLines={3}
      subtitle={line}
      right={
        <Text variant="small" color="textMuted" tabular numberOfLines={1}>
          {completed && !running ? doneDayText(homework, { now: nowMs, by: m.common.deadline.date, locale, zone }) : done}
        </Text>
      }
      subtitleTone={lineTone}
      subtitleNode={
        own?.subtitle ? (
          <View style={styles.captions}>
            <Text variant="small" color="textMuted" numberOfLines={2} testID={`homework-topics-${homework.id}`}>
              {own.subtitle}
            </Text>
            {stateLine ??
              (line ? (
                <Text variant="small" color={lineTone === 'attention' ? 'redText' : lineTone === 'warning' ? 'yellowText' : 'textMuted'} numberOfLines={1}>
                  {line}
                </Text>
              ) : null)}
          </View>
        ) : (
          stateLine
        )
      }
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
  captions: { gap: t.space.xxxs },
  // Of the colour of the row that has led here, and off the edges of the card: a fill of the whole row stuck out of its round
  // corners, and on a tablet it was the fill of the selected one.
  lit: { position: 'absolute', top: t.space.xxs, bottom: t.space.xxs, left: t.space.sm, right: t.space.sm, borderRadius: t.radii.md, backgroundColor: t.colors.dangerBg },
  litFlat: { left: -t.space.sm, right: -t.space.sm },
}));
