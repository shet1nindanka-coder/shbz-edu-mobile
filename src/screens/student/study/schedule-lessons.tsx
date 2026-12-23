import type { ScheduleLessonDto } from '@/api/types';
import { ScheduleRowTime, useTightScheduleRow } from '@/components/schedule-row-time';
import { formatInZone } from '@/domain/dates';
import { keepNames, keepTimes, keepTogether } from '@/domain/keep-together';
import { lessonRowDay } from '@/domain/lesson-when';
import type { ScheduleListParts } from '@/domain/open-lesson';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { ListCard, ListCardTitle, ListRow, Text, useRowInset } from '@/ui';

import { joinFacts, lessonBadge, lessonMeta, lessonRowFacts, ownStateOf } from './schedule-model';

export type ScheduleLessonRowProps = {
  lesson: ScheduleLessonDto;
  onPress: (lesson: ScheduleLessonDto) => void;
  /** «Сегодня», «Пт, 18 дек.»: a list of many days names the day in the row; the panel of one day does not. */
  day?: string;
  /** The row stands under «Мои занятия»: nothing else has to say that the lesson is the student's own. */
  ownSaid?: boolean;
  divider?: boolean;
  /** Horizontal padding of the row; 0 inside an already padded panel. */
  inset?: number;
};

/**
 * One lesson (site `ScheduleLessonList`, after ClassPass / Mindbody): the day, the start time and the duration on the left, then
 * the name on the full width, «Идёт сейчас · Ведёт …» under it and the seats of an open lesson, «3/10», on the right. The name
 * leaves out the day and the time that stand beside it («Математика»). The state heads the caption instead of standing on the
 * right as a label: a label took a third of a phone's row and tore the title's words. A lesson that is over is muted; «Прошло»
 * is only spoken. The row opens a sheet with the action (design §7: a row does not carry buttons). The staff schedule draws its
 * rows the same way.
 */
export function ScheduleLessonRow({ lesson, onPress, day, ownSaid, divider, inset }: ScheduleLessonRowProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.card;
  const time = formatInZone(lesson.startsAt, 'time', locale, zone) ?? '';
  const duration = format(t.duration, { n: lesson.durationMinutes });
  const badge = lessonBadge(lesson);
  const own = ownStateOf(lesson);
  // Spoken always, also under «Мои занятия»: a row is told apart from the next one by itself.
  const states = [...new Set([badge, own])].map((key) => (key ? t[key] : null));
  const { lead, caption, seats } = lessonRowFacts(lesson, t, { ownSaid });
  const tight = useTightScheduleRow();
  const seatsText = seats ? format(m.common.numbers.doneOf, { done: seats.taken, total: seats.capacity }) : null;
  // A tight row has no width for «Ведёт Анна Петрова» in one piece: only the name holds together.
  // And the seats come there in words: «1/10» in a line of text would not say what it counts.
  const seatsWords = seats ? keepTogether(format(t.seats, seats)) : null;
  const facts = tight ? joinFacts([keepTimes(caption.replaceAll('\u00a0', ' ')) || null, seatsWords]) : caption;
  return (
    <ListRow
      title={keepTimes(lesson.nameNearTime)}
      titleLines={tight ? 5 : 3}
      subtitleNode={
        lead || facts ? (
          <Text variant="small" color="textMuted" numberOfLines={tight ? 5 : 3}>
            {lead ? (
              <Text variant="smallStrong" color={lead.green ? 'greenText' : 'label'} testID={`schedule-lesson-state-${lesson.id}`}>
                {keepTogether(lead.text)}
              </Text>
            ) : null}
            {lead && facts ? '\u00a0· ' : null}
            {keepNames(facts, lesson.teacherNames)}
          </Text>
        ) : undefined
      }
      left={<ScheduleRowTime day={day} time={time} duration={duration} />}
      right={
        seatsText && !tight ? (
          <Text variant="small" color="textMuted" tabular numberOfLines={1} testID={`schedule-lesson-seats-${lesson.id}`}>
            {seatsText}
          </Text>
        ) : undefined
      }
      style={lesson.status === 'FINISHED' ? styles.over : undefined}
      onPress={() => onPress(lesson)}
      divider={divider}
      inset={inset}
      accessibilityLabel={[day, time, duration, lesson.nameNearTime, lessonMeta(lesson, t), ...states].filter(Boolean).join(', ')}
      testID={`schedule-lesson-${lesson.id}`}
    />
  );
}

export type ScheduleLessonListProps = {
  /** Own lessons first, then the others; each part by time. */
  lessons: readonly ScheduleLessonDto[];
  /** The titles of the parts (`scheduleListParts`). */
  parts: ScheduleListParts;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  /** The server-corrected clock: «Сегодня» / «Завтра» of the rows. */
  now: number;
  testID: string;
};

/**
 * The lessons ahead: ONE card, the day in every row (owner 23.12.2026: no headings of days, no counts). Own lessons and the ones
 * to sign up for are two titled parts of it — mixed together the others' were taken for one's own; own lessons alone need no
 * title. In a tablet panel the rows lie flat on its padding, on the page they bring the card's.
 */
export function ScheduleLessonList({ lessons, parts, onOpenLesson, now, testID }: ScheduleLessonListProps) {
  const { dict, locale, zone } = useI18n();
  const inset = useRowInset();
  const groups = [
    { key: 'own', title: parts.own, lessons: lessons.filter((lesson) => lesson.enrolled) },
    { key: 'other', title: parts.other, lessons: lessons.filter((lesson) => !lesson.enrolled) },
  ];
  const last = lessons.filter((lesson) => !lesson.enrolled).at(-1) ?? lessons.at(-1);
  return (
    // The spoken name of the whole list: what the titles inside do not say.
    <ListCard accessibilityLabel={dict.schedule.sections.upcoming} testID={testID}>
      {groups.flatMap((group) =>
        group.lessons.length === 0
          ? []
          : [
              group.title ? (
                <ListCardTitle key={group.key} testID={`schedule-part-${group.key}`}>
                  {group.title}
                </ListCardTitle>
              ) : null,
              ...group.lessons.map((lesson) => (
                <ScheduleLessonRow
                  key={lesson.id}
                  lesson={lesson}
                  day={lessonRowDay(lesson.startsAt, now, locale, dict.schedule.calendar, zone)}
                  ownSaid={group.title !== null}
                  onPress={onOpenLesson}
                  // The row over the second title keeps its hairline.
                  divider={lesson !== last}
                  inset={inset}
                />
              )),
            ],
      )}
    </ListCard>
  );
}

const useStyles = makeStyles(() => ({
  over: { opacity: 0.75 },
}));
