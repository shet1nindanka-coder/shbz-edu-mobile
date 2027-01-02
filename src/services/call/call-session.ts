/**
 * The one lesson call of the app, without React (docs/spec/95-sync-lesson-call.md §3.8.3, §3.4.6; the site's
 * `call-provider.tsx`). It owns the engine's life: opening a call replaces another one, the check before a call is
 * closed when its page is left, a running call is remembered for «Вернуться в звонок», a sign-out ends it.
 *
 * `LessonCallProvider` (`src/providers/call-provider.tsx`) is the thin React half; timers are the global ones, so the
 * tests drive them with `mock.timers` (`tests/call-session.test.ts`).
 */
import type { LessonCallPage } from "@/api/types";
import type { KeyValueStorage } from "@/services/preferences/preferences-store";

import { CALL_RESUME_WINDOW_MS, RESUMABLE_CALL_KEY, resumableCall, type CallLesson, type StoredCall } from "./call-storage";
import type { CallEngine, CreateCallEngine } from "./types";

/** The page of a call that was not joined is left: the camera must not stay on longer than this (the site's 800 ms). */
export const CALL_ABANDON_MS = 800;
/** The room notices a departure with a delay: who is inside is read again this much later (95 §7.1). */
export const CALL_LEFT_REFRESH_MS = 4_000;
/** So long after the viewer has hung up the way back stands where the call was. */
export const CALL_LEFT_OFFER_MS = 8_000;
/** How often a running call is written down: the OS may close the app at any moment. */
const ALIVE_MARK_MS = 60_000;

export type ActiveCall = CallLesson & {
  engine: CallEngine;
  /** Opened to join at once («Вернуться в звонок»): there is no check before it, and none may flash by. */
  straight: boolean;
};

export type CallSessionState = {
  call: ActiveCall | null;
  /** Connected, or getting the connection back. */
  live: boolean;
  /** A call the app was closed in, not older than `CALL_RESUME_WINDOW_MS`. */
  resumable: CallLesson | null;
  /** The call the viewer has just hung up himself, for a moment (`CALL_LEFT_OFFER_MS`); `inWindow` — it was a window over another screen. */
  left: (CallLesson & { inWindow: boolean }) | null;
  /** The lesson whose call page is in front; null = no full place, the call lives in its window. */
  stageLessonId: string | null;
};

export type OpenCallOptions = { joinNow?: boolean; takeover?: boolean };

export interface CallSession {
  subscribe(listener: () => void): () => void;
  /** Same reference until something changes. */
  getState(): CallSessionState;
  /** Replaces another call. The call of the same lesson that has not ended goes on (`joinNow` then joins it). */
  open(lesson: CallLesson, options?: OpenCallOptions): void;
  /** Ends and forgets the call. */
  close(): void;
  /**
   * The red handset: ends the call, and one the viewer was in is offered for a moment more — he sees that he has left it, and a press by
   * mistake costs one more press (Даша, Софья, round 8). The check before a call and one that has ended are only closed.
   */
  hangUp(inWindow: boolean): void;
  /** «Не возвращаться». */
  forget(): void;
  setStage(lessonId: string | null): void;
  /** The signed-in user; null = signed out. A change of the user ends the call. */
  setUser(userId: string | null): void;
  setForeground(foreground: boolean): void;
  /**
   * The React tree goes away (a crash of the root, a reload): the devices are freed at once. The record of a running
   * call stays, so the next tree offers to come back.
   */
  detach(): void;
}

export type CallSessionDeps = {
  createEngine: CreateCallEngine;
  storage: KeyValueStorage;
  /** The viewer is not in the call of `lessonId` any more: he left, it ended, or the app ended it. */
  onLeft(lessonId: string, userId: string): void;
};

const EMPTY: CallSessionState = { call: null, live: false, resumable: null, left: null, stageLessonId: null };

