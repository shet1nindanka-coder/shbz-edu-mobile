import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import type { StudentCheckDto } from '@/api/types';
import { PERSIST_MAX_AGE_MS } from '@/services/query';

import { keepVerdicts, type KeptVerdicts } from './check-model';

/**
 * The last verdict of every number of a homework, kept on the device (`keepVerdicts`): a cache entry beside the homework,
 * written to disk like it and gone with a sign-out. Nothing is requested — the entry holds only what the student has been
 * sent already, in the latest check of the homework.
 */
export function useKeptVerdicts(assignmentId: string, check: StudentCheckDto | null | undefined): KeptVerdicts {
  const queryClient = useQueryClient();
  // Not `qk(…)`: there is no such method. The shape of the key is what lets the entry onto the disk.
  const { data } = useQuery<KeptVerdicts>({
    queryKey: verdictsKey(assignmentId),
    queryFn: skipToken,
    staleTime: Infinity,
    gcTime: PERSIST_MAX_AGE_MS,
  });
  const verdicts = keepVerdicts(data, check);
  useEffect(() => {
    if (verdicts !== data && Object.keys(verdicts).length > 0) queryClient.setQueryData(verdictsKey(assignmentId), verdicts);
  }, [assignmentId, data, queryClient, verdicts]);
  return verdicts;
}

function verdictsKey(assignmentId: string) {
  return ['studentWork', 'homeworkVerdicts', assignmentId] as const;
}
