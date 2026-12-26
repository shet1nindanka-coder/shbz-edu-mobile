import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import { formatInZone } from '@/domain/dates';
import { keepTimes, keepTogether } from '@/domain/keep-together';
import { toLocalDateTimeInput } from '@/domain/time-zone';
import { format, useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';
import { Notice, TextButton } from '@/ui';

import { staffRowName } from '../schedule/schedule-logic';
import { lessonEndsAt, lessonSlot, nextFreeStart, overlappingLessons } from './new-lesson-logic';

export type BusyNoticeProps = {
  /** The picker's wall clock of the device; not complete — nothing to say yet. */
  startsAt: string;
  durationMinutes: number;
  /** The lesson being moved. */
  exceptId?: string;
  /** «Свободно с 21:45»: the picker's value of that start, for the field over the notice. */
  onPick: (startsAt: string) => void;
  testID: string;
};

/** So many lessons are named; the rest is «и ещё 2». */
const NAMED = 3;

/**
 * «В это время у вас: Лев Орлов, 19:20–20:05», several in lines of their own, under the time of a new or a moved lesson: until now
 * the clash was seen in the schedule only, after two lessons had been set at once. Under it the way out, «Свободно с 21:45»: with
 * one lesson named and «и ещё 1» the next time was guessed. A warning, not a hint, and it forbids nothing — two lessons at one time
 * may be meant. While the schedule is not read nothing is said. A developer leads nothing.
 */
export function BusyNotice({ startsAt, durationMinutes, exceptId, onPick, testID }: BusyNoticeProps) {
  const api = useApi();
  const { m, locale, zone } = useI18n();
  const isTeacher = useCurrentUser().role === 'TEACHER';
  const slot = lessonSlot({ startsAt, durationMinutes }, zone);
  const schedule = useQuery({
    queryKey: qk('planner', 'getSchedule'),
    queryFn: ({ signal }) => api.planner.getSchedule({ signal }),
    enabled: isTeacher && slot !== null,
  });
  const lessons = isTeacher ? (schedule.data?.lessons ?? []) : [];
  const busy = overlappingLessons(slot, lessons, exceptId);
  if (busy.length === 0) return null;
  const free = nextFreeStart(slot, lessons, exceptId, zone);

  const clock = (at: string | number) => formatInZone(at, 'time', locale, zone) ?? '';
  const t = m.planner.lessonNew;
  const named = busy
    .slice(0, NAMED)
    .map((lesson) => format(t.busyLesson, { title: keepTimes(staffRowName(lesson).name), time: keepTogether(`${clock(lesson.startsAt)}–${clock(lessonEndsAt(lesson))}`) }));
  if (busy.length > NAMED) named.push(format(t.busyMore, { n: busy.length - NAMED }));
  return (
    <Notice
      tone="warning"
      // Several stand in lines of their own: joined, the line broke inside «19:20–20:05».
      text={format(t.busy, { lessons: named.length > 1 ? `\n${named.join('\n')}` : (named[0] ?? '') }).replace(' \n', '\n')}
      action={
        free === null ? undefined : (
          <TextButton
            label={keepTogether(format(t.freeFrom, { time: clock(free) }))}
            onPress={() => onPick(toLocalDateTimeInput(new Date(free).toISOString(), zone))}
            testID={`${testID}-free`}
          />
        )
      }
      testID={testID}
    />
  );
}
