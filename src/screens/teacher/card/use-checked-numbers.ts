import { skipToken, useQueries, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { TeacherHomeworkAssignment } from '@/api/types';
import { PERSIST_MAX_AGE_MS } from '@/services/query';

import { checkedNumbers, type CheckedNumbers } from './review-logic';

// Not `qk(…)`: there is no such method. The shape of the key is what lets the entry onto the disk; a sign-out takes it.
const keyOf = (assignmentId: string) => ['teacherStudents', 'checkedNumbers', assignmentId] as const;

/**
 * The numbers the last check of each homework could have found (`checkedNumbers`), by homework id, kept on the device: a number
 * added after the check was in no photo of it, and the server does not say when a number was given.
 */
export function useCheckedNumbers(assignments: readonly TeacherHomeworkAssignment[]): ReadonlyMap<string, CheckedNumbers | null> {
  const queryClient = useQueryClient();
  const kept = useQueries({
    queries: assignments.map((assignment) => ({ queryKey: keyOf(assignment.id), queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS })),
  });
  const known = assignments.map((assignment, index) => checkedNumbers(kept[index]?.data as CheckedNumbers | undefined, assignment));
  useEffect(() => {
    assignments.forEach((assignment, index) => {
      const next = known[index];
      if (next && next !== kept[index]?.data) queryClient.setQueryData(keyOf(assignment.id), next);
    });
  });
  return new Map(assignments.map((assignment, index) => [assignment.id, known[index] ?? null]));
}
