import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Not a key of the API: it stays in memory (`isPersistableQueryKey`), and a sign-out takes it away with the rest. */
const OPEN_KEY = ['openHomework'] as const;

/**
 * `byHand` — he has opened it himself, or has begun something in it: only then does a window that becomes narrow go on with it. One the
 * page had chosen for the panel is no page of his, and one he has closed stays closed.
 */
export type OpenHomework = {
  id: string;
  byHand: boolean;
  /** He has left it for the list, in a narrow window: the panel of a tablet goes on showing it, a page of its own it is no more. */
  closed?: boolean;
};

const closedOf = ({ id }: OpenHomework): OpenHomework => ({ id, byHand: false, closed: true });

/**
 * The homework in the right panel of a tablet. The section and a link to a homework are two copies of one screen, each with a
 * choice of its own: a homework done over the bell's link gave way to the one picked there an hour ago as soon as «дз» was
 * pressed. So the last one open is remembered for all of them — in a narrow window too, where a homework is a page of its own —, and a
 * copy takes it up when it comes to the front of a tablet; a link counts for more on the copy it opened. `live` — this copy is what the
 * student sees.
 */
export function useOpenHomework(
  linkedId: string | null,
  { live, tablet }: { live: boolean; tablet: boolean },
): { open: OpenHomework | null; pick: (next: OpenHomework) => void; close: () => void } {
  const queryClient = useQueryClient();
  const { data: last = null } = useQuery<OpenHomework>({ queryKey: OPEN_KEY, queryFn: skipToken, staleTime: Infinity, gcTime: Infinity });
  // A copy that is drawn for the first time begins with it too: the list is there already, and the page would have chosen its first row.
  const [open, setOpen] = useState<OpenHomework | null>(linkedId === null ? last : { id: linkedId, byHand: true });
  const inFront = live && tablet;
  const [follows, setFollows] = useState(linkedId === null);
  const [wasInFront, setWasInFront] = useState(false);
  if (wasInFront !== inFront) {
    setWasInFront(inFront);
    if (!inFront) setFollows(true);
    else if (follows && last !== null) setOpen(last);
  }
  // The list of a narrow window has nothing open, and must not speak over the page that was opened from it.
  const speaks = live && (tablet || linkedId !== null);
  useEffect(() => {
    if (speaks && open !== null) queryClient.setQueryData(OPEN_KEY, open);
  }, [open, queryClient, speaks]);
  const close = useCallback(() => {
    if (open === null) return;
    setOpen(closedOf(open));
    queryClient.setQueryData(OPEN_KEY, closedOf(open));
  }, [open, queryClient]);
  // The page that was pushed over the list of a narrow window is closed by leaving it: «‹ Домашние задания» did not say so, and the next
  // change of the window opened the homework over the list once more. Left on a tablet it is not: there the panel of the section shows it.
  const page = useRef<string | null>(null);
  useEffect(() => {
    page.current = linkedId !== null && !tablet && open !== null ? open.id : null;
  }, [linkedId, open, tablet]);
  useEffect(
    () => () => {
      const id = page.current;
      if (id !== null) queryClient.setQueryData<OpenHomework>(OPEN_KEY, (known) => (known?.id === id ? closedOf(known) : known));
    },
    [queryClient],
  );
  return { open, pick: setOpen, close };
}
