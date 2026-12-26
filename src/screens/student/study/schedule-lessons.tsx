import { View } from 'react-native';

import type { ScheduleLessonDto } from '@/api/types';
import { SCHEDULE_NAME_LINE, ScheduleRowTime, SeatsFigure, useTightScheduleRow } from '@/components/schedule-row-time';
import { formatInZone } from '@/domain/dates';
import { keepNames, keepTimes, keepTogether, nameLines } from '@/domain/keep-together';
import { lessonRowDay } from '@/domain/lesson-when';
import type { ScheduleListParts } from '@/domain/open-lesson';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, ListCard, ListCardTitle, ListRow, PressableScale, Text, useRowInset } from '@/ui';

import { joinFacts, lessonBadge, lessonMeta, lessonRowFacts, oneToOne, ownStateOf, type ScheduleListRow } from './schedule-model';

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
 * the name on the full width, the state and under it the facts — «Идёт сейчас», «Ведёт …» — and the seats of an open lesson,
 * people and «3/10», on the right. The name leaves out the day and the time that stand beside it («Математика»). The state is a
 * line of its own over the facts, not a label on the right: a label took a third of a phone's row and tore the title's words,
 * and joined to the facts by a dot it left the dot hanging where they wrapped. A lesson that is over is muted; «Прошло»
 * is only spoken. The row opens a sheet with the action (design §7: a row does not carry buttons). The staff schedule draws its
 * rows the same way.
 */
export function ScheduleLessonRow({ lesson, onPress, day, ownSaid, divider, inset }: ScheduleLessonRowProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = { ...dict.schedule.card, individual: m.student.schedule.individual };
  const time = formatInZone(lesson.startsAt, 'time', locale, zone) ?? '';
  const duration = format(t.duration, { n: lesson.durationMinutes });
  const badge = lessonBadge(lesson);
  const own = ownStateOf(lesson);
  // Spoken always, also under «Мои занятия»: a row is told apart from the next one by itself.
  const states = [...new Set([badge, own])].map((key) => (key ? t[key] : null));
  const { lead, caption, seats } = lessonRowFacts(lesson, t, { ownSaid });
  const tight = useTightScheduleRow();
  // A tight row has no width for «Ведёт Анна Петрова» in one piece: only the name holds together.
  // And the seats come there in words: «1/10» in a line of text would not say what it counts.
  const seatsWords = seats ? keepTogether(format(t.seats, seats)) : null;
  const facts = tight ? joinFacts([keepTimes(caption.replaceAll('\u00a0', ' ')) || null, seatsWords]) : caption;
  return (
    <ListRow
      title={nameLines(lesson.nameNearTime, { fits: SCHEDULE_NAME_LINE })}
      titleLines={tight ? 5 : 3}
      subtitleNode={
        lead || facts ? (
          <View>
            {lead ? (
              <Text variant="smallStrong" color={lead.green ? 'greenText' : 'label'} numberOfLines={tight ? 3 : 2} testID={`schedule-lesson-state-${lesson.id}`}>
                {lead.text}
              </Text>
            ) : null}
            {facts ? (
              <Text variant="small" color="textMuted" numberOfLines={tight ? 5 : 3}>
                {keepNames(facts, lesson.teacherNames)}
              </Text>
            ) : null}
          </View>
        ) : undefined
      }
      left={<ScheduleRowTime day={day} time={time} duration={duration} />}
      right={
        seats && !tight ? <SeatsFigure taken={seats.taken} capacity={seats.capacity} testID={`schedule-lesson-seats-${lesson.id}`} /> : undefined
      }
      style={lesson.status === 'FINISHED' ? styles.over : undefined}
      onPress={() => onPress(lesson)}
      divider={divider}
      inset={inset}
      accessibilityLabel={[day, time, duration, lesson.nameNearTime, oneToOne(lesson, t.individual), lessonMeta(lesson, t), ...states].filter(Boolean).join(', ')}
      testID={`schedule-lesson-${lesson.id}`}
    />
  );
}

