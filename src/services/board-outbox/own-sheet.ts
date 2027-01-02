// The sheet of the whiteboard a student has chosen or begun to write on (`@/domain/whiteboard-own-page`), on the disk: after a restart the board opens at it
// again. One record, of the last board. Writes go one after the other: «sheet 4» and then «none» must not end as «sheet 4». A sign-out and new demo data
// erase it with what the boards have not sent (`forgetParkedBoards`). Pure module, the storage is injected — `tests/whiteboard-own-page.test.ts`.
import { OWN_PAGE_KEY, readOwnPage, saveOwnPage } from '@/domain/whiteboard-own-page';

import type { KeyValueStorage } from '../preferences';

type Of = { lessonId: string; userId: string };

export type BoardOwnSheet = {
  read(of: Of): Promise<number | null>;
  /** null — he goes with the teacher again. */
  save(of: Of, page: number | null): void;
  forget(): Promise<void>;
};

const noop = () => undefined;

export function createBoardOwnSheet(storage: KeyValueStorage): BoardOwnSheet {
  let disk: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const turn = disk.then(work);
    disk = turn.catch(noop);
    return turn;
  };
  return {
    read: (of) => inTurn(() => readOwnPage(of, storage)),
    save: (of, page) => void inTurn(() => saveOwnPage(of, page, storage)),
    forget: () => inTurn(() => storage.removeItem(OWN_PAGE_KEY)).catch(noop),
  };
}
