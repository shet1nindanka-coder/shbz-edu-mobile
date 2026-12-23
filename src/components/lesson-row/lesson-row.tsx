import type { LessonListItem } from '@/api/types';
import { keepTimes } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useTheme } from '@/theme';
import { Chip, ListRow, Spinner, accessibilityLabelOf } from '@/ui';

import { lessonRowView, type LessonRowMark } from './logic';

export type LessonRowBaseProps = {
  /** The name of the row (`lessonRowName`): the student, «Математика» or the teacher's own title. */
  title: string;
  /** ONE caption: when; «время не назначено»; an open lesson nobody has signed up for says so after its time. */
  caption: string;
  /** The caption asks for an action («время не назначено»): the attention colour. */
  attention?: boolean;
  /** One element on the right: the red count of failed picks, «Идёт», the spinner of the AI. */
  mark: LessonRowMark;
  /** In its place when there is none: for whom, «Завершено». */
  meta?: string | null;
  accessibilityLabel: string;
  /** 0 — the row lies on the padding of a panel. */
  inset?: number;
  selected?: boolean;
  divider?: boolean;
  onPress: () => void;
  testID?: string;
};

/** The look of a lesson in every list of the staff (98 §3.5); what it says comes from the caller. */
export function LessonRowBase({ title, caption, attention = false, mark, meta, accessibilityLabel, inset, selected, divider, onPress, testID }: LessonRowBaseProps) {
  const theme = useTheme();
  const { dict } = useI18n();
  return (
    <ListRow
      title={keepTimes(title)}
      // «Открытое занятие · Производная и исследование функций»: the topic may take a third line.
      titleLines={3}
      subtitle={caption}
      subtitleLines={2}
      subtitleTone={attention ? 'attention' : undefined}
      right={
        mark?.kind === 'errors' ? (
          <Chip tone="red" icon="alert" label={String(mark.count)} />
        ) : mark?.kind === 'status' ? (
          <Chip tone="accent" label={dict.planner.lessonStatus[mark.status]} />
        ) : mark?.kind === 'selecting' ? (
          <Spinner size={theme.sizes.icon.sm} color="accentSolid" />
        ) : undefined
      }
      meta={meta ?? undefined}
      inset={inset}
      selected={selected}
      divider={divider}
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      testID={testID}
    />
  );
}

export type LessonRowProps = {
  lesson: LessonListItem;
  /** The list's server-corrected clock: «сегодня», «завтра» of the caption. */
  now: number;
  /** The row stands under «Прошедшие занятия»: that it is over needs no word. */
  past?: boolean;
  /** The lesson the panel next to the list shows (tablet). */
  selected?: boolean;
  inset?: number;
  divider?: boolean;
  onPress: (lesson: LessonListItem) => void;
  testID?: string;
};

/**
 * One lesson of `planner.listLessons` — in «занятия» and in «Ближайшие занятия» of the overview. An auto-titled lesson of one
 * student is his name — the whole list would read «Математика» — else the title without its own day and time. Whatever is
 * left out is the row's accessible name, with the full title. The whole row is pressed; the lesson's actions live on its
 * board.
 */
export function LessonRow({ lesson, now, past, selected, inset, divider, onPress, testID }: LessonRowProps) {
  const { dict, m, locale, zone } = useI18n();
  const view = lessonRowView(lesson, { now, past, locale, t: dict.planner, zone });
  return (
    <LessonRowBase
      title={view.title}
      caption={view.caption}
      attention={view.attention}
      mark={view.mark}
      meta={view.meta}
      accessibilityLabel={accessibilityLabelOf([format(m.planner.lessonsList.openLesson, { title: lesson.title }), ...view.spoken])}
      inset={inset}
      selected={selected}
      divider={divider}
      onPress={() => onPress(lesson)}
      testID={testID ?? `lesson-open-${lesson.id}`}
    />
  );
}
