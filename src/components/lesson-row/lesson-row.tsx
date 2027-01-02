import { View } from 'react-native';

import type { LessonListItem } from '@/api/types';
import { factsOf, nameLines } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useRole } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Chip, FactLine, ListRow, Spinner, Text, accessibilityLabelOf } from '@/ui';

import { lessonRowView, type LessonRowMark } from './logic';

/** What a phone's line of the row holds of the name: a student's name may stand at its right edge («Софья Орлова»). */
const ROW_NAME_LINE = 22;

export type LessonRowBaseProps = {
  /** The name of the row (`lessonRowName`): the student, «Математика» or the teacher's own title. */
  title: string;
  /**
   * When; «время не назначено»; an open lesson nobody has signed up for says so after its time, a marked one — with whom it is, one of
   * the coming week — that it, or some of its students, have no numbers yet.
   */
  caption: string;
  /** The first fact of the caption asks for an action («время не назначено»): the attention colour, and of that fact alone. */
  attention?: boolean;
  /** «ИИ не подобрал номера · 3 ученика»: a red chip under the caption — a triangle with a bare figure said nothing. */
  errors?: string | null;
  /** One element on the right: «Идёт», the spinner of the AI. */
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
export function LessonRowBase({ title, caption, attention = false, errors, mark, meta, accessibilityLabel, inset, selected, divider, onPress, testID }: LessonRowBaseProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict } = useI18n();
  const facts = factsOf(caption);
  // «ведёт Анна Петрова» after it is nothing to act on.
  const mixed = attention && facts.length > 1;
  return (
    <ListRow
      title={nameLines(title, { fits: ROW_NAME_LINE })}
      // «Открытое занятие» / «Производная и исследование функций»: the topic may take a third line.
      titleLines={3}
      subtitle={caption}
      subtitleLines={2}
      subtitleTone={attention ? 'attention' : undefined}
      subtitleNode={
        errors || mixed ? (
          <View style={styles.caption}>
            <FactLine
              facts={
                mixed
                  ? [
                      <Text key="attention" variant="small" color="redText">
                        {facts[0]}
                      </Text>,
                      ...facts.slice(1),
                    ]
                  : facts
              }
              color={attention && !mixed ? 'redText' : 'textMuted'}
              factLines={2}
            />
            {errors ? <Chip tone="red" label={errors} lines={2} /> : null}
          </View>
        ) : undefined
      }
      right={
        mark?.kind === 'status' ? (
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
  /** So many of its picks were lost (`useLostPicks`): an error, not a spinner. */
  lost?: number;
  /** So many of its students have no numbers yet (`useMissingNumbers`): «у 1 нет номеров». */
  missing?: number;
  /** The lesson the panel next to the list shows (tablet). */
  selected?: boolean;
  inset?: number;
  divider?: boolean;
  onPress: (lesson: LessonListItem) => void;
  testID?: string;
};

/**
 * One lesson of `planner.listLessons` in «занятия». An auto-titled lesson of one student is his name — the whole list would
 * read «Математика» — else the title without its own day and time. Whatever is left out is the row's accessible name, with
 * the full title. The whole row is pressed; the lesson's actions live on its board. The developer sees the lessons of every teacher:
 * his rows end with who leads them.
 */
export function LessonRow({ lesson, now, past, lost, missing, selected, inset, divider, onPress, testID }: LessonRowProps) {
  const { dict, m, locale, zone } = useI18n();
  const developer = useRole() === 'DEVELOPER';
  const texts = m.common.lesson;
  const view = lessonRowView(lesson, { now, past, lost, missing, locale, t: dict.planner, noNumbers: texts.noNumbers, until: m.common.schedule.until, texts, leaders: developer ? texts : undefined, zone });
  return (
    <LessonRowBase
      title={view.title}
      caption={view.caption}
      attention={view.attention}
      errors={view.errors}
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

const useStyles = makeStyles((t) => ({
  caption: { gap: t.space.xxs, alignItems: 'flex-start' },
}));
