import { useSyncExternalStore } from 'react';

// Whether the first screen of this run is on the screen. The root navigator says so once the stored session is
// resolved; `LaunchCurtain`, which hangs above every provider the navigator needs, waits for it. A module value and
// not a context: it is set once per process and never goes back.
let ready = false;
const listeners = new Set<() => void>();

export function markLaunchReady(): void {
  if (ready) return;
  ready = true;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLaunchReady(): boolean {
  return useSyncExternalStore(subscribe, () => ready, () => ready);
}
