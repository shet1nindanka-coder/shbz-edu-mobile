import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useState, useSyncExternalStore, type ReactElement } from 'react';

import { qk, useApi } from '@/api';
import type { IsoDateTime } from '@/api/types';
import { zonedDayKey } from '@/domain/time-zone';
import { useI18n } from '@/i18n';
import { useAppNavigation, useScreenLive } from '@/navigation';
import { useLessonCall } from '@/providers';
import type { CallEnd } from '@/services/call';
import { clockSnapshot, subscribeClock } from '@/services/clock';

import { LessonCallButton } from './lesson-call-button';
import type { LessonCallButtonProps } from './lesson-call-button.types';
import { callGlance, callPhaseAt, lessonCallButtonState, startsAnew } from './logic';
import { showRejoin } from './rejoin-shown';

/** Who is in the call: asked for while the screen is in front and the call is open (the site's `POLL_MS`). */
const POLL_MS = 10_000;
const CLOCK_MS = 1_000;

const subscribeNothing = () => () => undefined;
const subscribeSecond = (notify: () => void) => subscribeClock(CLOCK_MS, notify);

/**
 * «Видеозвонок» of a lesson, always `outline` with the icon `video` (96 R3). A hook and not a component, because the
 * row around it has to know that there is no button now: null = none (no call for the lesson, not today, over).
 *
 * It lives in the screen, so it wakes the screen only when the button changes, not on every tick, poll or word said in
 * the call.
 */
export function useLessonCallButton(lesson: LessonCallButtonProps | null, { size, beside }: { size: 'sm' | 'md'; beside: boolean }): ReactElement | null {
  const api = useApi();
  const navigation = useAppNavigation();
  const screenLive = useScreenLive();
  const { zone } = useI18n();
  const { call: active, resumable, left, open, close } = useLessonCall();
  const lessonId = lesson?.lessonId ?? '';
  const call = lesson?.call ?? null;
  const offset = lesson?.serverOffsetMs ?? 0;

  // The window goes on by the server's clock between two reads of the lesson.
  const phase = useSyncExternalStore(
    subscribeSecond,
    useCallback(() => (call ? callPhaseAt(call, clockSnapshot(CLOCK_MS) + offset) : 'closed'), [call, offset]),
    () => call?.phase ?? 'closed',
  );
  const isOpen = phase === 'open';

  const { data: page, refetch } = useQuery({
    queryKey: qk('lessonCalls', 'getCall', lessonId),
    queryFn: ({ signal }) => api.lessonCalls.getCall(lessonId, { signal }),
    select: callGlance,
    enabled: isOpen,
    refetchInterval: screenLive && isOpen ? POLL_MS : false,
  });
  // Back on the screen: who is inside is minutes old by now.
  useEffect(() => {
    if (screenLive && isOpen) void refetch({ cancelRefetch: false });
  }, [isOpen, refetch, screenLive]);

  const engine = active?.lessonId === lessonId ? active.engine : null;
  const here = useSyncExternalStore(
    engine?.subscribe ?? subscribeNothing,
    () => (engine ? `${engine.getSnapshot().status} ${engine.getSnapshot().ended ?? ''}` : ''),
    () => '',
  );
  const [status, ended] = here.split(' ') as [string, CallEnd | ''];

  // «Удалён» and «завершён» are what the room said; what is true now only the server knows.
  const [recheckedEnd, setRecheckedEnd] = useState<string | null>(null);
  useEffect(() => {
    if (ended !== 'removed' && ended !== 'finished') return;
    let current = true;
    void refetch({ cancelRefetch: false }).then((result) => {
      if (current && result.isSuccess) setRecheckedEnd(here);
    });
    return () => {
      current = false;
      setRecheckedEnd(null);
    };
  }, [ended, here, refetch]);

  // The same offer floats over the other screens (`CallHost`); here the button is enough.
  const canReturn = lesson !== null && isOpen && resumable?.lessonId === lessonId;
  const hasJustLeft = lesson !== null && isOpen && left?.lessonId === lessonId;
  useEffect(() => ((canReturn || hasJustLeft) && screenLive ? showRejoin(lessonId) : undefined), [canReturn, hasJustLeft, lessonId, screenLive]);

  if (!lesson) return null;
  const now = clockSnapshot(CLOCK_MS) + offset;
  const state = lessonCallButtonState({
    call,
    page: isOpen ? page : undefined,
    now,
    here: engine ? { live: status === 'connected' || status === 'reconnecting', ended: ended || null } : null,
    resumable: canReturn,
    rechecked: recheckedEnd !== null && recheckedEnd === here,
    isToday: (moment: IsoDateTime) => zonedDayKey(moment, zone) === zonedDayKey(now, zone),
  });
  if (state.kind === 'none' || !call) return null;

  const onPress = () => {
    // A call to come back to is joined at once; otherwise its page starts with the check.
    if (state.kind === 'open' && state.rejoin && !state.blocked) open({ lessonId, title: lesson.title, role: call.role }, { joinNow: true });
    else if (state.kind === 'open' && startsAnew(ended || null)) close();
    navigation.open({ screen: 'lessonCall.main', lessonId });
  };
  return <LessonCallButton state={state} size={size} beside={beside} leaderName={call.role === 'student' ? lesson.leaderName : undefined} onPress={onPress} />;
}
