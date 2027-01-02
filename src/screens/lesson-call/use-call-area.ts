import { useGlobalSearchParams, useSegments } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Keyboard, Platform } from 'react-native';

import { useDockFrame } from '@/navigation';
import { getAppRuntime, useSession } from '@/providers';
import { useBoardBar, useBoardNotes } from '@/services/call';
import { usePinnedFooters } from '@/ui';

import { CALL_WINDOW_KEY, DEFAULT_WINDOW, callWindowKey, parseWindowPrefs, type PinnedBlock, type WindowPrefs } from './window-logic';

/** Top edge of the keyboard in the window of the app; null while it is down. Always null on the web. */
function useKeyboardTop(): number | null {
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const ios = Platform.OS === 'ios';
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (event) => setTop(event.endCoordinates.screenY));
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setTop(null));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return top;
}

/**
 * What the window stands among: the dock, the buttons pinned under the page in front, the keyboard, the tools of a whiteboard. The host is
 * a layer of the root layout.
 */
export function useCallSurroundings() {
  const dock = useDockFrame();
  const segments = useSegments() as string[];
  const { lessonId } = useGlobalSearchParams<{ lessonId?: string }>();
  const keyboardTop = useKeyboardTop();
  const pinned = usePinnedFooters();
  const boardBar = useBoardBar();
  const notes = useBoardNotes();
  const onBoard = segments[0] === 'board' && segments.length === 2;
  // The notes of the board are a part of the floor: the window stands over them where the two would meet, and comes back.
  const footers: readonly PinnedBlock[] = onBoard ? (notes ? [notes] : []) : pinned;
  return {
    dock: dock.shown ? dock.inset : 0,
    keyboardTop,
    footers,
    onBoard,
    /** … and the bar of «Сдать» or of a selection there. */
    boardBar: onBoard ? boardBar : null,
    /** Whose whiteboard is in front. */
    boardOf: onBoard ? (lessonId ?? null) : null,
    onCallPage: segments[0] === 'call',
  };
}

function subscribeToAppState(notify: () => void): () => void {
  const subscription = AppState.addEventListener('change', notify);
  return () => subscription.remove();
}

/** False in the background; Control Centre and a system question are not a leave. */
export function useAppInFront(): boolean {
  return useSyncExternalStore(
    subscribeToAppState,
    () => AppState.currentState !== 'background',
    () => true,
  );
}

/** The stored window of a user; the one the whole device had goes to the first who asks. */
async function readWindow(userId: string): Promise<string | null> {
  const { storage } = getAppRuntime();
  const own = await storage.getItem(callWindowKey(userId));
  if (own !== null) return own;
  const common = await storage.getItem(CALL_WINDOW_KEY);
  if (common === null) return null;
  await storage.setItem(callWindowKey(userId), common);
  await storage.removeItem(CALL_WINDOW_KEY);
  return common;
}

/** Where the window stood on a page and on the whiteboard, its width, folded or open — as this user has left them. */
export function useWindowPrefs(): [WindowPrefs, (patch: Partial<WindowPrefs>) => void] {
  const userId = useSession().user?.id ?? null;
  const [prefs, setPrefs] = useState<WindowPrefs | null>(null);
  useEffect(() => {
    if (userId === null) return;
    let current = true;
    readWindow(userId).then(
      // Moved before the stored place has been read: the hand wins.
      (raw) => current && setPrefs((now) => now ?? parseWindowPrefs(raw)),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [userId]);
  const known = prefs ?? DEFAULT_WINDOW;
  const update = (patch: Partial<WindowPrefs>) => {
    const next = { ...known, ...patch };
    setPrefs(next);
    if (userId === null) return;
    // Without the storage only the place is not remembered.
    void getAppRuntime()
      .storage.setItem(callWindowKey(userId), JSON.stringify(next))
      .catch(() => undefined);
  };
  return [known, update];
}
