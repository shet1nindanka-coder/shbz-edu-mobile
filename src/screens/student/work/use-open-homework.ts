import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

/** Not a key of the API: it stays in memory (`isPersistableQueryKey`), and a sign-out takes it away with the rest. */
const OPEN_KEY = ['openHomework'] as const;

/**
 * The homework in the right panel of a tablet. The section and a link to a homework are two copies of one screen, each with a
 * choice of its own: a homework done over the bell's link gave way to the one picked there an hour ago as soon as «дз» was
 * pressed. So the last one open is remembered for all of them, and a copy takes it up when it comes to the front; a link counts
 * for more on the copy it opened. `inFront` — a tablet, and this copy is what the student sees.
 */
export function useOpenHomework(linkedId: string | null, inFront: boolean): [pickedId: string | null, pick: (id: string) => void] {
  const queryClient = useQueryClient();
  const { data: lastId = null } = useQuery<string>({ queryKey: OPEN_KEY, queryFn: skipToken, staleTime: Infinity, gcTime: Infinity });
  // A copy that is drawn for the first time begins with it too: the list is there already, and the page would have chosen its first row.
  const [pickedId, setPickedId] = useState(linkedId ?? lastId);
  const [follows, setFollows] = useState(linkedId === null);
  const [wasInFront, setWasInFront] = useState(false);
  if (wasInFront !== inFront) {
    setWasInFront(inFront);
    if (!inFront) setFollows(true);
    else if (follows && lastId !== null) setPickedId(lastId);
  }
  useEffect(() => {
    if (inFront && pickedId !== null) queryClient.setQueryData(OPEN_KEY, pickedId);
  }, [inFront, pickedId, queryClient]);
  return [pickedId, setPickedId];
}
