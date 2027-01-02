// [MOBILE] A mark is never switched off while it is being saved (docs/spec/101-sync-contract.md §10.1, 101-sync-rest §2.4). The site's teacher pressed
// «С ошибками», corrected himself to «Решено» at once, and the second press was lost without a word: the buttons were locked for the time of the
// request. The site queues the last press in the review of a homework; here one rule holds in all three places that had the bug — a homework,
// «Занятия» of the card, the board of a lesson.
//
// One request of a number at a time. What is pressed meanwhile is shown at once by the page and waits; the last press wins; it goes when the first is
// done, unless it says what has just been saved. Refused — nothing more is sent: the page goes back to what the server has TAKEN last (not to what stood
// there before the first press) and keeps the LAST press for «Повторить».
//
// The loop is the `mutationFn` of the page's mutation (`run`), so a page that is left does not drop the press that waits; and the queue itself lives outside the
// page (`useLastPress` of `@/services/lost-marks`), so the page that is opened again waits for it and shows it. `press` claims the number
// synchronously: a mutation reaches its `mutationFn` only some microtasks after the tap, and a second tap may come before.

export type LastPress<P> = {
  /**
   * A press on `key`. `true` — nothing of it is on its way: start the mutation, whose `mutationFn` is `run`. `false` — one is: this press waits for it, in
   * the place of the one that waited before, and no mutation is started.
   */
  press(key: string, value: P): boolean;
  /** What is on its way, by key: the last press, whether it has been sent or waits. Its keys are `busy`, never `disabled`. The same map until something changes. */
  presses: () => ReadonlyMap<string, P>;
  /**
   * What the server has taken last, by key, with the time it was written (`savedAt`, of the steps): a read that left before that has not seen it, and a page whose
   * read says when it left draws this over it, whichever page has sent it. The same map until something changes.
   */
  saved: () => ReadonlyMap<string, { value: P; at: number }>;
  subscribe: (listener: () => void) => () => void;
  /**
   * Sends the press that has claimed `key`, then what has been pressed meanwhile, until nothing waits. Resolves with the answer to the last one sent.
   * `taken` — after each that the server has accepted: what the number goes back to when the next is refused; `savedAt` — when it was written, by the clock of
   * the server, ms (`saved`). `refused` — the last press of all, sent or not, and why: whoever keeps it tells every page, not only the one that has sent it; the
   * promise then rejects with the very error of `send`, so the central handling of errors sees it.
   */
  run<R>(
    key: string,
    steps: { send: (value: P) => Promise<R>; savedAt?: (answer: R) => number; taken?: (value: P, answer: R) => void; refused?: (last: P, error: unknown) => void },
  ): Promise<R>;
};

/**
 * `same` — two presses that ask the server for the same (the value; of a homework also what the teacher had `seen`): the second is not sent. `session` — who
 * presses (`marksSession` of `@/services/lost-marks`): once it is another one, the press that waits is not sent — it would go in the name of whoever has
 * signed in meanwhile — and a refusal is nobody's to keep.
 */
export function createLastPress<P>(same: (left: P, right: P) => boolean, session: () => unknown = () => null): LastPress<P> {
  /** `waiting` is a box: a mark taken off is `null` in some of the places. */
  const numbers = new Map<string, { sending: P; waiting: { value: P } | null; of: unknown }>();
  let shown: ReadonlyMap<string, P> = new Map();
  let saved: ReadonlyMap<string, { value: P; at: number }> = new Map();
  const listeners = new Set<() => void>();
  const tell = () => {
    shown = new Map([...numbers].map(([key, { sending, waiting }]) => [key, waiting ? waiting.value : sending]));
    for (const listener of [...listeners]) listener();
  };
  return {
    press(key, value) {
      const number = numbers.get(key);
      if (number) number.waiting = { value };
      else numbers.set(key, { sending: value, waiting: null, of: session() });
      tell();
      return !number;
    },
    presses: () => shown,
    saved: () => saved,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async run(key, { send, savedAt, taken, refused }) {
      const number = numbers.get(key);
      if (!number) throw new Error(`last-press: nothing was pressed for «${key}»`);
      try {
        for (;;) {
          const answer = await send(number.sending);
          // Told by `tell` at the end: until then a press of this number lies over it.
          if (savedAt) saved = new Map(saved).set(key, { value: number.sending, at: savedAt(answer) });
          taken?.(number.sending, answer);
          const next = number.waiting;
          number.waiting = null;
          if (!next || same(next.value, number.sending) || session() !== number.of) return answer;
          number.sending = next.value;
        }
      } catch (error) {
        if (session() === number.of) refused?.(number.waiting ? number.waiting.value : number.sending, error);
        throw error;
      } finally {
        numbers.delete(key);
        tell();
      }
    },
  };
}
