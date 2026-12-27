import { skipToken, useQuery, type QueryClient } from '@tanstack/react-query';

import { isApiError, isNetworkError } from '@/api';

/** A hand-in of a homework that has not come through. Kept until it does: left and come back, the page said nothing of it (Артём). */
export type HandInFailure = {
  /** The server's own words; null — no answer came, or not everything could be uploaded: the strip on top and the photos say why. */
  reason: string | null;
  /** The last check before the press: another one means that the homework has been handed in after all, only the answer was lost. */
  checkId: string | null;
  /** How many photos went with it: once he has put one more or taken one off it is another hand-in. */
  photos: number;
  /** The server would not take a photo of it at all: that one has gone, and «фото на месте» would not be true. */
  rejected?: boolean;
  /** The homework was with the teacher already («сдано, ждёт проверки»): only the check of the AI has not begun, and «ДЗ не сдано» would not be true. */
  handedIn?: boolean;
  /** A screen reader has heard of it. */
  spoken: boolean;
};

// Beside the answers of the app, so a sign-out and new demo data take it along. Not the shape of a key of the API: it stays in memory.
const keyOf = (assignmentId: string) => ['handInFailure', { assignmentId }] as const;

export function useHandInFailure(assignmentId: string): HandInFailure | null {
  return useQuery<HandInFailure | null>({ queryKey: keyOf(assignmentId), queryFn: skipToken, staleTime: Infinity }).data ?? null;
}

export function keepHandInFailure(queryClient: QueryClient, assignmentId: string, failure: HandInFailure | null): void {
  queryClient.setQueryData<HandInFailure | null>(keyOf(assignmentId), failure);
}

/** Whether the notice is still true of the page as it is now. */
export function handInFailureStands(failure: HandInFailure | null, page: { checkId: string | null; photos: number }): failure is HandInFailure {
  return failure !== null && failure.checkId === page.checkId && failure.photos === page.photos;
}

/** Why the server has refused, in its words; null — it has not answered, and what was not done is said by the title alone. */
export function serverReason(error: unknown): string | null {
  return isApiError(error) && !isNetworkError(error) && error.message ? error.message : null;
}
