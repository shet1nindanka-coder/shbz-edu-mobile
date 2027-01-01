// What is drawn without the connection reaches the board also after the app was closed [MOBILE]: the pill says «Отправим, когда появится связь», and the
// queue lived in the engine alone (Мария, round 10). The engine tells its queue whenever it changes, `boardDisk` writes it down; the engine of a page that
// is opened anew takes up what lies there. Pure — `tests/board-engine.test.ts`.
import type { BoardDisk } from '@/services/board-outbox';

import type { BoardEngine } from './board-engine';

/** Of whom and of which lesson: another account on the phone never gets it. */
export const boardPlace = (userId: string, lessonId: string): string => `${userId} ${lessonId}`;

/** One reading for an engine: it goes on after its page (`boardParking`), and the page that takes it back does not read again. */
const bound = new WeakSet<BoardEngine>();

/**
 * `isHis` — the session the page was opened in is still on: after a sign-out nothing is written. Until the disk has been read nothing is written to it
 * either: a first line drawn meanwhile would take the place of what lies there.
 */
export function keepOutbox(engine: BoardEngine, place: string, { disk, isHis }: { disk: Pick<BoardDisk, 'read' | 'save' | 'forget'>; isHis: () => boolean }): void {
  if (bound.has(engine)) return;
  bound.add(engine);
  void disk.read(place).then((left) => {
    if (!isHis()) return;
    if (engine.stopped) {
      // The page was left before this moment with nothing to send: what lies there waits for the next one.
      bound.delete(engine);
      return;
    }
    const write = (unsent: BoardEngine['unconfirmed']) => {
      if (!isHis()) return;
      if (unsent.length > 0) disk.save(place, unsent);
      else disk.forget(place);
    };
    engine.onQueue(write);
    engine.takeUp(left);
    // Drawn while the disk was read; or the board has closed, and there is nothing to send to any more.
    if (left.length === 0 ? engine.unconfirmed.length > 0 : engine.closed) write(engine.unconfirmed);
  });
}
