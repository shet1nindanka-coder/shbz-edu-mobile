/**
 * What a read the user did not ask for does when it finds no server (95-sync-shell §2.6; the site's
 * `lib/background-refresh.ts`): over data that is already on the screen it says nothing and is tried again
 * after 3, 6, 12 and then every 30 s, at once when the device is back online. Pure rules; `refreshQueries`
 * arms the retries, `refreshFailureOf` (`@/components/load-failure`) keeps the notices silent.
 */
import { hasErrorCode, isNetworkError } from '@/api/errors';

export const BACKGROUND_RETRY_DELAYS_MS = [3_000, 6_000, 12_000, 30_000] as const;

/** The pause after the n-th failure in a row (1-based). */
export function backgroundRetryDelay(failures: number): number {
  const index = Math.min(Math.max(1, Math.floor(failures)), BACKGROUND_RETRY_DELAYS_MS.length) - 1;
  return BACKGROUND_RETRY_DELAYS_MS[index];
}

/** No answer at all, or a server that is not there for a moment (`503 serviceUnavailable`): it passes by itself. */
export function isPassingFailure(error: unknown): boolean {
  return isNetworkError(error) || hasErrorCode(error, 'serviceUnavailable');
}
