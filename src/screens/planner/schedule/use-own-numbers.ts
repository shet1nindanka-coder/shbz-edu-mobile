import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { LessonListItem, ScheduleLessonDto } from '@/api/types';
import { useLostPicks } from '@/components/lost-picks';
import { useSelectingPoll } from '@/components/selecting-poll';
import { useI18n } from '@/i18n';
import { useRefetchOnFocus } from '@/navigation';

import { ownNumbers, type OwnNumbers, type StaffRole } from './schedule-logic';

const NO_LESSONS: readonly LessonListItem[] = [];

/**
 * What the rows of a teacher's own lessons say of their numbers (`ownNumbers`). Whether the AI is still picking them, or has failed, only «Занятия» know:
 * their nearest lessons are asked for, in the answer «Обзор» has read already, and only while there is a lesson ahead it could tell something of. A
 * developer leads none of them: nothing is asked and nothing is said.
 *
 * `lessons` — every lesson of the page, `now` — its server-corrected clock.
 */
export function useOwnNumbers(role: StaffRole, lessons: readonly ScheduleLessonDto[] | undefined, now: number): (lesson: ScheduleLessonDto) => OwnNumbers | null {
  const api = useApi();
  const { zone } = useI18n();
  const asks = role === 'TEACHER' && lessons !== undefined && lessons.some((lesson) => lesson.canOpenBoard && lesson.taken > 0 && lesson.status !== 'FINISHED' && Date.parse(lesson.startsAt) > now);
  const list = useQuery({ queryKey: qk('planner', 'listLessons'), queryFn: () => api.planner.listLessons(), enabled: asks });
  useRefetchOnFocus(asks ? [list] : []);
  const listed = list.data?.lessons ?? NO_LESSONS;
  const selecting = listed.filter((lesson) => lesson.pendingCount > 0);
  const lost = useLostPicks(asks ? selecting : NO_LESSONS);
  // As in «Занятия»: the words change when the pick is over.
  useSelectingPoll(asks ? selecting.filter((lesson) => lesson.pendingCount > lost.countOf(lesson.id)).map((lesson) => lesson.id) : [], list.refetch);
  const byId = new Map(listed.map((lesson) => [lesson.id, lesson] as const));
  // A read that failed leaves the plain words: the set is empty either way.
  const reading = list.data === undefined && !list.isError && list.fetchStatus !== 'paused';
  return (lesson) => (role === 'TEACHER' ? ownNumbers(lesson, reading ? null : byId.get(lesson.id), lost.countOf(lesson.id), { now, zone }) : null);
}