export type ScheduleLessonListProps = {
  /** Own lessons, then the others; each part by time (`studentScheduleLayout`). */
  rows: { own: readonly ScheduleListRow[]; other: readonly ScheduleListRow[] };
  /** The titles of the parts (`scheduleListParts`). */
  parts: ScheduleListParts;
  onOpenLesson: (lesson: ScheduleLessonDto) => void;
  /** Where the left-out day is: under the month above the list, or in the panel beside it. */
  dayPlace: 'above' | 'beside';
  /** Leads to that day; without it the row only says where it is. */
  onShowDay?: () => void;
  /** The server-corrected clock: «Сегодня» / «Завтра» of the rows. */
  now: number;
  testID: string;
};

/**
 * The lessons ahead: ONE card, the day in every row (owner 23.12.2026: no headings of days, no counts). Own lessons and the ones
 * to sign up for are two titled parts of it — mixed together the others' were taken for one's own; own lessons alone need no
 * title. The day that is open beside the list is one muted row in its place, «Вт, 29 дек. — выше, под календарём». In a tablet
 * panel the rows lie flat on its padding, on the page they bring the card's.
 */
export function ScheduleLessonList({ rows, parts, onOpenLesson, dayPlace, onShowDay, now, testID }: ScheduleLessonListProps) {
  const { dict, m, locale, zone } = useI18n();
  const inset = useRowInset();
  const groups = [
    { key: 'own', title: parts.own, rows: rows.own },
    { key: 'other', title: parts.other, rows: rows.other },
  ];
  const last = rows.other.at(-1) ?? rows.own.at(-1);
  const dayOf = (startsAt: string) => lessonRowDay(startsAt, now, locale, dict.schedule.calendar, zone);
  return (
    // The spoken name of the whole list: what the titles inside do not say.
    <ListCard accessibilityLabel={dict.schedule.sections.upcoming} testID={testID}>
      {groups.flatMap((group) =>
        group.rows.length === 0
          ? []
          : [
              group.title ? (
                <ListCardTitle key={group.key} testID={`schedule-part-${group.key}`}>
                  {group.title}
                </ListCardTitle>
              ) : null,
              ...group.rows.map((row) =>
                row.kind === 'lesson' ? (
                  <ScheduleLessonRow
                    key={row.lesson.id}
                    lesson={row.lesson}
                    day={dayOf(row.lesson.startsAt)}
                    ownSaid={group.title !== null}
                    onPress={onOpenLesson}
                    // The row over the second title keeps its hairline.
                    divider={row !== last}
                    inset={inset}
                  />
                ) : (
                  <DayElsewhereRow
                    key={`${group.key}-day`}
                    text={format(dayPlace === 'above' ? m.student.schedule.dayAbove : m.student.schedule.dayBeside, { day: keepTogether(dayOf(row.startsAt)) })}
                    onPress={onShowDay}
                    divider={row !== last}
                    inset={inset}
                    testID={`schedule-day-elsewhere-${group.key}`}
                  />
                ),
              ),
            ],
      )}
    </ListCard>
  );
}

/** The place of the lessons that are shown in the day panel: muted, a line high, and it leads there. */
function DayElsewhereRow({ text, onPress, divider, inset, testID }: { text: string; onPress?: () => void; divider: boolean; inset?: number; testID: string }) {
  const theme = useTheme();
  const styles = useStyles();
  const row = [styles.elsewhere, divider ? styles.divider : null, { paddingHorizontal: inset ?? theme.space.card }];
  const words = (
    <Text variant="small" color="textMuted" style={styles.elsewhereText}>
      {text}
    </Text>
  );
  if (!onPress) {
    return (
      <View testID={testID} style={row}>
        {words}
      </View>
    );
  }
  return (
    <PressableScale accessibilityRole="button" onPress={onPress} scaleTo={1} style={row} pressedStyle={styles.pressed} testID={testID}>
      {words}
      <Icon name="chevronUp" size={theme.sizes.icon.sm} color="textMuted" />
    </PressableScale>
  );
}

const useStyles = makeStyles((t) => ({
  over: { opacity: 0.75 },
  elsewhere: { minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.sm },
  elsewhereText: { flexShrink: 1 },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  pressed: { opacity: 0.6 },
}));
