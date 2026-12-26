import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { StudentCheckDto } from '@/api/types';
import { useAppNavigation } from '@/navigation';
import { PERSIST_MAX_AGE_MS } from '@/services/query';

import { checkSignature, endedCheckId, resultStands } from './check-model';
import { isCheckRunning } from './logic';

export type CheckResultState = {
  /** The check whose line stands over the numbers now; null — none. */
  ended: StudentCheckDto | null;
  /** Changes when a check has ended on this page, or the student has come for one: the line is brought before his eyes. */
  newsId: string | null;
  /** The check he has come for from the bell: its number is open, and the line is spoken. */
  cameForId: string | null;
  /** He has come for a result, and what is cached may be older than it. */
  rereading: boolean;
  /** ✕ on the line. */
  close: () => void;
};

/**
 * How long the line about the last check stands over the numbers of a homework (`resultStands`) and what brings it there. A line
 * that has been closed is remembered on the device beside the homework, like the verdicts (`useKeptVerdicts`): closed on Monday,
 * it does not come back on Tuesday.
 */
export function useCheckResult(options: {
  assignmentId: string;
  check: StudentCheckDto | null;
  /** The homework has been read, from the cache at least; `reading` — it is being read again. */
  loaded: boolean;
  reading: boolean;
  /** The check runs, or its marks are still on their way (`isSettling`). */
  running: boolean;
  /** A failed check whose photos are still attached. */
  failedWaiting: boolean;
  completed: boolean;
  nowMs: number;
  /** The link asks for the result (`?checked=1`); dropped from the address once it has been followed. */
  checked: boolean;
  live: boolean;
}): CheckResultState {
  const { assignmentId, check, loaded, reading, running, failedWaiting, completed, nowMs, checked, live } = options;
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();

  // The end of a check that this page has not shown yet.
  const [seenCheck, setSeenCheck] = useState<string | null>(null);
  const [newsId, setNewsId] = useState<string | null>(null);
  const signature = loaded ? checkSignature(check) : null;
  if (signature !== null && signature !== seenCheck) {
    setSeenCheck(signature);
    setNewsId(endedCheckId(seenCheck, check));
  }

  // … and one he came for from the bell — once the page has been read: a cached one may still have the check before it, and
  // «Проверяется…» of an hour ago is not shown in its place. Without a connection there is what is saved.
  const [followed, setFollowed] = useState(false);
  const [cameForId, setCameForId] = useState<string | null>(null);
  if (!checked && followed) setFollowed(false);
  const asking = checked && !followed;
  if (asking && loaded && !reading) {
    setFollowed(true);
    if (check && !isCheckRunning(check.status)) {
      setNewsId(check.id);
      setCameForId(check.id);
    }
  }
  // Followed: closed, the line does not come back with the next look at this homework, and the bell can lead to it once more.
  const dropLink = live && checked && followed;
  useEffect(() => {
    if (dropLink) navigation.setParams({ checked: undefined });
  }, [dropLink, navigation]);

  const { data: closedBefore = null } = useQuery<string>({
    // Not `qk(…)`: there is no such method. The shape of the key is what lets the entry onto the disk.
    queryKey: closedKey(assignmentId),
    queryFn: skipToken,
    staleTime: Infinity,
    gcTime: PERSIST_MAX_AGE_MS,
  });
  const [closedHere, setClosedHere] = useState<string | null>(null);

  const stands =
    check !== null &&
    !running &&
    resultStands({
      closedHere: check.id === closedHere,
      closedBefore: check.id === closedBefore,
      news: check.id === newsId,
      cameFor: check.id === cameForId,
      failedWaiting,
      completed,
      ageMs: nowMs - Date.parse(check.checkedAt ?? check.createdAt),
    });

  return {
    ended: stands ? check : null,
    newsId,
    cameForId,
    rereading: asking && reading,
    close: () => {
      if (!check) return;
      setClosedHere(check.id);
      queryClient.setQueryData(closedKey(assignmentId), check.id);
    },
  };
}

function closedKey(assignmentId: string) {
  return ['studentWork', 'closedCheck', assignmentId] as const;
}
