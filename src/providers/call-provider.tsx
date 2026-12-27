import { createContext, use, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { qk } from '@/api';
import type { LessonCallPage } from '@/api/types';
import {
  CALL_LEFT_REFRESH_MS,
  createCallSession,
  withoutViewer,
  type ActiveCall,
  type CallLesson,
  type CallSession,
  type CallSessionState,
  type OpenCallOptions,
} from '@/services/call';
import { registerCameraHolder } from '@/services/camera';
import { refreshQueries } from '@/services/query';
import { useOverlayCovered } from '@/ui';

import { getQueryClient } from './query';
import { getAppRuntime } from './services';
import { useSession } from './session-provider';

export type { CallLesson } from '@/services/call';

export type LessonCallValue = {
  call: ActiveCall | null;
  /** Connected, or getting the connection back. */
  live: boolean;
  /** A call the app was closed in, not older than 20 minutes: «Вернуться в звонок». */
  resumable: CallLesson | null;
  /** The call he has just hung up, for a few seconds: the same words, and that nobody sees him any more. */
  left: CallSessionState['left'];
  /** Replaces another call; the call of the same lesson that has not ended goes on. */
  open: (lesson: CallLesson, options?: OpenCallOptions) => void;
  /** Ends and forgets the call. */
  close: () => void;
  /** The red handset (`CallSession.hangUp`). */
  hangUp: (inWindow: boolean) => void;
  /** «Не возвращаться». */
  forget: () => void;
  /** Set by the focused call page, null when it is left: without a full place the call is a window. */
  setStage: (lessonId: string | null) => void;
  stageLessonId: string | null;
};

const LessonCallContext = createContext<LessonCallValue | null>(null);

/** The room notices a departure with a delay, and the button would count the viewer until the next poll (95 §7.1). */
function onLeft(lessonId: string, userId: string): void {
  const queryClient = getQueryClient();
  const queryKey = qk('lessonCalls', 'getCall', lessonId);
  queryClient.setQueryData<LessonCallPage>(queryKey, (page) => (page ? withoutViewer(page, userId) : undefined));
  setTimeout(() => void refreshQueries(queryClient, { queryKey, exact: true }), CALL_LEFT_REFRESH_MS);
}

function createSession(): CallSession {
  const { createCallEngine, storage } = getAppRuntime();
  return createCallSession({ createEngine: createCallEngine, storage, onLeft });
}

/** True from the moment the app goes to the background until it is active again; `inactive` (Control Centre, a system question) is not a leave. */
function useAppAway(): boolean {
  const [away, setAway] = useState(() => AppState.currentState === 'background');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'background') setAway(true);
      else if (next === 'active') setAway(false);
    });
    return () => subscription.remove();
  }, []);
  return away;
}

/**
 * The lesson video call of the app (docs/spec/95-sync-lesson-call.md §3.8.3; 96 R4): one call at a time, above the
 * navigator, so moving through the app does not touch it. The rules are in `createCallSession`; this component tells
 * it who is signed in and whether the app is in front, and lends the call's camera to a solution photo. Without a
 * call it does nothing. What is drawn is the business of `CallHost` (`@/screens/lesson-call`).
 */
export function LessonCallProvider({ children }: { children: ReactNode }) {
  const [session] = useState(createSession);
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  const { status, user, legal } = useSession();
  const away = useAppAway();
  const covered = useOverlayCovered();
  const engine = state.call?.engine ?? null;

  useEffect(() => () => session.detach(), [session]);

  // Signed out, somebody else signed in, or the rules of the platform came up in front of everything: the call ends. While the stored
  // session is being read nothing is known.
  const caller = legal.gate === 'ok' ? (user?.id ?? null) : null;
  const userId = status === 'signedIn' ? caller : status === 'signedOut' ? null : undefined;
  useEffect(() => {
    if (userId !== undefined) session.setUser(userId);
  }, [session, userId]);

  // The camera goes off with the app and comes back once the biometric lock has been passed.
  useEffect(() => {
    if (away) session.setForeground(false);
    else if (!covered) session.setForeground(true);
  }, [away, covered, session]);

  useEffect(() => (engine ? registerCameraHolder({ suspend: () => engine.suspendCamera() }) : undefined), [engine]);

  const value = useMemo<LessonCallValue>(
    () => ({ ...state, open: session.open, close: session.close, hangUp: session.hangUp, forget: session.forget, setStage: session.setStage }),
    [session, state],
  );

  return <LessonCallContext value={value}>{children}</LessonCallContext>;
}

/** The call of the app and what can be done with it. */
export function useLessonCall(): LessonCallValue {
  const value = use(LessonCallContext);
  if (!value) throw new Error('useLessonCall() must be called inside <LessonCallProvider>.');
  return value;
}
