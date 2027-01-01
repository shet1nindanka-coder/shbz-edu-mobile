// The whiteboards that were left while something drawn on them had not reached the server. The outbox of a board is the one write
// that is repeated by itself (94 R6, 96 R38), and the banner says so: «правки отправятся, когда она вернётся». It lived with the page,
// and «К занятию» threw the line away without a word (test people, round 5). Now the engine of a page that is left waits here until its
// queue is empty or the board has closed; coming back takes the same one, with its lines and its «Отменить».
//
// This is the memory of a running app; what a closed one leaves behind lies in `board-disk.ts`. Pure module (no React, no React Native) — `tests/board-engine.test.ts`.

/** What is asked of an engine here (`BoardEngine`, `src/screens/board`). */
export type ParkedBoard = {
  /** Nothing is on its way, or the board has closed. */
  readonly idle: boolean;
  /** Stops everything but the outbox; `onSent` — once there is nothing more to send. */
  park(onSent: () => void): void;
  /** The connection is back. */
  retryNow(): void;
  dispose(): void;
};

export type BoardParking<T extends ParkedBoard = ParkedBoard> = {
  /** Grows with every `forgetAll`: a page that opened before it has nobody to send for any more. */
  era(): number;
  /** A page is left. With nothing on its way, or after the session it was opened in, its engine is simply stopped. */
  leave(key: string, board: T, era: number): void;
  /** The engine left at this place, still parked; it goes on with `start` once the page is there (`take`). */
  find(key: string): T | null;
  take(key: string): void;
  /** Sign-out, a reset of the demo data: what waits belongs to nobody now and is not sent. */
  forgetAll(): void;
};

export function createBoardParking<T extends ParkedBoard = ParkedBoard>(subscribeOnline: (listener: (online: boolean) => void) => () => void): BoardParking<T> {
  const parked = new Map<string, T>();
  let era = 0;
  let unsubscribe: (() => void) | null = null;

  const listen = () => {
    if (parked.size > 0) {
      unsubscribe ??= subscribeOnline((online) => {
        if (online) for (const board of [...parked.values()]) board.retryNow();
      });
      return;
    }
    unsubscribe?.();
    unsubscribe = null;
  };
  const remove = (key: string) => {
    parked.delete(key);
    listen();
  };

  return {
    era: () => era,
    leave(key, board, openedIn) {
      if (board.idle || openedIn !== era) {
        board.dispose();
        return;
      }
      const other = parked.get(key);
      if (other && other !== board) other.dispose();
      parked.set(key, board);
      listen();
      board.park(() => {
        // He is back already: the page has its engine.
        if (parked.get(key) !== board) return;
        remove(key);
        board.dispose();
      });
    },
    find: (key) => parked.get(key) ?? null,
    take: remove,
    forgetAll() {
      era += 1;
      for (const board of parked.values()) board.dispose();
      parked.clear();
      listen();
    },
  };
}
