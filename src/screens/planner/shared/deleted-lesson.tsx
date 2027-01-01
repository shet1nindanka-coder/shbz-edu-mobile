// «Занятие удалено: Егор Лебедев, сегодня, 20:10»: a deleted lesson leaves no row behind, and the other lesson of the same student in the
// list read as the deleted one (Игорь, round 10). Noted where it is deleted, said by whichever page the teacher comes back to.
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';

import { UndoToast } from '@/components/undo-toast';
import { keepNames, keepTogether } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { format, useI18n } from '@/i18n';
import { useScreenFocused } from '@/navigation';
import { useForegroundTimeout } from '@/services/clock';

import type { LessonMenuLesson } from './lesson-menu';

/** It stands so long in front of the teacher. */
const SHOWN_MS = 8_000;
/** The way back to the page that says it. Where none does, it is not said on another one later: there it would be about nothing (round 10). */
const WAITS_MS = 3_000;

/** An object, so that two lessons of the same name and hour are two answers. */
type DeletedLesson = { text: string };

// Not `qk(…)`: there is no such method. The shape of the key keeps it in memory; a sign-out takes it.
const deletedKey = ['planner.deletedLesson'] as const;

export type DeletedLessonFacts = Pick<LessonMenuLesson, 'nameNearTime' | 'startsAt' | 'studentNames' | 'taken'>;

/** `now` — the server-corrected clock: «сегодня». */
export function useNoteDeletedLesson(now: number): (lesson: DeletedLessonFacts) => void {
  const queryClient = useQueryClient();
  const { dict, m, locale, zone } = useI18n();
  return useCallback(
    ({ nameNearTime, startsAt, studentNames, taken }) => {
      const only = taken === 1 ? studentNames[0] : undefined;
      const entry: DeletedLesson = {
        text: format(m.planner.lessonDelete.done, {
          who: only ? keepNames(only, [only]) : nameNearTime,
          when: keepTogether(startsAt ? formatLessonWhen(startsAt, now, locale, dict.planner.common.days, zone) : dict.planner.common.noTimeShort),
        }),
      };
      queryClient.setQueryData<DeletedLesson | null>(deletedKey, entry);
      setTimeout(() => {
        if (queryClient.getQueryData(deletedKey) === entry) queryClient.setQueryData<DeletedLesson | null>(deletedKey, null);
      }, WAITS_MS);
    },
    [queryClient, dict, m, locale, zone, now],
  );
}

/** What has just been deleted, once, while this page is in front; null — nothing to say. */
export function useDeletedLesson(): string | null {
  const queryClient = useQueryClient();
  const focused = useScreenFocused();
  const noted = useQuery<DeletedLesson | null>({ queryKey: deletedKey, queryFn: skipToken, staleTime: Infinity }).data ?? null;
  const [told, setTold] = useState<DeletedLesson | null>(null);
  if (focused && noted !== null && noted !== told) setTold(noted);
  if (!focused && told !== null) setTold(null);
  // Said here, it is not said again on the next page.
  useEffect(() => {
    if (told !== null) queryClient.setQueryData<DeletedLesson | null>(deletedKey, null);
  }, [told, queryClient]);
  useForegroundTimeout(told !== null, SHOWN_MS, () => setTold(null));
  return told?.text ?? null;
}

/**
 * A sibling of the page (`Screen`), over the dock: of every page a lesson is opened from — «Обзор», «Ученики» with a student beside the list, his card, a
 * homework draft. «Занятия» and «Расписание» have it in the one place of their cards (`useLessonListMenu`).
 */
export function DeletedLessonToast() {
  const text = useDeletedLesson();
  return text === null ? null : <UndoToast key={text} text={text} testID="lesson-deleted" />;
}
