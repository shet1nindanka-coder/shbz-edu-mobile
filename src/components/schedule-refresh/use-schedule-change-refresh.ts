import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { IsoDateTime, ScheduleLessonDto } from '@/api/types';
import { MAX_TIMER_DELAY_MS } from '@/domain/lesson-status';
import { nextScheduleChangeAt } from '@/domain/schedule-view';
import { correctedNow } from '@/domain/server-clock';
import { useScreenFocused } from '@/navigation';

/**
 * Slack after the moment before the refetch: the server derives the new status from its own clock at call
 * time, so asking a little after the start / end makes sure it has already moved.
 */
const AFTER_CHANGE_MS = 1_000;

type Received = { serverNow: IsoDateTime | undefined; at: number };

/**
 * A schedule re-reads itself when a lesson starts or ends by the clock (the site's `LessonStartWatcher` over
 * `nextScheduleChangeAt`; 93-sync-student R-RT1, 93-sync-lessons §2.8; 94 §5). Nobody pushes an event at
 * that moment, and without it a student pressed «Записаться» on a lesson that had begun and got a refusal.
 *
 * While the screen is focused, one timer is armed at the next start or end of a lesson that is not FINISHED,
 * in server time (`serverNow` of the response, corrected by the device time it arrived at), capped at
 * 2³¹−1 ms. It calls `refetch`, and the new data re-arm it. Returning to the app re-arms it too (a timer
 * frozen during sleep fires late); a moment passed meanwhile refetches at once. The `schedule-changed`
 * invalidation stays as it is — this covers the changes that come from time alone.
 */
export function useScheduleChangeRefresh(
  lessons: readonly Pick<ScheduleLessonDto, 'startsAt' | 'durationMinutes' | 'status'>[] | undefined,
  serverNow: IsoDateTime | undefined,
  refetch: () => unknown,
): void {
  const focused = useScreenFocused();
  const latestRefetch = useRef(refetch);
  useEffect(() => {
    latestRefetch.current = refetch;
  });
  // The device time at which this `serverNow` arrived: the pair gives the server clock (`correctedNow`).
  const received = useRef<Received>({ serverNow: undefined, at: 0 });
  const [wakes, setWakes] = useState(0);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') setWakes((count) => count + 1);
    });
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!focused || !lessons) return undefined;
    const deviceNow = Date.now();
    if (received.current.serverNow !== serverNow) received.current = { serverNow, at: deviceNow };
    const now = correctedNow(serverNow, received.current.at, deviceNow);
    const next = nextScheduleChangeAt(lessons, now);
    if (next === null) return undefined;
    const delay = Math.max(0, Date.parse(next) - now) + AFTER_CHANGE_MS;
    if (!Number.isFinite(delay) || delay > MAX_TIMER_DELAY_MS) return undefined;
    const timer = setTimeout(() => latestRefetch.current(), delay);
    return () => clearTimeout(timer);
  }, [focused, lessons, serverNow, wakes]);
}
