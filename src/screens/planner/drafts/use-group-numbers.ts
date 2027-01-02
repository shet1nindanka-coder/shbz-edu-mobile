import { useQueries, type UseQueryResult } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { isNotFoundError, qk, useApi } from '@/api';
import type { HomeworkPlanNewModel } from '@/api/types';
import { loadFailureOf } from '@/components/load-failure';

/** The grid of the numbers does not wait longer for what only adds a line to its cards (as `useStudentNumberFacts`). */
const WAIT_MS = 1_500;

const NOBODY: readonly string[] = [];

export type GroupNumbers = {
  /** Every one of `tickedIds` has been read, has failed, or has been waited for long enough. */
  settled: boolean;
  /** His own form, with his marks; null — it was not read, or came after the wait: a number must not get its line, or its lock, under the finger. */
  formOf: (studentId: string) => HomeworkPlanNewModel | null;
  /** The AI may not read about him; false as long as it is not known. */
  isByNoteOnly: (studentId: string) => boolean;
  /** Those who have no account any more (`404`). */
  goneIds: readonly string[];
};

const readsOf = (results: UseQueryResult<HomeworkPlanNewModel>[]) => ({
  forms: results.map((result) => result.data ?? null),
  answered: results.map((result) => result.data !== undefined || loadFailureOf(result) !== null),
  gone: results.map((result) => result.isError && isNotFoundError(result.error)),
});

/**
 * [MOBILE] What «Новое ДЗ» has to know of every student when they are several (102 · 2.1): his marks and his homework ahead, and whether the AI may read
 * about him. The server answers it for one student at a time, so each is asked for himself, under the key his own form would be read with — what is read here
 * is there when it is opened, and the other way round. One that fails is silent: nothing is said about him, and the page of the draft checks him again.
 *
 * `ids` — who is read (those the form knows already are left out); `tickedIds` — for whom the numbers are picked now.
 */
export function useGroupNumbers(ids: readonly string[], tickedIds: readonly string[], enabled: boolean): GroupNumbers {
  const api = useApi();
  const asked = enabled ? ids : NOBODY;
  const { forms, answered, gone } = useQueries({
    queries: asked.map((studentId) => ({
      queryKey: qk('planner', 'getHomeworkPlanNewForm', { studentId }),
      queryFn: () => api.planner.getHomeworkPlanNewForm({ studentId }),
      // As the form itself: marks and homework must be current when a draft is created.
      refetchOnMount: 'always' as const,
    })),
    combine: readsOf,
  });

  const waitingFor = asked.filter((id, index) => tickedIds.includes(id) && !answered[index]);
  /** Whoever is added is waited for anew. */
  const group = asked.filter((id) => tickedIds.includes(id)).join('|');
  const [waitedFor, setWaitedFor] = useState<string | null>(null);
  useEffect(() => {
    if (group === '') return;
    const timer = setTimeout(() => setWaitedFor(group), WAIT_MS);
    return () => {
      clearTimeout(timer);
      setWaitedFor(null);
    };
  }, [group]);
  const isWaited = group !== '' && waitedFor === group;
  /** Who had not answered when the wait was over: what comes later is said the next time. */
  const [late, setLate] = useState<readonly string[] | null>(null);
  if (isWaited && late === null) setLate(waitingFor);
  if (!isWaited && late !== null) setLate(null);

  const key = asked.join('|');
  const byId = useMemo(() => new Map(key === '' ? [] : key.split('|').map((id, index) => [id, forms[index] ?? null] as const)), [key, forms]);
  const lateIds = late ?? NOBODY;

  return {
    settled: isWaited || waitingFor.length === 0,
    formOf: (studentId) => (lateIds.includes(studentId) ? null : (byId.get(studentId) ?? null)),
    isByNoteOnly: (studentId) => byId.get(studentId)?.members[0]?.aiByNoteOnly === true,
    goneIds: asked.filter((_, index) => gone[index]),
  };
}
