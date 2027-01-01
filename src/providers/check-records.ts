import { skipToken, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';

import { qk, useApi } from '@/api';
import type { GetHomeworkResponse, NotificationItem } from '@/api/types';
import { findBrokenFormulas } from '@/components/math/latex-formulas';
import { homeworkChangedAt, homeworkTimes, keepCheckRecord, numbersToAsk, type CheckRecord } from '@/domain/check-record';
import { MINUTE_MS } from '@/domain/moscow-time';
import { PERSIST_MAX_AGE_MS } from '@/services/query';

const NO_RECORDS: readonly CheckRecord[] = [];
/** The page of a homework and the row of the bell ask about the same number: one answer serves both. */
const ASKED_FOR_MS = 5 * MINUTE_MS;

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
 * moment (`keepCheckRecord`). Kept on the device beside the page, like the verdicts of its numbers. The one thing that is requested is
 * the page of a number that is «не решено» and waits for the teacher (`numbersToAsk`): did he set that after the check? Until
 * the answer is there, and without one, the number goes on waiting for him.
 */
export function useCheckRecords(assignmentId: string, homework: GetHomeworkResponse['assignment'] | undefined): readonly CheckRecord[] {
  return useReadCheckRecords(assignmentId, homework).records;
}

/** The same, and whether the page of such a number is being asked for the first time: what the records say of it may change in a moment. */
export function useReadCheckRecords(assignmentId: string, homework: GetHomeworkResponse['assignment'] | undefined): { records: readonly CheckRecord[]; asking: boolean } {
  const api = useApi();
  const queryClient = useQueryClient();
  const rows = useBellRows();
  const { data: kept = NO_RECORDS } = useQuery<readonly CheckRecord[]>({ queryKey: recordsKey(assignmentId), ...KEPT });
  const { data: askedId = null } = useQuery<string>({ queryKey: askedKey(assignmentId), ...KEPT });
  const broken = useMemo(() => brokenStatements(homework), [homework]);
  const facts = { changedAt: homeworkChangedAt(rows ?? [], assignmentId), askedId, broken };
  const seen = keepCheckRecord(kept, homework, facts);
  const asked = numbersToAsk(seen, homework);
  const pages = useQueries({
    queries: asked.map(({ number, leftAt }) => ({
      queryKey: qk('studentStudy', 'getNumberDetail', number),
      queryFn: () => api.studentStudy.getNumberDetail(number),
      // The page of the number as it was before the check knows nothing of a mark after it. A new mark makes it stale by itself
      // (realtime); one set while the app was closed is found by the next visit.
      staleTime: (query: { state: { dataUpdatedAt: number } }) => (query.state.dataUpdatedAt > Date.parse(leftAt ?? '') ? ASKED_FOR_MS : 0),
    })),
  });
  const numberRows = new Map(
    pages.flatMap(({ data, dataUpdatedAt }, index) => {
      // Read before the check it is an older row, on its way to be read again: nothing is to be compared with it.
      if (!data || dataUpdatedAt <= Date.parse(asked[index]?.leftAt ?? '')) return [];
      const { id, statusUpdatedAt, note, deadlineAt } = data.number;
      return [[id, { updatedAt: statusUpdatedAt, note, deadlineAt }] as const];
    }),
  );
  const records = numberRows.size === 0 ? seen : keepCheckRecord(kept, homework, { ...facts, rows: numberRows, assignedAt: homeworkTimes(rows ?? []) });
  // Before the bell is read, whether the homework has been changed since the check is not known: that is not to be remembered.
  const settled = rows !== undefined;
  useEffect(() => {
    if (settled && records !== kept) queryClient.setQueryData(recordsKey(assignmentId), records);
  }, [assignmentId, kept, queryClient, records, settled]);
  return { records, asking: pages.some((page) => page.isLoading) };
}

/**
 * The unsolved numbers whose statement cannot be read: the student has not made that mistake, and there is nothing of it to hand in. All of the homework, not
 * those the check has judged wrong alone: one the photos had nothing about was asked for in «Ещё сдать: 220» (Илья, round 9).
 */
function brokenStatements(homework: GetHomeworkResponse['assignment'] | undefined): ReadonlySet<string> {
  if (homework?.latestCheck?.status !== 'DONE') return new Set();
  const unsolved = homework.numbers.filter((number) => number.status !== 'GREEN' && number.status !== 'YELLOW');
  return new Set(unsolved.filter((number) => findBrokenFormulas(number.conditionLatex ?? '').length > 0).map((number) => number.homeworkNumberId));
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
