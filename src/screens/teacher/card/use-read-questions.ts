import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { PERSIST_MAX_AGE_MS } from '@/services/query';

import { NOTHING_READ, type ReadQuestions } from './review-logic';

// Not `qk(…)`: there is no such method. The shape of the key is what lets the entry onto the disk; a sign-out takes it.
const keyOf = (studentId: string) => ['teacherStudents', 'readQuestions', studentId] as const;

/**
 * Which questions of the student the teacher has read, on this device: the server does not know, and a question about a number that
 * is solved already would stand on its homework for ever. `note` — the window of the number, where the question is the first
 * thing, has been open.
 */
export function useReadQuestions(studentId: string): { read: ReadQuestions; note: (homeworkNumberId: string, text: string) => void } {
  const queryClient = useQueryClient();
  const { data: read = NOTHING_READ } = useQuery<ReadQuestions>({ queryKey: keyOf(studentId), queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS });
  const note = useCallback(
    (homeworkNumberId: string, text: string) => {
      const question = text.trim();
      if (question === '') return;
      queryClient.setQueryData<ReadQuestions>(keyOf(studentId), (current = NOTHING_READ) =>
        current[homeworkNumberId] === question ? current : { ...current, [homeworkNumberId]: question },
      );
    },
    [queryClient, studentId],
  );
  return { read, note };
}
