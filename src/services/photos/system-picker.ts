// Whether a picker or the camera of the system is in front (the photo library, the camera with its question, the files). None of them is a window of the app,
// so `useNativeWindows()` does not know of it; on iOS no modal can be presented over one (docs/spec/101-sync-contract.md §7.2). Counted until the picked file is
// ready: for iOS the picker is still leaving then. Memory only, no React Native.
import { useSyncExternalStore } from 'react';

let open = 0;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((listener) => listener());

/** Runs a picker; whatever it ends with, it is not in front any more. */
export async function whilePicking<T>(pick: () => Promise<T>): Promise<T> {
  open += 1;
  tell();
  try {
    return await pick();
  } finally {
    open -= 1;
    tell();
  }
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const isSystemPickerOpen = (): boolean => open > 0;

export const useSystemPicker = (): boolean => useSyncExternalStore(subscribe, isSystemPickerOpen, isSystemPickerOpen);
