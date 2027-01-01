import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { PERSIST_MAX_AGE_MS } from '@/services/query';

/**
 * The newest photo there was when the page last said «Учитель проверил решение» (`isLastUnseen`): the server tells only whether he has looked at all of
 * them, and the one photo sent since is the whole hand-in. Kept beside the homework, like its verdicts; null — not known. `newestReviewed` — of the page
 * as it is now, null while something is there that he has not looked at.
 */
export function useReviewedTo(assignmentId: string, newestReviewed: string | null): string | null {
  const queryClient = useQueryClient();
  // Not `qk(…)`: there is no such method. The shape of the key is what lets the entry onto the disk.
  const { data = null } = useQuery<string>({ queryKey: reviewedKey(assignmentId), queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS });
  useEffect(() => {
    if (newestReviewed !== null && newestReviewed !== data) queryClient.setQueryData(reviewedKey(assignmentId), newestReviewed);
  }, [assignmentId, data, newestReviewed, queryClient]);
  return newestReviewed ?? data;
}

function reviewedKey(assignmentId: string) {
  return ['studentWork', 'reviewedTo', assignmentId] as const;
}
