import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { qk, useApi } from '@/api';
import { NO_CHECK_WAIT, endedChecks, nextCheckWait } from '@/domain/check-follow';
import { checkedHomeworkIds } from '@/domain/check-record';
// By path, not from the barrel: `@/navigation` reads the session of this folder.
import { useAppActive } from '@/navigation/use-screen-live';
import { refreshQueries } from '@/services/query';

import { useBellRows, useCheckRecords } from './check-records';

/**
 * Brings the result of a homework check to a student who has left the page of the homework: «Можно уйти: результат придёт в
 * уведомления» was not true — nobody asked for it, and the bell was read again only when he came back. While a check runs the
 * list of homeworks is read every 5 s (15 s after three minutes); when it has ended the page of that homework is read first, then
 * everything the marks show in, and the bell last, so its figure and its row come together with the result. Renders nothing;
 * mounted by `ShellEffects` for a student. The open page of a homework follows its own check besides, and a read of both is
 * made once (`refreshQueries`, `fetchQuery`).
 *
 * It also keeps what the rows of the bell say of a check (`useCheckRecords`): a row that has named the numbers names them for good.
 * The page of a homework the bell tells of is read once when the device has none — on a new phone the row counted them, and
 * became another one after the homework had been opened.
 */
export function HomeworkCheckFollower() {
  const api = useApi();
  const queryClient = useQueryClient();
  const active = useAppActive();
  const [wait, setWait] = useState(NO_CHECK_WAIT);
  const list = useQuery({
    queryKey: qk('studentWork', 'listHomeworks'),
    queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }),
    // A value, not a function: while nothing is polled, a read that has failed is repeated by the rules of every other one.
    refetchInterval: active ? wait.delayMs : false,
  });
  const assignments = list.data?.assignments;
  const next = assignments ? nextCheckWait(wait, assignments, list.dataUpdatedAt) : wait;
  // Derived from the answer while rendering (React's «state from the previous render» pattern).
  if (next !== wait) setWait(next);

  const followed = useRef<readonly string[]>([]);
  useEffect(() => {
    if (!assignments) return;
    const { running, ended } = endedChecks(followed.current, assignments);
    followed.current = running;
    if (ended.length === 0) return;
    void (async () => {
      await Promise.allSettled(
        ended.map((assignmentId) =>
          queryClient.fetchQuery({
            queryKey: qk('studentWork', 'getHomework', assignmentId),
            queryFn: ({ signal }) => api.studentWork.getHomework(assignmentId, { signal }),
            staleTime: 0,
            retry: false,
          }),
        ),
      );
      void refreshQueries(queryClient, { queryKey: qk('studentStudy', 'getHomeworkDeadlines') });
      void refreshQueries(queryClient, { queryKey: qk('studentStudy', 'getNumberDetail') });
      void refreshQueries(queryClient, { queryKey: qk('studentStudy', 'getProgressTopics') });
      void refreshQueries(queryClient, { queryKey: qk('shell', 'getStreak') });
      void refreshQueries(queryClient, { queryKey: qk('shell', 'listNotifications') });
    })();
  }, [api, assignments, queryClient]);

  const rows = useBellRows();
  const told = checkedHomeworkIds(rows ?? []);
  const toldKey = told.join(' ');
  useEffect(() => {
    let here = true;
    void (async () => {
      // One after another: nobody waits for them. Not after a sign-out.
      for (const assignmentId of toldKey.split(' ').filter(Boolean)) {
        if (!here) return;
        await queryClient.prefetchQuery({
          queryKey: qk('studentWork', 'getHomework', assignmentId),
          queryFn: ({ signal }) => api.studentWork.getHomework(assignmentId, { signal }),
          staleTime: Infinity,
          retry: false,
        });
      }
    })();
    return () => {
      here = false;
    };
  }, [api, queryClient, toldKey]);

  return told.map((assignmentId) => <CheckRecordKeeper key={assignmentId} assignmentId={assignmentId} />);
}

/** Writes down every check of a homework as it ends, from the page that is kept; asks for nothing but a mark it cannot tell the age of. */
function CheckRecordKeeper({ assignmentId }: { assignmentId: string }) {
  const api = useApi();
  const page = useQuery({
    queryKey: qk('studentWork', 'getHomework', assignmentId),
    queryFn: ({ signal }) => api.studentWork.getHomework(assignmentId, { signal }),
    enabled: false,
  });
  useCheckRecords(assignmentId, page.data?.assignment);
  return null;
}
