// What a question does with a refusal (round 5 of the test people): it closes only when it has worked. Refused, it stays with its data
// and says why right over its buttons, and the live button is the retry; a lost connection used to close it, take the picked time away and
// leave a line on a page nobody was looking at. Pure — unit-tested in tests/planner-refusal.test.ts.
import { failedActionText, hasErrorCode } from '@/api';

/**
 * There is nothing to press again: what was asked about is gone, has begun, is over, or was never his to change. Such a question closes,
 * and the page — which is read again — says why.
 */
const FINAL_CODES = ['lessonNotFound', 'draftNotFound', 'alreadyStarted', 'alreadyFinished', 'deleteOnlyPrimary', 'releaseClosed', 'lessonNotActive'] as const;

export function isFinalRefusal(error: unknown): boolean {
  return hasErrorCode(error, ...FINAL_CODES);
}

/** What the question says over its buttons; null — nothing was refused, or it closes. `fallback` — what was not done, in its own words. */
export function refusalText(error: unknown, fallback: string): string | null {
  return error === null || error === undefined || isFinalRefusal(error) ? null : failedActionText(error, fallback);
}

/** The callbacks of `mutate` for a question that `close`s: when it has worked, and when it cannot be pressed again. */
export function closesQuestion(close: () => void): { onSuccess: () => void; onError: (error: unknown) => void } {
  return {
    onSuccess: close,
    onError: (error) => {
      if (isFinalRefusal(error)) close();
    },
  };
}
