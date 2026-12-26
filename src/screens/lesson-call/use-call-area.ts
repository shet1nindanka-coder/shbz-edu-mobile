import { useGlobalSearchParams, useSegments } from 'expo-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState, Keyboard, Platform } from 'react-native';

import { useDockFrame } from '@/navigation';
import { getAppRuntime } from '@/providers';
import { usePinnedFooterInset } from '@/ui';

import { CALL_WINDOW_KEY, DEFAULT_WINDOW, parseWindowPrefs, type WindowPrefs } from './window-logic';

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
 * What the window stands among: the dock, the button pinned under the page in front, the keyboard, the tools of a whiteboard. The host is
 * a layer of the root layout.
 */
export function useCallSurroundings() {
  const dock = useDockFrame();
  const segments = useSegments() as string[];
  const { lessonId } = useGlobalSearchParams<{ lessonId?: string }>();
  const keyboardTop = useKeyboardTop();
  const footer = usePinnedFooterInset();
  const onBoard = segments[0] === 'board' && segments.length === 2;
  return {
    dock: dock.shown ? dock.inset : 0,
    keyboardTop,
    footer,
    onBoard,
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

/** Where the window stood on a page and on the whiteboard, its width, folded or open — as they were left. */
export function useWindowPrefs(): [WindowPrefs, (patch: Partial<WindowPrefs>) => void] {
  const [prefs, setPrefs] = useState<WindowPrefs | null>(null);
  useEffect(() => {
    let current = true;
    getAppRuntime()
      .storage.getItem(CALL_WINDOW_KEY)
      .then(
        // Moved before the stored place has been read: the hand wins.
        (raw) => current && setPrefs((now) => now ?? parseWindowPrefs(raw)),
        () => undefined,
      );
    return () => {
      current = false;
    };
  }, []);
  const known = prefs ?? DEFAULT_WINDOW;
  const update = (patch: Partial<WindowPrefs>) => {
    const next = { ...known, ...patch };
    setPrefs(next);
    // Without the storage only the place is not remembered.
    void getAppRuntime()
      .storage.setItem(CALL_WINDOW_KEY, JSON.stringify(next))
      .catch(() => undefined);
  };
  return [known, update];
}
