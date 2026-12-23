import type { LessonListItem } from '@/api/types';
import { formatClockTime } from '@/domain/dates';
import { keepTimes } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useTheme } from '@/theme';
import { Chip, ListRow, Spinner, accessibilityLabelOf } from '@/ui';

import { rowDateTime } from '../shared/row-date';
import { isUntimedLesson, lessonAudience, lessonChips, lessonTimeCaption } from './lessons-list-logic';

export type LessonRowProps = {
  lesson: LessonListItem;
  /** The row sits in «Сегодня»: the caption starts with the time instead of the whole date. */
  today: boolean;
  /** The list's server-corrected clock: the year of the date is left out within the current one. */
  now: number;
  /** The lesson the panel next to the list shows (tablet). */
  selected?: boolean;
  divider?: boolean;
  onPress: (lesson: LessonListItem) => void;
};

/**
 * One lesson of the list (docs/spec/05-teacher-lessons-plans.md §1.1 item 4, 93-sync-lessons §2.4; layout:
 * docs/design/glass-over-paper.md §1 rules 2 – 3, §1a): the title, ONE caption — when («17 нояб., 12:00»;
 * «время не назначено» in the attention colour) — and one element on the right: a mark when there is
 * something to notice — the count of failed plans in red, «Идёт» for the lesson that is going on, a spinner
 * while the AI still selects — else for whom, in grey («Илья Смирнов», an open lesson: «записано 3»). The words
 * behind the marks («ошибок: 2», «подбор идёт 1 / 3») and the audience a mark hides are the row's accessible
 * name. The whole row is pressed; the lesson's actions live on its board.
 */
export function LessonRow({ lesson, today, now, selected = false, divider, onPress }: LessonRowProps) {
  const { dict, m, locale, zone } = useI18n();
  const theme = useTheme();
  const common = dict.planner.common;
  const chips = lessonChips(lesson);

  // Any lesson without a start says «время не назначено» (the site's caption, 93-sync-lessons §2.4); only one
  // that still waits for its time asks for an action, so only its caption takes the attention colour. A
  // finished one is listed by its creation day, but that instant is never shown as its start.
  const untimed = isUntimedLesson(lesson);
  const time = lessonTimeCaption(lesson, today);
  const when =
    time.kind === 'none'
      ? common.noTimeShort
      : time.kind === 'clock'
        ? formatClockTime(time.at, locale, zone)
        : rowDateTime(time.at, now, locale, zone);
  // One fact per line (§1a): the caption is the time; for whom stands on the right when no mark takes it.
  const audience = lessonAudience(lesson, m.planner.lessonsList.signedUp);
  // The site's chip tooltip stays with the count for a screen reader.
  const errors = chips.errors !== null ? accessibilityLabelOf([format(common.errorsCount, { n: chips.errors }), common.errorsCountLessonHint]) : null;
  const selecting = chips.selecting ? format(dict.planner.lessonsList.selectionInProgress, chips.selecting) : null;
  const active = lesson.status === 'ACTIVE' ? dict.planner.lessonStatus.ACTIVE : null;

  // The label stands in the middle of the row, where the audience of the other rows stands.
  const right =
    chips.errors !== null ? (
      <Chip tone="red" icon="alert" label={String(chips.errors)} />
    ) : active ? (
      <Chip tone="accent" label={active} />
    ) : chips.selecting ? (
      <Spinner size={theme.sizes.icon.sm} color="accentSolid" />
    ) : undefined;

  return (
    <ListRow
      title={keepTimes(lesson.title)}
      // «Индивидуальное · Логарифмические уравнения» next to the student's name: the topic may take a third line.
      titleLines={3}
      subtitle={when}
      subtitleTone={untimed ? 'attention' : undefined}
      right={right}
      meta={audience ?? undefined}
      selected={selected}
      divider={divider}
      onPress={() => onPress(lesson)}
      accessibilityLabel={accessibilityLabelOf([
        format(m.planner.lessonsList.openLesson, { title: lesson.title }),
        when,
        audience,
        untimed ? dict.planner.lessonsList.assignTime : null,
        active,
        selecting,
        errors,
      ])}
      testID={`lesson-open-${lesson.id}`}
    />
  );
}
