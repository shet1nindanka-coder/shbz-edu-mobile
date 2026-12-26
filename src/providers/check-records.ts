import { skipToken, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';

import { qk, useApi } from '@/api';
import type { GetHomeworkResponse, NotificationItem } from '@/api/types';
import { homeworkChangedAt, keepCheckRecord, type CheckRecord } from '@/domain/check-record';
import { PERSIST_MAX_AGE_MS } from '@/services/query';

const NO_RECORDS: readonly CheckRecord[] = [];

// Not `qk(…)`: there are no such methods. The shape of a key is what lets its entry onto the disk; a sign-out takes them all.
const recordsKey = (assignmentId: string) => ['studentWork', 'checkRecords', assignmentId] as const;
const askedKey = (assignmentId: string) => ['studentWork', 'askedNumber', assignmentId] as const;
const KEPT = { queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS } as const;

/** The bell as the app has it: this observer never fetches, the shell owns that read. */
export function useBellRows(): readonly NotificationItem[] | undefined {
  const api = useApi();
  return useQuery({ queryKey: qk('shell', 'listNotifications'), queryFn: () => api.shell.listNotifications(), enabled: false }).data?.notifications;
}

/**
 * The checks of one homework that have ended, the newest first, with the one `homework` — its page as it is now — has at the
 * moment (`keepCheckRecord`). Kept on the device beside the page, like the verdicts of its numbers. Nothing is requested.
 */
export function useCheckRecords(assignmentId: string, homework: GetHomeworkResponse['assignment'] | undefined): readonly CheckRecord[] {
  const queryClient = useQueryClient();
  const rows = useBellRows();
  const { data: kept = NO_RECORDS } = useQuery<readonly CheckRecord[]>({ queryKey: recordsKey(assignmentId), ...KEPT });
  const { data: askedId = null } = useQuery<string>({ queryKey: askedKey(assignmentId), ...KEPT });
  const records = keepCheckRecord(kept, homework, { changedAt: homeworkChangedAt(rows ?? [], assignmentId), askedId });
  // Before the bell is read, whether the homework has been changed since the check is not known: that is not to be remembered.
  const settled = rows !== undefined;
  useEffect(() => {
    if (settled && records !== kept) queryClient.setQueryData(recordsKey(assignmentId), records);
  }, [assignmentId, kept, queryClient, records, settled]);
  return records;
}

/** The records of several homeworks, as they are kept: for the rows of the bell. */
export function useKeptCheckRecords(assignmentIds: readonly string[]): ReadonlyMap<string, readonly CheckRecord[]> {
  const entries = useQueries({ queries: assignmentIds.map((id) => ({ queryKey: recordsKey(id), ...KEPT })) });
  return new Map(assignmentIds.map((id, index) => [id, (entries[index]?.data as readonly CheckRecord[] | undefined) ?? NO_RECORDS]));
}

/** Notes the number that is open as the photos are handed in: the line of that check answers about it, on every page. */
export function useNoteAskedNumber(assignmentId: string): (homeworkNumberId: string | null) => void {
  const queryClient = useQueryClient();
  return useCallback(
    (homeworkNumberId) => {
      if (homeworkNumberId === null) queryClient.removeQueries({ queryKey: askedKey(assignmentId), exact: true });
      else queryClient.setQueryData(askedKey(assignmentId), homeworkNumberId);
    },
    [assignmentId, queryClient],
  );
}
