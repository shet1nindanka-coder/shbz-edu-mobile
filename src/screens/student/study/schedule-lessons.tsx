import { Fragment } from 'react';
import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { formatInZone } from '@/domain/dates';
import { keepNames, keepTimes, keepTogether } from '@/domain/keep-together';
import { groupByDay } from '@/domain/schedule-view';
import { capitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { ListCard, ListRow, SectionCaption, Text, useRowInset } from '@/ui';

import { lessonBadge, lessonMeta, lessonRowFacts, relativeDay } from './schedule-model';

export type ScheduleLessonRowProps = {
  lesson: ScheduleLessonDto;
  onPress: (lesson: ScheduleLessonDto) => void;
  divider?: boolean;
  /** Horizontal padding of the row; 0 inside an already padded panel. */
  inset?: number;
};

/**
 * One lesson (site `ScheduleLessonList`, after ClassPass / Mindbody): the start time and the duration on the left, then
 * the title on the full width, «Идёт сейчас · Ведёт …» under it and the seats of an open lesson, «3/10», on the right.
 * The state heads the caption instead of standing on the right as a label: a label took a third of a phone's row and
 * tore the title's words. A lesson that is over is muted; «Прошло» and the student's own state are in the sheet and the
 * accessible name. The row opens a sheet with the action (design §7: a row does not carry buttons). The staff schedule
 * draws its rows the same way.
 */
export function ScheduleLessonRow({ lesson, onPress, divider, inset }: ScheduleLessonRowProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.card;
  const time = formatInZone(lesson.startsAt, 'time', locale, zone) ?? '';
  const duration = format(t.duration, { n: lesson.durationMinutes });
  const meta = lessonMeta(lesson, t);
  const badge = lessonBadge(lesson);
  const { lead, caption, seats } = lessonRowFacts(lesson, t);
  return (
    <ListRow
      title={keepTimes(lesson.title)}
      titleLines={3}
      subtitleNode={
        lead || caption ? (
          <Text variant="small" color="textMuted" numberOfLines={3}>
            {lead ? (
              <Text variant="smallStrong" color={lead.green ? 'greenText' : 'label'} testID={`schedule-lesson-state-${lesson.id}`}>
                {keepTogether(lead.text)}
              </Text>
            ) : null}
            {lead && caption ? '\u00a0· ' : null}
            {keepNames(caption, lesson.teacherNames)}
          </Text>
        ) : undefined
      }
      left={
        <View style={styles.time}>
          <Text variant="bodyBold" tabular numberOfLines={1}>
            {time}
          </Text>
          <Text variant="caption" color="textMuted" tabular numberOfLines={1}>
            {duration}
          </Text>
        </View>
      }
      right={
        seats ? (
          <Text variant="small" color="textMuted" tabular numberOfLines={1} testID={`schedule-lesson-seats-${lesson.id}`}>
            {format(m.common.numbers.doneOf, { done: seats.taken, total: seats.capacity })}
          </Text>
        ) : undefined
      }
      style={lesson.status === 'FINISHED' ? styles.over : undefined}
      onPress={() => onPress(lesson)}
      divider={divider}
      inset={inset}
      accessibilityLabel={[time, duration, lesson.title, meta, badge ? t[badge] : null].filter(Boolean).join(', ')}
      testID={`schedule-lesson-${lesson.id}`}
    />
  );
}

/** «Сегодня, понедельник, 8 декабря» / «вторник, 9 декабря» — the caption of a day of a list. */
export function useDayHeading(now: number): (dayKey: string, instant: string) => string {
  const { dict, locale, zone } = useI18n();
  return (dayKey, instant) => {
    const weekday = formatInZone(instant, 'weekday', locale, zone) ?? '';
    const date = formatInZone(instant, 'dayMonth', locale, zone) ?? '';
    const label = weekday ? `${weekday}, ${date}` : date;
    const relative = relativeDay(dayKey, now, zone, dict.schedule.calendar);
    return relative ? `${relative}, ${label}` : capitalized(label);
  };
}

export type ScheduleLessonListProps = {
  /** The list's title with its count («Мои занятия · 2»). */
  title: string;
  lessons: readonly ScheduleLessonDto[];
  emptyText: string;
  /** An explaining line under the title, shown only with hints on («Занятия выбранного дня — в панели дня»). */
  hint?: string | null;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  /** The server-corrected clock: «Сегодня» / «Завтра» of the day captions. */
  now: number;
  testID: string;
};

/** A list under the calendar: lessons grouped by device-zone day, a caption per day (as Google Calendar's schedule view). */
export function ScheduleLessonList({ title, lessons, emptyText, hint, onOpenLesson, now, testID }: ScheduleLessonListProps) {
  const styles = useStyles();
  const { zone } = useI18n();
  const heading = useDayHeading(now);
  // In a tablet panel the rows lie flat on its padding (no second indent); on the page they bring the card's. The
  // captions stand on the same edge as the rows.
  const inset = useRowInset();
  const flush = inset === 0 ? styles.flush : null;
  const groups = groupByDay(lessons, (lesson) => new Date(lesson.startsAt), zone);
  return (
    <View style={styles.section} testID={testID}>
      <Text variant="sectionTitle" accessibilityRole="header" style={[styles.title, flush]}>
        {title}
      </Text>
      {hint ? (
        <Hint>
          <Text variant="hint" color="textMuted" style={[styles.hint, flush]} testID={`${testID}-hint`}>
            {hint}
          </Text>
        </Hint>
      ) : null}
      {groups.length === 0 ? (
        <ListCard>
          <ListRow title={emptyText} titleLines={3} inset={inset} testID={`${testID}-empty`} />
        </ListCard>
      ) : (
        groups.map((group) => (
          <Fragment key={group.dayKey}>
            <SectionCaption testID={`${testID}-day-${group.dayKey}`} style={flush}>{heading(group.dayKey, group.items[0]?.startsAt ?? '')}</SectionCaption>
            <ListCard>
              {group.items.map((lesson, index) => (
                <ScheduleLessonRow key={lesson.id} lesson={lesson} onPress={onOpenLesson} divider={index < group.items.length - 1} inset={inset} />
              ))}
            </ListCard>
          </Fragment>
        ))
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  // Wide enough for «18:00» and «90 мин» at the same width in every row.
  time: { minWidth: t.sizes.control.lg + t.space.md },
  over: { opacity: 0.75 },
  section: { gap: t.space.xs },
  title: { paddingHorizontal: t.space.xxs, paddingTop: t.space.xs },
  hint: { paddingHorizontal: t.space.xxs },
  flush: { paddingHorizontal: 0 },
}));
