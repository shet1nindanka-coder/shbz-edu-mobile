// The marks that are on their way, outside the page they were pressed on (`@/domain/last-press`). The queue of a number lived with its page: left and opened
// again while an answer was slow in coming, the page knew nothing of the press that still waited — the number stood without a mark, and the older press reached
// the server after the new one («не решено» was pressed last, «решено» was what stayed). One queue per page: the homework of a student, «Занятия» of his card,
// the board of a lesson. Another session has queues of its own: what waited in the old one is not sent in its name.
import { createLastPress, type LastPress } from '@/domain/last-press';

import { marksSession, type LostMarkScope } from './lost-marks-store';

export type PressScope = LostMarkScope | `card-lessons:${string}`;

let session = marksSession();
const queues = new Map<PressScope, LastPress<never>>();

/** `same` — of the page, by which the scope is told apart; the one that came first stays. */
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
