// The marks that are on their way, outside the page they were pressed on (`@/domain/last-press`). The queue of a number lived with its page: left and opened
// again while an answer was slow in coming, the page knew nothing of the press that still waited — the number stood without a mark, and the older press reached
// the server after the new one («не решено» was pressed last, «решено» was what stayed). One queue for what is marked, not for the page: the homework of a
// student; a lesson, whose numbers are marked on its own board and in «Занятия» of his card — with a queue on each page two requests of one number ran at once.
// Another session has queues of its own: what waited in the old one is not sent in its name.
import { createLastPress, type LastPress } from '@/domain/last-press';

import { marksSession, type LostMarkScope } from './lost-marks-store';

export type PressScope = LostMarkScope;

let session = marksSession();
const queues = new Map<PressScope, LastPress<never>>();

/** `same` — of what is marked there; the one that came first stays. */
export function lastPressOf<P>(scope: PressScope, same: (left: P, right: P) => boolean): LastPress<P> {
  if (session !== marksSession()) {
    session = marksSession();
    queues.clear();
  }
  const known = queues.get(scope) as LastPress<P> | undefined;
  if (known) return known;
  const queue = createLastPress<P>(same, marksSession);
  queues.set(scope, queue as LastPress<never>);
  return queue;
}

/** Several queues to look at as one (a list of lessons): their keys are of different numbers. The same map until something changes in one of them. */
export function pressesOf<P>(queues: readonly LastPress<P>[]): Pick<LastPress<P>, 'presses' | 'subscribe'> {
  let parts: readonly ReadonlyMap<string, P>[] = [];
  let all: ReadonlyMap<string, P> = new Map();
  return {
    presses() {
      const now = queues.map((queue) => queue.presses());
      if (now.some((part, index) => part !== parts[index])) {
        parts = now;
        all = new Map(now.flatMap((part) => [...part]));
      }
      return all;
    },
    subscribe(listener) {
      const stops = queues.map((queue) => queue.subscribe(listener));
      return () => stops.forEach((stop) => stop());
    },
  };
}
