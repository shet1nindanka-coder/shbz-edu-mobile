// Which homework was made from which lesson. The server says it of a draft (`sourceLesson`), never of a lesson, so the app
// remembers the pair itself, on the device for a week: two teachers came back to the lesson, saw the same green «Выдать ДЗ по
// итогам», and could not tell whether it had been given. `withLessonHomework` and `givenHomework` are unit-tested in
// tests/planner-drafts.test.ts.
import { skipToken, useQueries, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { isNotFoundError, qk, useApi } from '@/api';
import type { HomeworkPlanBoardModel } from '@/api/types';
import { useRefetchOnFocus } from '@/navigation';
import { PERSIST_MAX_AGE_MS } from '@/services/query';

import { withLessonHomework } from './drafts-logic';

const NONE: readonly string[] = [];
const PREFIX = ['planner', 'lessonHomework'] as const;
// Not `qk(…)`: there is no such method. The shape of the key is what lets the entry onto the disk; a sign-out takes it.
const keyOf = (lessonId: string) => [...PREFIX, lessonId] as const;

/** Notes that this draft was made from this lesson; the newest is the first. */
export function noteLessonHomework(queryClient: QueryClient, lessonId: string, planId: string): void {
  // The entry is written while nobody looks at it: without this it would leave the memory a day later, and the disk with it.
  queryClient.setQueryDefaults(PREFIX, { gcTime: PERSIST_MAX_AGE_MS });
  queryClient.setQueryData<readonly string[]>(keyOf(lessonId), (planIds = NONE) => withLessonHomework(planIds, planId));
}

/** The draft is gone: the lesson does not show it until the next read says «not found». */
export function forgetLessonHomework(queryClient: QueryClient, lessonId: string, planId: string): void {
  queryClient.setQueryData<readonly string[]>(keyOf(lessonId), (planIds) => planIds?.filter((id) => id !== planId));
}

/** A draft that names its lesson makes the pair known on this device too, whoever has made it and where. */
export function useNoteLessonHomework(plan: Pick<HomeworkPlanBoardModel, 'id' | 'sourceLesson'> | undefined): void {
  const queryClient = useQueryClient();
  const planId = plan?.id;
  const lessonId = plan?.sourceLesson?.id;
  useEffect(() => {
    if (planId === undefined || lessonId === undefined) return;
    // Only when it is not known yet: looking at an old draft does not make it the newest.
    if (queryClient.getQueryData<readonly string[]>(keyOf(lessonId))?.includes(planId)) return;
    noteLessonHomework(queryClient, lessonId, planId);
  }, [queryClient, planId, lessonId]);
}

/** The drafts made from this lesson that still exist, the newest first. A failed read leaves what is known, or nothing. */
export function useLessonHomework(lessonId: string | null): HomeworkPlanBoardModel[] {
  const api = useApi();
  const { data: planIds = NONE } = useQuery<readonly string[]>({ queryKey: keyOf(lessonId ?? ''), queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS });
  const plans = useQueries({
    queries: planIds.map((planId) => ({ queryKey: qk('planner', 'getHomeworkPlanBoard', planId), queryFn: () => api.planner.getHomeworkPlanBoard(planId) })),
  });
  // The lesson stays under the draft it opens, and a homework is cancelled on the student's card: who has it is asked on every return.
  useRefetchOnFocus(plans, { always: true });
  return plans.flatMap((plan) => (plan.data === undefined || isNotFoundError(plan.error) ? [] : [plan.data]));
}
