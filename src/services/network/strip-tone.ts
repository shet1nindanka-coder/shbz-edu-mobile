// The strip about the missing connection over a page that is dark in both themes: the video call. Light over it, it hit the eye like a
// flash (Игорь, round 5). The strip is drawn at the root of the app, outside the theme of that page, so the page tells it.
import { useEffect, useSyncExternalStore } from 'react';

const owners = new Set<object>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const isDark = (): boolean => owners.size > 0;

/** While `active` the strip is that of the dark theme, and the clock over it stays light. */
export function useDarkOfflineStrip(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const owner = {};
    owners.add(owner);
    listeners.forEach((listener) => listener());
    return () => {
      owners.delete(owner);
      listeners.forEach((listener) => listener());
    };
  }, [active]);
}

export function useIsOfflineStripDark(): boolean {
  return useSyncExternalStore(subscribe, isDark, isDark);
}