export function createCallSession({ createEngine, storage, onLeft }: CallSessionDeps): CallSession {
  let state = EMPTY;
  const listeners = new Set<() => void>();
  /** undefined = not known yet (the stored session is being restored). */
  let userId: string | null | undefined;
  let foreground = true;
  let unsubscribeEngine: (() => void) | null = null;
  let abandonTimer: ReturnType<typeof setTimeout> | undefined;
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;
  let leftTimer: ReturnType<typeof setTimeout> | undefined;
  let aliveTimer: ReturnType<typeof setInterval> | undefined;
  /** Bumped by everything that makes a read of the stored call, still on its way, out of date. */
  let reading = 0;
  /**
   * There is only the check before the call, or its page has said why the entry has failed: without the page nothing of it
   * is needed. A way back that has failed in the window is not that — the window tells why.
   */
  let checking = false;
  /** The device may hold a record of a call (one of the last run until it has been read). */
  let recorded = true;

  function set(patch: Partial<CallSessionState>): void {
    const keys = Object.keys(patch) as (keyof CallSessionState)[];
    if (keys.every((key) => patch[key] === state[key])) return;
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }

  /** Writes the running call down; `at` moves on while it goes on. */
  function remember(): void {
    if (!state.call || !userId) return;
    const { lessonId, title, role } = state.call;
    const stored: StoredCall = { lessonId, title, role, userId, at: Date.now() };
    recorded = true;
    // Without the storage there is only no «Вернуться в звонок».
    void storage.setItem(RESUMABLE_CALL_KEY, JSON.stringify(stored)).catch(() => undefined);
  }

  /** The offer to come back goes; the record of the call stays until the call has ended. */
  function withdrawOffer(): void {
    reading += 1;
    clearTimeout(expiryTimer);
    clearTimeout(leftTimer);
    set({ resumable: null, left: null });
  }

  function forget(): void {
    withdrawOffer();
    if (!recorded) return;
    recorded = false;
    void storage.removeItem(RESUMABLE_CALL_KEY).catch(() => undefined);
  }

  async function readResumable(owner: string): Promise<void> {
    const attempt = (reading += 1);
    const raw = await storage.getItem(RESUMABLE_CALL_KEY).catch(() => null);
    if (attempt !== reading || state.call) return;
    const stored = resumableCall(raw, owner, Date.now());
    if (!stored) {
      if (raw !== null) forget();
      return;
    }
    const { lessonId, title, role, at } = stored;
    set({ resumable: { lessonId, title, role } });
    // The offer goes stale while the app is open, too. A clock that was set back must not prolong it.
    expiryTimer = setTimeout(forget, Math.min(CALL_RESUME_WINDOW_MS, at + CALL_RESUME_WINDOW_MS - Date.now()));
  }

  function setLive(live: boolean): void {
    if (live === state.live) return;
    if (live) {
      remember();
      aliveTimer = setInterval(remember, ALIVE_MARK_MS);
    } else {
      clearInterval(aliveTimer);
      if (state.call && userId) onLeft(state.call.lessonId, userId);
    }
    set({ live });
  }

  /** The check before a call, or a call the user has left: without its page in front nothing needs it. */
  function isAbandoned(): boolean {
    const { call, stageLessonId } = state;
    if (!call || stageLessonId === call.lessonId) return false;
    const { status, ended, problem } = call.engine.getSnapshot();
    return status === "ended" ? ended === "left" : status === "preview" && (checking || !problem);
  }

  function watchAbandoned(): void {
    if (!state.call) return;
    const { status, problem } = state.call.engine.getSnapshot();
    if (status === "preview") checking ||= Boolean(problem) && state.stageLessonId === state.call.lessonId;
    else if (status !== "connecting") checking = false;
    if (!isAbandoned()) {
      clearTimeout(abandonTimer);
      abandonTimer = undefined;
    } else {
      // Not started anew by every change of the snapshot, or a busy one would keep the camera on.
      abandonTimer ??= setTimeout(() => {
        abandonTimer = undefined;
        if (isAbandoned()) putAway();
      }, CALL_ABANDON_MS);
    }
  }

  function followEngine(): void {
    if (!state.call) return;
    const { status } = state.call.engine.getSnapshot();
    setLive(status === "connected" || status === "reconnecting");
    // Hung up, finished, moved to another device: there is nothing to come back to.
    if (status === "ended") forget();
    watchAbandoned();
  }

  /** Lets the current engine go; the state is left to the caller. */
  function release(): void {
    if (!state.call) return;
    unsubscribeEngine?.();
    unsubscribeEngine = null;
    clearTimeout(abandonTimer);
    abandonTimer = undefined;
    setLive(false);
    state.call.engine.dispose();
  }

  function open(lesson: CallLesson, { joinNow = false, takeover }: OpenCallOptions = {}): void {
    const current = state.call;
    if (current?.lessonId === lesson.lessonId && current.engine.getSnapshot().status !== "ended") {
      if (joinNow) void current.engine.join({ takeover });
      return;
    }
    const { lessonId, title, role } = lesson;
    // Created first: a factory that throws leaves the running call alone.
    const engine = createEngine({ lessonId, role, userId: userId ?? null });
    release();
    withdrawOffer();
    if (!foreground) engine.setForeground(false);
    unsubscribeEngine = engine.subscribe(followEngine);
    checking = !joinNow;
    set({ call: { lessonId, title, role, engine, straight: joinNow } });
    void (joinNow ? engine.join({ takeover }) : engine.prepare());
    followEngine();
  }

  /**
   * Without its page nothing of it is needed. A way back that has failed for want of the internet is not a call he has left: once the
   * connection is back the window with the reason gives way to «Вернуться в звонок».
   */
  function putAway(): void {
    if (checking || !userId || state.call?.engine.getSnapshot().status !== "preview") {
      close();
      return;
    }
    release();
    set({ call: null });
    void readResumable(userId);
  }

  function close(): void {
    release();
    set({ call: null });
    forget();
  }

  function hangUp(inWindow: boolean): void {
    const { call, live } = state;
    close();
    if (!call || !live) return;
    const { lessonId, title, role } = call;
    set({ left: { lessonId, title, role, inWindow } });
    leftTimer = setTimeout(() => set({ left: null }), CALL_LEFT_OFFER_MS);
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getState: () => state,
    open,
    close,
    hangUp,
    forget,
    setStage(lessonId) {
      set({ stageLessonId: lessonId });
      watchAbandoned();
    },
    setUser(next) {
      if (next === userId) return;
      // Somebody was signed in: his call is not the next one's. Nobody was, and nobody is: only the record goes.
      if (userId || next === null) close();
      userId = next;
      if (next !== null && !state.call) void readResumable(next);
    },
    setForeground(next) {
      if (next === foreground) return;
      foreground = next;
      state.call?.engine.setForeground(next);
      // The last sure moment to write: a phone closes apps in the background without a word.
      if (!next && state.live) remember();
    },
    detach() {
      withdrawOffer();
      release();
      set(EMPTY);
      userId = undefined;
    },
  };
}

/** The state of a call as it is right after the viewer has left it: the counter of the button must not count him. */
export function withoutViewer(page: LessonCallPage, userId: string): LessonCallPage {
  return { ...page, people: page.people.filter((person) => person.id !== userId), myDevice: null };
}
