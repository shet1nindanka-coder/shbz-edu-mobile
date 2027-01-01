import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

// As what «Ученики» shows (`students/list-memory.ts`): in the query cache, so a sign-out takes it, and by the shape of its key never on the disk.
const MINUTES_KEY = ['planner', { homeworkForm: 'minutes' }] as const;

/**
 * The minutes a day of the last homework the AI was asked for: the next form begins with them. The default of the site, an hour a day, came to
 * thirty-four, forty and thirty-nine numbers a week, and what the teacher had set instead was forgotten with every form (Анна, round 10).
 * Null — none since the sign-in.
 */
export function useLastMinutes(): number | null {
  return useQuery<number>({ queryKey: MINUTES_KEY, queryFn: skipToken, staleTime: Infinity, gcTime: Infinity }).data ?? null;
}

export function useRememberMinutes(): (minutes: number) => void {
  const queryClient = useQueryClient();
  return useCallback((minutes) => void queryClient.setQueryData<number>(MINUTES_KEY, minutes), [queryClient]);
}
