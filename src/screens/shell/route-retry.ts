/**
 * «Попробовать снова» of a crashed screen (95-sync-shell §2.6; the site's `use-error-retry.ts`). Pure.
 *
 * Drawing the screen again over the answers it crashed on changes nothing, so the first press also marks every cached
 * answer stale. The same page crashing again within a minute says that the cached answers are what breaks it: the
 * second press drops them — while the device is online; offline they are all there is, and the user is told that there
 * is no connection.
 */

/** The same page crashing within this time after a retry is the same attempt. */
export const SAME_CRASH_MS = 60_000;

/**
 * The page that was tried again last, and when. In the module: a crash builds the error screen anew, and the new one
 * remembers nothing of the press before it.
 */
let lastRetry: { path: string; at: number } | null = null;

/** Asked when the error screen appears: this page was tried again less than a minute ago, and it did not help. */
export function crashedAgain(path: string, now: number): boolean {
  return lastRetry !== null && lastRetry.path === path && now - lastRetry.at < SAME_CRASH_MS;
}

/** The page is about to be drawn again. */
export function rememberRetry(path: string, now: number): void {
  lastRetry = { path, at: now };
}

export type RetryPlan =
  /** Mark every query stale and draw the page again. */
  | 'refresh'
  /** Remove the cached answers no screen is showing, then the same. */
  | 'dropCache'
  /** Nothing to try: say that there is no connection. */
  | 'offline';

export function planRetry(input: { again: boolean; online: boolean }): RetryPlan {
  if (!input.again) return 'refresh';
  return input.online ? 'dropCache' : 'offline';
}
