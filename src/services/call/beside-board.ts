// The floating window of a call and the whiteboard under it, which are drawn in two layers and have to make room for each other (round 10: a strip at the
// top lay on «Отмена» of a solution, and the finger switched the microphone off; a statement went onto the sheet under the strip). Each says where it
// stands; neither keeps the other waiting. In points of the window of the app. Memory only, no React Native.
import { useSyncExternalStore } from 'react';

/** What the board has to say or to ask at its top: «Сдать», what is selected, the line that goes by itself. */
export type BoardBar = { left: number; right: number; bottom: number };

let bar: BoardBar | null = null;
const listeners = new Set<() => void>();

/** null — nothing stands there. */
export function setBoardBar(next: BoardBar | null): void {
  if (next === bar || (next && bar && next.left === bar.left && next.right === bar.right && next.bottom === bar.bottom)) return;
  bar = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const boardBar = (): BoardBar | null => bar;

/** The window of the call goes down by as much as is missing, and comes back to its place afterwards. */
export const useBoardBar = (): BoardBar | null => useSyncExternalStore(subscribe, boardBar, boardBar);

export type WindowRect = { minX: number; minY: number; maxX: number; maxY: number };

let window: WindowRect | null = null;

export function setCallWindow(next: WindowRect | null): void {
  window = next;
}

/** Where the window of a call lies now, or its strip; null — there is none. Looked at when something is put on the sheet. */
export const callWindow = (): WindowRect | null => window;
