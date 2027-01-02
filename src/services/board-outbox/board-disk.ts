// What is drawn on a whiteboard without the connection, on the disk: the pill promises «Отправим, когда появится связь», and an app that was closed
// in the meantime lost the line without a word (Мария, round 10). The outbox of a board (94 R6, 96 R38) writes here while the server has
// not answered; a page that opens the board again within a day goes on sending.
//
// Never logged. One value for all boards of the person who is signed in: a sign-out and a reset of the demo data remove it whole. Pure module, the storage
// is injected — `tests/board-disk.test.ts`.
import type { WhiteboardItemData, WhiteboardOp } from '@/domain/whiteboard';

import type { KeyValueStorage } from '../preferences';

export const BOARD_DISK_STORAGE_KEY = 'shbz-board-outbox';

/** An op of the outbox (`ClientOp` of the board): lines, shapes, texts, moves, removals. A picture is not an op: it goes with its file. */
export type BoardOp = Exclude<WhiteboardOp, { type: 'update' }> | { type: 'update'; id: string; data: WhiteboardItemData };

export type BoardDisk = {
  /** `place` — `${userId} ${lessonId}`; the ops as they stand in the outbox, the oldest first. None of them — nothing is kept. */
  save(place: string, ops: readonly BoardOp[]): void;
  /** What was left there within the last day; broken or older — nothing. */
  read(place: string): Promise<BoardOp[]>;
  forget(place: string): void;
  /** The next account must not find it. Resolves when it is gone from the disk. */
  forgetAll(): Promise<void>;
};

/** One write in so much: a hand draws several lines in a second. */
const WRITE_PAUSE_MS = 500;
/** The value of one board; what was added last is left out of a longer one: a line without the one it was drawn over is worse than a missing end. */
const MAX_CHARS = 256 * 1024;
/** A row of the storage of Android holds two megabytes. */
const MAX_BOARDS = 4;
/** A lesson is over long before. */
const LIVES_MS = 24 * 60 * 60_000;

type Kept = { at: number; ops: readonly BoardOp[] };

const noop = () => undefined;

export function createBoardDisk(options: { storage: KeyValueStorage; now?: () => number; pauseMs?: number }): BoardDisk {
  const { storage, now = Date.now, pauseMs = WRITE_PAUSE_MS } = options;
  /** As on the disk; null — not read yet. */
  let known: Map<string, Kept> | null = null;
  /** Said since the last write; null — nothing is to be kept there. */
  const changed = new Map<string, Kept | null>();
  let pause: ReturnType<typeof setTimeout> | null = null;
  /** One after another. */
  let disk: Promise<unknown> = Promise.resolve();

  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const turn = disk.then(work);
    disk = turn.then(noop, noop);
    return turn;
  };
  const load = async () => (known ??= parseBoards(await storage.getItem(BOARD_DISK_STORAGE_KEY).catch(() => null)));
  const put = async (boards: ReadonlyMap<string, Kept>) => {
    if (boards.size === 0) await storage.removeItem(BOARD_DISK_STORAGE_KEY);
    else await storage.setItem(BOARD_DISK_STORAGE_KEY, JSON.stringify(Object.fromEntries(boards)));
  };
  const write = async () => {
    if (changed.size === 0) return;
    const boards = await load();
    for (const [place, kept] of changed) {
      // Anew at the end: the map goes by the time of the last line.
      boards.delete(place);
      if (kept) boards.set(place, { at: kept.at, ops: withinSize(kept.ops) });
    }
    changed.clear();
    for (const [place, { at }] of boards) if (now() - at > LIVES_MS) boards.delete(place);
    for (const place of [...boards.keys()].slice(0, -MAX_BOARDS)) boards.delete(place);
    await put(boards);
  };
  /** At once, and then not again for a while: what comes in the meantime is written when it is over. */
  const note = (place: string, kept: Kept | null) => {
    changed.set(place, kept);
    if (pause !== null) return;
    const writeAndPause = () => {
      inTurn(write).catch(noop);
      pause = setTimeout(() => {
        pause = null;
        if (changed.size > 0) writeAndPause();
      }, pauseMs);
    };
    writeAndPause();
  };

  return {
    save(place, ops) {
      const kept = ops.filter((op) => isLasting(op));
      note(place, kept.length > 0 ? { at: now(), ops: kept } : null);
    },
    forget: (place) => note(place, null),
    read: (place) =>
      inTurn(async () => {
        const kept = changed.has(place) ? changed.get(place) : (await load()).get(place);
        return kept && now() - kept.at <= LIVES_MS ? [...kept.ops] : [];
      }).catch(() => []),
    forgetAll() {
      changed.clear();
      return inTurn(async () => {
        known = new Map();
        await storage.removeItem(BOARD_DISK_STORAGE_KEY);
      }).catch(noop);
    },
  };
}

/** A lock and the sheet the class is led to are of their minute, not of an hour later; a new sheet is a request of its own and never in the queue. */
export const isLasting = (op: BoardOp): boolean => op.type !== 'state';

function withinSize(ops: readonly BoardOp[]): readonly BoardOp[] {
  let left = MAX_CHARS;
  const end = ops.findIndex((op) => {
    left -= JSON.stringify(op).length + 1;
    return left < 0;
  });
  return end === -1 ? ops : ops.slice(0, end);
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Written by this very module; what another version, or half a write, has left is nothing. */
function parseBoards(raw: string | null): Map<string, Kept> {
  const boards = new Map<string, Kept>();
  if (raw === null) return boards;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return boards;
  }
  if (!isRecord(value)) return boards;
  for (const [place, kept] of Object.entries(value)) {
    if (!isRecord(kept) || typeof kept.at !== 'number' || !Array.isArray(kept.ops)) continue;
    // An older app kept the page he had added as a `state` op: it alone is dropped, the lines beside it are sent (101 §9).
    const ops: unknown[] = kept.ops.filter((op: unknown) => !(isRecord(op) && op.type === 'state'));
    if (ops.length > 0 && ops.every(isBoardOp)) boards.set(place, { at: kept.at, ops });
  }
  return boards;
}

/** The server checks the data of every item itself (`parseWhiteboardOps`): here only the shape that the board relies on. */
function isBoardOp(op: unknown): op is BoardOp {
  if (!isRecord(op)) return false;
  switch (op.type) {
    case 'create':
      return Array.isArray(op.items) && op.items.every((item) => isRecord(item) && typeof item.id === 'string' && typeof item.page === 'number' && isRecord(item.data));
    case 'update':
      return typeof op.id === 'string' && isRecord(op.data);
    case 'remove':
    case 'restore':
      return Array.isArray(op.ids) && op.ids.every((id) => typeof id === 'string');
    default:
      return false;
  }
}
