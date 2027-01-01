import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';

import { PERSIST_MAX_AGE_MS } from '@/services/query';

// Not `qk(…)`: there is no such method. The shape of the key is what lets the entry onto the disk; a sign-out takes it with the rest (`useLastExam`).
const LAST_THEORY_KEY = ['studentStudy', 'lastTheory'] as const;

/**
 * The topic of «Теория» he picked himself last, kept on this device: a tablet began from the first of the list after every restart (Саша, round
 * 9). Null — none yet. Whether it is still in the library the page looks up.
 */
export function useLastTheory(): { topicId: string | null; remember: (topicId: string) => void } {
  const queryClient = useQueryClient();
  const { data } = useQuery<string>({ queryKey: LAST_THEORY_KEY, queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS });
  return { topicId: data ?? null, remember: (topicId) => void queryClient.setQueryData<string>(LAST_THEORY_KEY, topicId) };
}
