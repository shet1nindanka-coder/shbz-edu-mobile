/**
 * The lesson whose call button stands on the screen in front while there is a call of it to come back to: after a restart it says «Вернуться в звонок», after
 * the red handset «Видеозвонок». The chip over every other screen (`CallHost`) is no button there: two for one thing, and it lay on this one.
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
