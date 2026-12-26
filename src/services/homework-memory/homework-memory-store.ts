// What a teacher has just typed into one homework and would type again into the next one: the deadline of the last homework he
// has given, the beginning of a form handed over from another screen, the wish a draft was picked by. The test people set the
// same deadline by hand for every student of an evening.
//
// Memory only: nothing goes to the disk or to the server, and it is empty after a sign-out. Pure module (no React): a
// component reads the deadline through `useDeadlineSuggestion` (`@/components/date-time`).

import { clearLostMarks } from '@/services/lost-marks/lost-marks-store';

/** The beginning of «Новое ДЗ»; everything the form has no answer for stays as the form opens by itself. */
export type HomeworkDraftSeed = {
  studentId?: string;
  /** An instant (ISO), not the wall clock of the field. */
  deadlineAt?: string;
  note?: string;
  minutes?: number;
  numberIds?: readonly string[];
};

/** What the AI pick of a draft was asked for: the server keeps the numbers, not the words. */
export type HomeworkWish = { note: string; minutes: number };

let deadline: string | null = null;
let seed: HomeworkDraftSeed | null = null;
const wishes = new Map<string, HomeworkWish>();
const listeners = new Set<() => void>();
const wishListeners = new Set<() => void>();

function putDeadline(next: string | null): void {
  if (next === deadline) return;
  deadline = next;
  tell(listeners);
}

function tell(who: ReadonlySet<() => void>): void {
  // A copy: a listener may unsubscribe while it is being called.
  for (const listener of [...who]) listener();
}

/** Called when a homework has got its deadline (issued, drafted, moved): the instant, ISO. An unreadable one is not kept. */
export function rememberDeadline(iso: string): void {
  if (!Number.isNaN(Date.parse(iso))) putDeadline(iso);
}

/** The deadline of the last homework; null — none yet, or it has passed: nobody sets a deadline in the past. */
export function lastDeadline(now: number = Date.now()): string | null {
  return deadline !== null && Date.parse(deadline) > now ? deadline : null;
}

export function subscribeLastDeadline(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Lays the beginning of the next «Новое ДЗ» down, right before the form is opened. A later one replaces it. */
export function handDraftSeed(next: HomeworkDraftSeed): void {
  seed = next;
}

/**
 * What the next form begins with, for the first value of its state. It is only looked at: a render may be thrown away before it
 * comes to the screen (a section opened for the first time on the web), and what it has taken is gone with it.
 */
export function peekDraftSeed(): HomeworkDraftSeed | null {
  return seed;
}

/** Takes it, once — when the form is on the screen: the form after that begins empty. */
export function takeDraftSeed(): HomeworkDraftSeed | null {
  const taken = seed;
  seed = null;
  return taken;
}

export function rememberWish(planId: string, wish: HomeworkWish): void {
  wishes.set(planId, wish);
  tell(wishListeners);
}

export function wishOf(planId: string): HomeworkWish | null {
  return wishes.get(planId) ?? null;
}

export function subscribeWishes(listener: () => void): () => void {
  wishListeners.add(listener);
  return () => {
    wishListeners.delete(listener);
  };
}

/** Forgets everything: the next account must not see what the previous one was typing. */
export function forgetHomeworkMemory(): void {
  // Marks the server has not taken are of the same kind: what this teacher was doing.
  clearLostMarks();
  seed = null;
  wishes.clear();
  tell(wishListeners);
  putDeadline(null);
}
