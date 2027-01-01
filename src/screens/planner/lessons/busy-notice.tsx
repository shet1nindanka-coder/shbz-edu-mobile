import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import { useStudentNextLesson } from '@/components/student-next-lesson';
import { formatInZone } from '@/domain/dates';
import { keepNames, keepTimes, keepTogether } from '@/domain/keep-together';
import { toLocalDateTimeInput } from '@/domain/time-zone';
import { format, useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';
import { Notice, Text, TextButton } from '@/ui';

import { staffRowName } from '../schedule/schedule-logic';
import { lessonEndsAt, lessonSlot, nextFreeStart, overlappingLessons, ownLessons, studentBusyAt } from './new-lesson-logic';
import type { NoticeReveal } from './use-notice-reveal';

export type BusyNoticeProps = {
  /** The picker's wall clock of the device; not complete — nothing to say yet. */
  startsAt: string;
  durationMinutes: number;
  /** The lesson being moved, or taken: it does not stand in its own way. */
  exceptId?: string;
  /** The present start of the lesson being moved: at that hour the student is at this very lesson. */
  movedFrom?: string | null;
  /** The only student of the lesson: he may have one with another teacher then. */
  student?: { id: string; name: string } | null;
  /** «Свободно с 21:45»: the picker's value of that start, for the field over the notice. Without it no other time is offered. */
  onPick?: (startsAt: string) => void;
  /** Brings the notice into sight once a time is picked. */
  reveal?: NoticeReveal;
  testID: string;
};

/** So many lessons are named; the rest is «и ещё 2». */
const NAMED = 3;
/** On both sides of a dash it lets «17:00–18:00» go to the next line in one piece. Not for the ear. */
const WORD_JOINER = '\u2060';
const WHOLE_DASH = `${WORD_JOINER}–${WORD_JOINER}`;

/**
 * «В это время у вас: Лев Орлов, 19:20–20:05», several in lines of their own, under the time of a new or a moved lesson and over
 * «Вести занятие»: until now the clash was seen in the schedule only, after two lessons had been set at once. A lesson of one student is
 * called by his name. The student himself may be busy with another teacher: one more line says at what hour. Under them the way out,
 * «Свободно с 21:45»: with one lesson named and «и ещё 1» the next time was guessed; it is counted from the teacher's own lessons, so it
 * is offered only where one of them is in the way, and never a time at which the student is busy. A warning, not a hint, and it forbids
 * nothing — two lessons at one time may be meant.
 * While the schedule is not read nothing is said. A developer leads nothing.
 */
export function BusyNotice({ startsAt, durationMinutes, exceptId, movedFrom = null, student, onPick, reveal, testID }: BusyNoticeProps) {
  const api = useApi();
  const { m, locale, zone } = useI18n();
  const isTeacher = useCurrentUser().role === 'TEACHER';
  const slot = lessonSlot({ startsAt, durationMinutes }, zone);
  const schedule = useQuery({
    queryKey: qk('planner', 'getSchedule'),
    queryFn: ({ signal }) => api.planner.getSchedule({ signal }),
    enabled: isTeacher && slot !== null,
  });
  const nextLessonAt = useStudentNextLesson(student ?? null, slot !== null);
  const lessons = isTeacher ? (schedule.data?.lessons ?? []) : [];
  const busy = overlappingLessons(slot, lessons, exceptId);
  // While his own lessons are not read it is not known whether this one is among them.
  const about = student && schedule.data ? { name: student.name, nextLessonAt, movedFrom } : null;
  const studentBusy = about && studentBusyAt(slot, about, ownLessons(lessons));
  if (busy.length === 0 && studentBusy === null) return null;
  const free = busy.length > 0 && onPick ? nextFreeStart(slot, lessons, zone, about) : null;

  const clock = (at: string | number) => formatInZone(at, 'time', locale, zone) ?? '';
  const t = m.planner.lessonNew;
  const nameOf = (lesson: (typeof busy)[number]) => {
    const { name, student: only } = staffRowName(lesson);
    return only ? keepNames(only, [only]) : keepTimes(name);
  };
  const named = busy
    .slice(0, NAMED)
    // A line may break after a dash: «17:00–» stood alone at the end of one (Анна, round 10).
    .map((lesson) => format(t.busyLesson, { title: nameOf(lesson), time: keepTogether(`${clock(lesson.startsAt)}${WHOLE_DASH}${clock(lessonEndsAt(lesson))}`) }));
  if (busy.length > NAMED) named.push(format(t.busyMore, { n: busy.length - NAMED }));
  const text = [
    // Several stand in lines of their own: joined, the line broke inside «19:20–20:05».
    busy.length > 0 ? format(t.busy, { lessons: named.length > 1 ? `\n${named.join('\n')}` : (named[0] ?? '') }).replace(' \n', '\n') : null,
    studentBusy === null ? null : keepTimes(format(studentBusy.running ? t.busyStudentBefore : t.busyStudent, { time: clock(studentBusy.at) })),
  ]
    .filter((line) => line !== null)
    .join('\n');
  const spoken = text.replaceAll(WORD_JOINER, '');
  return (
    <View ref={reveal?.noticeRef} onLayout={reveal?.onNoticeLayout} collapsable={false}>
      <Notice
        tone="warning"
        announcement={spoken}
        action={
          free === null || !onPick ? undefined : (
            <TextButton
              label={keepTogether(format(t.freeFrom, { time: clock(free) }))}
              onPress={() => {
                onPick(toLocalDateTimeInput(new Date(free).toISOString(), zone));
                reveal?.reveal();
              }}
              testID={`${testID}-free`}
            />
          )
        }
        testID={testID}
      >
        <Text variant="smallMedium" color="yellowText" accessibilityLabel={spoken}>
          {text}
        </Text>
      </Notice>
    </View>
  );
}
