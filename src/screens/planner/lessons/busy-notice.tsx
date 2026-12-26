import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import { formatInZone } from '@/domain/dates';
import { keepTimes, keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';
import { Notice } from '@/ui';

import { staffRowName } from '../schedule/schedule-logic';
import { lessonEndsAt, lessonSlot, overlappingLessons } from './new-lesson-logic';

export type BusyNoticeProps = {
  /** The picker's wall clock of the device; not complete — nothing to say yet. */
  startsAt: string;
  durationMinutes: number;
  /** The lesson being moved. */
  exceptId?: string;
  testID: string;
};

/**
 * «В это время у вас: Открытое занятие · Системы уравнений, 17:00–18:00» under the time of a new or a moved lesson: until now
 * the clash was seen in the schedule only, after two lessons had been set at once. A warning, not a hint, and it forbids
 * nothing — two lessons at one time may be meant. While the schedule is not read nothing is said. A developer leads nothing.
 */
export function BusyNotice({ startsAt, durationMinutes, exceptId, testID }: BusyNoticeProps) {
  const api = useApi();
  const { m, locale, zone } = useI18n();
  const isTeacher = useCurrentUser().role === 'TEACHER';
  const slot = lessonSlot({ startsAt, durationMinutes }, zone);
  const schedule = useQuery({
    queryKey: qk('planner', 'getSchedule'),
    queryFn: ({ signal }) => api.planner.getSchedule({ signal }),
    enabled: isTeacher && slot !== null,
  });
  const busy = isTeacher && schedule.data ? overlappingLessons(slot, schedule.data.lessons, exceptId) : [];
  const [first] = busy;
  if (!first) return null;

  const clock = (at: string | number) => formatInZone(at, 'time', locale, zone) ?? '';
  const words = {
    title: keepTimes(staffRowName(first).name),
    time: keepTogether(`${clock(first.startsAt)}–${clock(lessonEndsAt(first))}`),
    n: busy.length - 1,
  };
  const t = m.planner.lessonNew;
  return <Notice tone="warning" text={format(busy.length > 1 ? t.busyMore : t.busy, words)} testID={testID} />;
}
