/**
 * The lesson whose header says «Вернуться в звонок» on the screen in front. The chip with the same words over every other
 * screen (`CallHost`) keeps away while the button is there: two buttons for one thing.
 */
let shownFor: string | null = null;
const listeners = new Set<() => void>();

const set = (next: string | null): void => {
  if (next === shownFor) return;
  shownFor = next;
  listeners.forEach((listener) => listener());
};

/** Returns the function that takes it back. */
export function showRejoin(lessonId: string): () => void {
  set(lessonId);
  return () => {
    if (shownFor === lessonId) set(null);
  };
}

export const rejoinShownOf = (): string | null => shownFor;

export function subscribeRejoinShown(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
