import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { CALL_DRAFTS_KEY, isCallDraftKept, NO_CALL_DRAFTS, type CallDraft, type CallDrafts } from './call-draft';

export type CallDraftStore = {
  /** The student's draft at this moment, for a form that is being opened. */
  peek: (studentId: string) => CallDraft | undefined;
  /** Keeps it, or forgets it when there is nothing in it. */
  keep: (studentId: string, draft: CallDraft) => void;
  forget: (studentId: string) => void;
};

/** The typed forms of «Записать звонок», per student, in memory only (`CALL_DRAFTS_KEY`). */
export function useCallDraftStore(): CallDraftStore {
  const queryClient = useQueryClient();
  const peek = useCallback((studentId: string) => queryClient.getQueryData<CallDrafts>(CALL_DRAFTS_KEY)?.[studentId], [queryClient]);
  const forget = useCallback(
    (studentId: string) => {
      const kept = queryClient.getQueryData<CallDrafts>(CALL_DRAFTS_KEY);
      if (!kept || !(studentId in kept)) return;
      const { [studentId]: _gone, ...others } = kept;
      queryClient.setQueryData<CallDrafts>(CALL_DRAFTS_KEY, others);
    },
    [queryClient],
  );
  const keep = useCallback(
    (studentId: string, draft: CallDraft) => {
      if (isCallDraftKept(draft)) queryClient.setQueryData<CallDrafts>(CALL_DRAFTS_KEY, (kept) => ({ ...kept, [studentId]: draft }));
      else forget(studentId);
    },
    [forget, queryClient],
  );
  return { peek, keep, forget };
}

/** Whose calls are typed and not logged: their rows say so. */
export function useCallDrafts(): CallDrafts {
  return useQuery<CallDrafts>({ queryKey: CALL_DRAFTS_KEY, queryFn: skipToken, staleTime: Infinity, gcTime: Infinity }).data ?? NO_CALL_DRAFTS;
}
