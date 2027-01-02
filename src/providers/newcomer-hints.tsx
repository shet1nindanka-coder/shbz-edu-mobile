import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { qk, useApi } from '@/api';
import { hasHandedInNothing } from '@/domain/first-hand-in';

import { usePreferences } from './preferences-provider';

/**
 * [MOBILE] A new pupil has the hints on (102 · 1.4): they were off for everybody, and nobody told him that there are any. Mounted by `ShellEffects` for a
 * student. Once in a session the phone is asked whether anybody has chosen; only if nobody has, the server's answers say whether he is new.
 *
 * From then on it is an ordinary choice: the hints stay until he puts them away, they never go by themselves. Teachers and the developer are not asked.
 * No word is said of it. Renders nothing.
 */
export function NewcomerHints({ userId }: { userId: string }) {
  const { mayOfferHints } = usePreferences();
  const [asks, setAsks] = useState(false);
  useEffect(() => {
    let here = true;
    void mayOfferHints(userId).then((may) => {
      if (here && may) setAsks(true);
    });
    return () => {
      here = false;
    };
  }, [mayOfferHints, userId]);
  return asks ? <Newcomer userId={userId} onDecided={() => setAsks(false)} /> : null;
}

/**
 * New is who has done nothing yet: no homework of his was ever handed in and not one number of his has a mark. Not the age of the account — a login may lie
 * for a month before its first sign-in. By the two reads «Обзор» is drawn from: it comes with its hints, or without, in one moment.
 */
function Newcomer({ userId, onDecided }: { userId: string; onDecided: () => void }) {
  const api = useApi();
  const { giveHints } = usePreferences();
  const homeworks = useQuery({ queryKey: qk('studentWork', 'listHomeworks'), queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }) });
  const progress = useQuery({ queryKey: qk('studentStudy', 'getProgressTopics'), queryFn: ({ signal }) => api.studentStudy.getProgressTopics({ signal }) });
  // An answer of another day lies there while the one of today is on its way. Without a connection it is the best there is; without any answer
  // nothing is decided, and the next one, or the next start, decides.
  const isRead = homeworks.data !== undefined && progress.data !== undefined && !homeworks.isFetching && !progress.isFetching;
  const isNew = isRead && hasHandedInNothing(homeworks.data) && progress.data.topics.length === 0;
  useEffect(() => {
    if (!isRead) return;
    if (isNew) void giveHints(userId);
    onDecided();
  }, [giveHints, isNew, isRead, onDecided, userId]);
  return null;
}
