// The sync engine of the lesson whiteboard (93-sync-whiteboard §3.8.5, 95-sync-whiteboard C6 – C8): a port of the data half of the site's
// `components/lesson-whiteboard.tsx` — the items, the ops outbox, resync, undo / redo, the own live stroke,
// the remote live strokes and image uploads. Plain TypeScript with injected timers and API calls, so the
// rules are tested without React (`tests/board-engine.test.ts`); `use-board-sync.ts` binds it to the screen.
import { isApiError } from '@/api/errors';
import type {
  AddBoardPageResult,
  ApplyBoardOpsResult,
  BoardStreamEvent,
  BoardView,
  PhotoUpload,
  RealtimeConnectionState,
  WhiteboardLiveChunk,
} from '@/api/types';
import {
  WHITEBOARD_LIVE_GAP_MS,
  acceptLiveChunk,
  canDrawOnSheet,
  flushLiveGap,
  liveRevealPoints,
  newWhiteboardItemId,
  type Box,
  type ImageData,
  type LiveOrderState,
  type StrokeData,
  type TextData,
  type WhiteboardCloseReason,
  type WhiteboardItem,
  type WhiteboardItemData,
  type WhiteboardRole,
  type WhiteboardState,
} from '@/domain/whiteboard';
import { translateItemData } from '@/domain/whiteboard-select';
import { isForeignSheet } from '@/domain/whiteboard-owners';
import { createSnapshotLoader, type SnapshotLoader, type SnapshotOutcome } from '@/domain/whiteboard-sync';
import { countOnPage, dropPage, takeLastOnPage } from '@/domain/whiteboard-undo';
import { isLasting } from '@/services/board-outbox/board-disk';
import {
  CANCELLED_LIVE_LIMIT,
  IMAGE_BUSY_PAUSE_MS,
  IMAGE_BUSY_RETRIES,
  LIVE_INTERVAL_MS,
  LIVE_MAX_IN_FLIGHT,
  LIVE_STALE_MS,
  LIVE_TIMEOUT_MS,
  LONG_TIMEOUT_MS,
  SAVE_TIMEOUT_MS,
  SNAPSHOT_TIMEOUT_MS,
  batchTake,
  connectionOf,
  mergeOps,
  opPoints,
  pushBounded,
  queueWithUpdate,
  resyncItems,
  saveRetryDelay,
  type BoardConnection,
  type ClientOp,
  type ItemChange,
  type UndoChange,
  type UndoEntry,
} from './board-logic';
import { additionsLeft, additionsOf, type BoardMemory } from './board-memory';

/** The API calls the engine makes (a `BoardApi` slice, with the lesson id bound). */
export type BoardEngineApi = {
  getBoard: () => Promise<BoardView>;
  applyOps: (input: { clientId: string; ops: ClientOp[] }) => Promise<ApplyBoardOpsResult>;
  sendLive: (input: { clientId: string } & WhiteboardLiveChunk) => Promise<void>;
  uploadImage: (input: { clientId: string; id: string; page: number; x: number; y: number; w: number; h: number; file: PhotoUpload }) => Promise<unknown>;
  /** A copy of an image item's file (duplicate): its local URI, type and size. */
  readImageFile: (itemId: string) => Promise<PhotoUpload>;
};

export type BoardTimers = {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (handle: unknown) => void;
  now: () => number;
  /** A frame callback (the progressive reveal of remote strokes); `setTimeout(16)` where there is none. */
  requestFrame: (fn: () => void) => unknown;
  cancelFrame: (handle: unknown) => void;
};

export const DEFAULT_TIMERS: BoardTimers = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  now: () => Date.now(),
  requestFrame: (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 16)),
  cancelFrame: (handle) => {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(handle as number);
    else clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

/** A request of the board hung: it has no text of its own, so a toast falls back to the general one. */
export class BoardTimeoutError extends Error {
  constructor() {
    super('');
    this.name = 'BoardTimeoutError';
  }
}

/** The promise, or a `BoardTimeoutError` after `ms`: a hung request must not stop what waits behind it. */
export function withTimeout<T>(timers: Pick<BoardTimers, 'setTimeout' | 'clearTimeout'>, promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = timers.setTimeout(() => reject(new BoardTimeoutError()), ms);
    promise.then(
      (value) => {
        timers.clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        timers.clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/** A message for the toast; the screen words it (`dict.whiteboard.errors.*`). */
export type BoardToast =
  | { kind: 'saveFailed'; error: string | null }
  /** What he has drawn is gone, and the server has not said it in words: its sheet is somebody else's now, or there is no such sheet. */
  | { kind: 'lineLost'; why: 'foreignSheet' | 'badPage' }
  | { kind: 'imageFailed'; error: string | null }
  | { kind: 'imageUnreadable' }
  | { kind: 'generic' };

export type BoardEngineSnapshot = {
  /** Bumped on every change of the items. */
  version: number;
  state: WhiteboardState;
  connection: BoardConnection;
  closed: boolean;
  /** Why it closed; the first reason stays («отменено» must not turn into «нет доступа» of a later answer). */
  closeReason: WhiteboardCloseReason | null;
  /** The board could not be read: what the others have drawn may be missing on screen. It is read again and again. */
  snapshotFailing: boolean;
  /** Something drawn here has not been taken by the server: it goes by itself when the connection is back. */
  waiting: boolean;
  /** Steps of the sheet that is open. */
  undo: number;
  redo: number;
};

/** Where a state has come from: `clientId` — of whom it is (null — a read of the board), `first` — the first one of the server on this visit. */
export type BoardStateSource = { clientId: string | null; first: boolean };
type StateListener = (state: WhiteboardState, previous: WhiteboardState, source: BoardStateSource) => void;
type StateEvent = Extract<BoardStreamEvent, { type: 'state' }>;
export type BoardCall = Omit<Extract<BoardStreamEvent, { type: 'call' }>, 'type'>;

/** A remote stroke being written right now (chunks of `live` events, revealed per frame). */
export type RemoteLive = {
  authorId: string;
  page: number;
  tool: StrokeData['tool'];
  color: string;
  width: number;
  points: number[];
  /** Numbers of `points` already drawn. */
  shown: number;
  order: LiveOrderState;
  gapTimer: unknown;
  lastAt: number;
};

/** The own stroke being drawn (or the shape being dragged), drawn by the live layer. */
export type OwnStroke = { page: number; tool: StrokeData['tool']; color: string; width: number; points: number[]; straight?: boolean; arrow?: boolean };

/**
 * What the live layer draws, a new object on every change. The layer reads only this and never the engine: the React Compiler
 * would memoise a read of the mutable maps on the engine itself, which never changes.
 */
export type BoardLive = {
  /** The others' strokes being written, as far as they are revealed. */
  drafts: readonly { id: string; page: number; tool: StrokeData['tool']; color: string; width: number; points: readonly number[] }[];
  ownStroke: OwnStroke | null;
  marquee: Box | null;
  /** Items the selection rectangle takes now. */
  hits: readonly WhiteboardItem[];
  submitFrame: { page: number; box: Box } | null;
};

/** The own live stroke of the running gesture: chunks go out every 30 ms, up to 3 in flight. */
export type LiveDraft = {
  id: string;
  page: number;
  tool: StrokeData['tool'];
  color: string;
  width: number;
  points: number[];
  /** Numbers of `points` already sent and the next chunk number. */
  sent: number;
  seq: number;
  /** The server refused a chunk: no more chunks, the stored stroke still goes out. */
  liveOff: boolean;
  /** The gesture is over: no more scheduled chunks. */
  done: boolean;
};

type Listener = () => void;

type ErrorKind = 'closed' | 'retry' | 'session' | 'other';

/** How a failed write is handled (the site: 410 closed, 401 login, 429 / 5xx / network retry, else a toast). */
export function writeFailureKind(error: unknown): ErrorKind {
  if (!isApiError(error)) return 'retry';
  if (error.code === 'boardClosed' || error.status === 410) return 'closed';
  if (error.code === 'sessionExpired') return 'session';
  if (error.code === 'network' || error.code === 'rateLimited' || error.status === 429 || error.status >= 500 || error.status === 0) return 'retry';
  return 'other';
}

/** See `BoardEngine.since`. */
const newerThanRead = () => ({ state: null as StateEvent | null, created: new Set<string>(), removed: new Set<string>(), updated: new Map<string, WhiteboardItemData>() });

/** «The board is busy» (too much written or read in a minute, a full queue): a wait, not a refusal. */
function isBusy(error: unknown): boolean {
  return isApiError(error) && error.code === 'rateLimited' && error.details?.reason === 'busy';
}

function messageOf(error: unknown): string | null {
  return isApiError(error) || error instanceof Error ? error.message || null : null;
}

export type BoardEngineOptions = {
  api: BoardEngineApi;
  userId: string;
  role: WhiteboardRole;
  clientId: string;
  initial: { state: WhiteboardState; items: readonly WhiteboardItem[] };
  timers?: BoardTimers;
  newId?: () => string;
};

export class BoardEngine {
  readonly clientId: string;
  readonly userId: string;
  readonly role: WhiteboardRole;

  /** The board's items by id (the current truth on this device). */
  items = new Map<string, WhiteboardItem>();
  /** Removed items, for undo and for late live chunks of a removed stroke. */
  readonly graveyard = new Map<string, WhiteboardItem>();
  /** Picked photos shown from the device while they upload. */
  readonly localImageUris = new Map<string, string>();
  /** The files behind `localImageUris`: a copy is uploaded from the device, as the site does from its blob. */
  private readonly localImageFiles = new Map<string, PhotoUpload>();
  readonly remoteLive = new Map<string, RemoteLive>();
  ownStroke: OwnStroke | null = null;
  /** The selection rectangle being dragged on empty space (world units), and the ids it takes if it is let go now. */
  marquee: Box | null = null;
  marqueeHits: readonly string[] = [];
  /** The frame of «Сдать»: while it is dragged and after it, until it is handed in or dropped. */
  submitFrame: { page: number; box: Box } | null = null;

  private readonly api: BoardEngineApi;
  private readonly timers: BoardTimers;
  private readonly newId: () => string;
  private snapshot: BoardEngineSnapshot;
  private readonly listeners = new Set<Listener>();
  private readonly liveListeners = new Set<Listener>();
  private live: BoardLive = { drafts: [], ownStroke: null, marquee: null, hits: [], submitFrame: null };
  private toastListener: ((toast: BoardToast) => void) | null = null;
  private stateListener: StateListener | null = null;
  private callListener: ((call: BoardCall) => void) | null = null;
  private movedListener: (() => void) | null = null;
  /** The sheet that is open: drawing, «Отменить» and «Вернуть» are asked of it. */
  private page = 0;
  /** The server has told its state on this visit: a kept answer may know nothing of the last sheets. */
  private heard = false;

  private readonly pendingCreate = new Set<string>();
  private readonly pendingRemove = new Set<string>();
  private readonly pendingUpdate = new Map<string, WhiteboardItemData>();
  private resyncing = false;
  private buffered: { items: WhiteboardItem[]; removed: string[] }[] = [];
  /** What has come and what has been saved while the board is being read: the answer on its way may be older than all of it. */
  private since = newerThanRead();
  private queue: ClientOp[] = [];
  /** The ops of the request that is on its way: nobody has confirmed them yet. */
  private batch: readonly ClientOp[] = [];
  private inFlight = false;
  private queueListener: ((unsent: readonly ClientOp[]) => void) | null = null;
  /** The outbox of an app that was closed is going out (`takeUp`): once it has, the board is read as the server has it. */
  private readsAfter = false;
  /** Lines of a save of which the server has skipped something: whether they are lost says the next read of the board. */
  private doubted: { id: string; page: number }[] = [];
  private flushTimer: unknown = null;
  private retryTimer: unknown = null;
  /** Saves failed in a row: the pause before the next try grows with them. */
  private saveFailures = 0;
  private loader: SnapshotLoader;
  private undoStack: UndoEntry[] = [];
  private redoStack: UndoEntry[] = [];
  private toRestore: BoardMemory['added'] = [];
  private readonly cancelledLive = new Set<string>();
  /** Drafts whose stored stroke arrived: dropped after the next render, so the line never blinks. */
  private liveToDrop: string[] = [];
  private revealFrame: unknown = null;
  private revealFallback: unknown = null;
  private staleTimer: unknown = null;
  private readonly liveSender = { inFlight: 0, timer: null as unknown, lastAt: 0, draft: null as LiveDraft | null };
  private disposed = false;
  /** Pictures on their way to the server. */
  private uploading = 0;
  /** «Сдать» waits for the last of its sheet (`saved`): asked again at every answer. */
  private readonly savedListeners = new Set<Listener>();
  /** The page has been left and the outbox goes on (`park`): called once there is nothing more to send. */
  private onSent: (() => void) | null = null;
  /** The page came back to a parked engine: its undo stack is still here. */
  private resumed = false;

  constructor(options: BoardEngineOptions) {
    this.api = options.api;
    this.clientId = options.clientId;
    this.userId = options.userId;
    this.role = options.role;
    this.timers = options.timers ?? DEFAULT_TIMERS;
    this.newId = options.newId ?? (() => newWhiteboardItemId());
    for (const item of options.initial.items) this.items.set(item.id, item);
    this.snapshot = { version: 0, state: options.initial.state, connection: 'connecting', closed: false, closeReason: null, snapshotFailing: false, waiting: false, undo: 0, redo: 0 };
    this.loader = this.createLoader();
  }

  /** Starts the timers (an effect calls it; `dispose` in its cleanup). */
  start(): void {
    if (this.disposed || this.onSent) this.loader = this.createLoader();
    this.resumed ||= this.onSent !== null;
    this.onSent = null;
    this.disposed = false;
    this.heard = false;
    if (this.staleTimer === null) this.scheduleStaleSweep();
    if (this.queue.length > 0) this.scheduleFlush(0);
  }

  /* ───── store ───── */

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): BoardEngineSnapshot => this.snapshot;

  /** The live layer (remote drafts, the own stroke) listens separately: it changes many times a second. */
  subscribeLive = (listener: Listener): (() => void) => {
    this.liveListeners.add(listener);
    return () => this.liveListeners.delete(listener);
  };

  getLive = (): BoardLive => this.live;

  onToast(listener: ((toast: BoardToast) => void) | null): void {
    this.toastListener = listener;
  }

  /** The server has told its state: an event of it or a read of the board, never what was done here. */
  onState(listener: StateListener | null): void {
    this.stateListener = listener;
  }

  /** A leader gathers the students. */
  onCall(listener: ((call: BoardCall) => void) | null): void {
    this.callListener = listener;
  }

  /** The lesson got another time: the page of the board has to be read again. */
  onMoved(listener: (() => void) | null): void {
    this.movedListener = listener;
  }

  private update(patch: Partial<BoardEngineSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private bump(): void {
    this.update({ version: this.snapshot.version + 1 });
  }

  private bumpLive(): void {
    const drafts = [...this.remoteLive.entries()].map(([id, entry]) => ({
      id,
      page: entry.page,
      tool: entry.tool,
      color: entry.color,
      width: entry.width,
      points: entry.points.slice(0, entry.shown),
    }));
    const hits = this.marqueeHits.flatMap((id) => this.items.get(id) ?? []);
    this.live = { drafts, ownStroke: this.ownStroke, marquee: this.marquee, hits, submitFrame: this.submitFrame };
    this.liveListeners.forEach((listener) => listener());
  }

  private toast(toast: BoardToast): void {
    this.toastListener?.(toast);
  }

  get state(): WhiteboardState {
    return this.snapshot.state;
  }

  get closed(): boolean {
    return this.snapshot.closed;
  }

  /** On the open sheet, or on another one. */
  canDraw(page = this.page): boolean {
    return !this.snapshot.closed && canDrawOnSheet(this.role, this.userId, this.snapshot.state, page);
  }

  /** Another sheet is open. */
  showPage(page: number): void {
    this.page = page;
    this.syncUndo();
  }

  /** What the server says has been told on this visit: until then a leader reports no sheet, or a kept answer would lead the class to an old one. */
  get stateReceived(): boolean {
    return this.heard;
  }

  /**
   * The state as the server has it, in its order — the own echo too: a sheet somebody has added a moment before the lock came after the press and showed the
   * lock open. Sheets are only ever added: an event that has overtaken the answer to «Новый лист» takes nothing away. What the server has not confirmed yet
   * will be applied after this, so it stays.
   */
  private receiveState(state: WhiteboardState, clientId: string | null): void {
    const previous = this.snapshot.state;
    const next: WhiteboardState = {
      ...state,
      pageCount: Math.max(previous.pageCount, state.pageCount),
      owners: state.owners.length >= previous.owners.length ? state.owners : previous.owners,
    };
    for (const op of this.unconfirmed) {
      if (op.type !== 'state') continue;
      next.studentsLocked = op.studentsLocked ?? next.studentsLocked;
      next.teacherPage = op.teacherPage ?? next.teacherPage;
    }
    const first = !this.heard;
    this.heard = true;
    this.update({ state: next });
    this.stateListener?.(next, previous, { clientId, first });
  }

  setClosed(reason: WhiteboardCloseReason): void {
    if (this.snapshot.closed) return;
    this.update({ closed: true, closeReason: reason });
    this.tellQueue();
    this.tellSaved();
  }

  setConnection(connection: BoardConnection): void {
    if (this.snapshot.connection !== connection) this.update({ connection, waiting: connection === 'offline' && this.unsent });
  }

  private get unsent(): boolean {
    return this.queue.length > 0 || this.inFlight;
  }

  /**
   * The stream's state: open → live, connecting, refused / closed → offline. A refusal does not say why, so the board is
   * read: the answer tells that the lesson was cancelled or moved.
   */
  onStreamState(state: RealtimeConnectionState): void {
    if (state.status === 'closed' && this.snapshot.closed) return;
    this.setConnection(connectionOf(state));
    if (state.status === 'refused' || state.status === 'closed') this.requestSnapshot();
  }

  /* ───── local edits ───── */

  addLocal(item: WhiteboardItem): void {
    this.items.set(item.id, item);
    this.graveyard.delete(item.id);
    this.bump();
  }

  removeLocal(ids: readonly string[]): void {
    let changed = false;
    for (const id of ids) {
      const item = this.items.get(id);
      if (item) {
        this.graveyard.set(id, item);
        this.items.delete(id);
        changed = true;
      }
    }
    if (changed) this.bump();
  }

  restoreLocal(ids: readonly string[]): void {
    let changed = false;
    for (const id of ids) {
      const item = this.graveyard.get(id);
      if (item) {
        this.items.set(id, item);
        this.graveyard.delete(id);
        changed = true;
      }
    }
    if (changed) this.bump();
  }

  setItemData(id: string, data: WhiteboardItemData, notify = true): void {
    const item = this.items.get(id);
    if (!item) return;
    this.items.set(id, { ...item, data });
    if (notify) this.bump();
  }

  /** Several items changed at once (a dragged selection frame). */
  touch(): void {
    this.bump();
  }

  /* ───── outbox ───── */

  enqueue(op: ClientOp): void {
    if (op.type === 'create') op.items.forEach((item) => this.pendingCreate.add(item.id));
    if (op.type === 'remove') op.ids.forEach((id) => this.pendingRemove.add(id));
    // An undone remove is visible again after a resync too, and the board may have been read while it was away.
    if (op.type === 'restore') {
      op.ids.forEach((id) => {
        this.pendingRemove.delete(id);
        this.since.removed.delete(id);
        this.pendingCreate.add(id);
      });
    }
    if (op.type === 'update') {
      this.pendingUpdate.set(op.id, op.data);
      this.queue = queueWithUpdate(this.queue, op);
    } else {
      this.queue.push(op);
    }
    // With a connection it is gone in a moment, and the page is not drawn anew for it.
    if (this.snapshot.connection === 'offline' && !this.snapshot.waiting) this.update({ waiting: true });
    this.scheduleFlush();
    this.tellQueue();
  }

  /** Queued ops (tests and the «unsaved» state). */
  get queued(): readonly ClientOp[] {
    return this.queue;
  }

  /** Everything the server has not confirmed, the oldest first. Of a board that has closed — nothing: it takes nothing any more. */
  get unconfirmed(): readonly ClientOp[] {
    return this.snapshot.closed ? [] : [...this.batch, ...this.queue];
  }

  /** Hears `unconfirmed` whenever it changes, also once the page has been left (`park`): the disk keeps it for an app that is closed meanwhile. */
  onQueue(listener: ((unsent: readonly ClientOp[]) => void) | null): void {
    this.queueListener = listener;
  }

  private tellQueue(): void {
    this.queueListener?.(this.unconfirmed);
  }

  /**
   * What an app that was closed had left unsent (`boardDisk`): onto the sheet and into the outbox as if it had just been drawn, before anything drawn since.
   * The ids stay, so what the server had taken all the same is only skipped there. Not asked of the items on the sheet: the page may have been drawn from a
   * kept answer, and that has the unsent lines as well as the saved ones.
   */
  takeUp(ops: readonly ClientOp[]): void {
    if (this.snapshot.closed || ops.length === 0) return;
    const createdAt = new Date(this.timers.now()).toISOString();
    for (const op of ops) {
      if (op.type === 'create') {
        for (const item of op.items) {
          this.pendingCreate.add(item.id);
          if (!this.items.has(item.id)) this.items.set(item.id, { ...item, authorId: this.userId, createdAt });
        }
      } else if (op.type === 'update') {
        // Moved again while the disk was read: his hand is the newer one.
        if (this.pendingUpdate.has(op.id)) continue;
        this.pendingUpdate.set(op.id, op.data);
        this.setItemData(op.id, op.data, false);
      } else if (op.type === 'remove') {
        op.ids.forEach((id) => this.pendingRemove.add(id));
        this.removeLocal(op.ids);
      } else if (op.type === 'restore') {
        op.ids.forEach((id) => {
          this.pendingRemove.delete(id);
          this.pendingCreate.add(id);
        });
        this.restoreLocal(op.ids);
      }
    }
    this.queue = [...ops, ...this.queue];
    const added = ops.flatMap((op) => (op.type === 'create' ? [op.items.map((item) => item.id)] : []));
    this.undoStack = [...additionsLeft(added, this.items, this.userId), ...this.undoStack];
    // An item that was brought back is not on this phone: only the server has it.
    this.readsAfter = true;
    this.syncUndo();
    this.bump();
    if (this.snapshot.connection === 'offline' && !this.snapshot.waiting) this.update({ waiting: true });
    this.scheduleFlush();
    this.tellQueue();
  }

  private scheduleFlush(delay = 0): void {
    if (this.flushTimer !== null || this.disposed) return;
    this.flushTimer = this.timers.setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, delay);
  }

  /** Sends the next batch: one request in flight, ≤ 150 ops and ≤ 25 000 points. */
  async flush(): Promise<void> {
    if (this.inFlight || this.queue.length === 0 || this.snapshot.closed || this.disposed) return;
    const batch = this.queue.splice(0, batchTake(this.queue));
    this.batch = batch;
    const ops = mergeOps(batch);
    const created = ops.flatMap((op) => (op.type === 'create' ? op.items.map((item) => item.id) : op.type === 'restore' ? op.ids : []));
    const removed = ops.flatMap((op) => (op.type === 'remove' ? op.ids : []));
    this.inFlight = true;
    let retry = false;
    let skipped = false;
    try {
      const points = ops.reduce((sum, op) => sum + opPoints(op), 0);
      const result = await withTimeout(this.timers, this.api.applyOps({ clientId: this.clientId, ops }), SAVE_TIMEOUT_MS + points);
      if (this.disposed) return;
      // A write went through: the stream is alive, a temporary «offline» is over.
      if (this.snapshot.connection === 'offline' && this.streamOpen) this.setConnection('live');
      // A stroke's id was taken by somebody else's item (picked up from live chunks): re-create it.
      for (const id of result.taken) {
        const local = this.items.get(id);
        if (local && local.authorId === this.userId && (local.kind === 'STROKE' || local.kind === 'TEXT')) {
          const fresh: WhiteboardItem = { ...local, id: this.newId() };
          this.items.delete(id);
          this.items.set(fresh.id, fresh);
          this.queue.push({ type: 'create', items: [{ id: fresh.id, page: fresh.page, kind: fresh.kind as 'STROKE' | 'TEXT', data: fresh.data as StrokeData | TextData }] });
          this.pendingCreate.add(fresh.id);
          this.bump();
        }
      }
      // The server skipped something (foreign, locked, a page too far): show the board as it really is.
      if (result.skipped > 0) {
        skipped = true;
        this.doubted.push(...ops.flatMap((op) => (op.type === 'create' ? op.items.map(({ id, page }) => ({ id, page })) : [])));
        this.requestSnapshot();
      }
    } catch (error) {
      const kind = writeFailureKind(error);
      if (kind === 'closed') this.setClosed('expired');
      else if (kind === 'retry') retry = true;
      else if (kind === 'other') {
        skipped = true;
        this.toast({ kind: 'saveFailed', error: messageOf(error) });
        this.requestSnapshot();
      }
    } finally {
      this.inFlight = false;
      this.batch = [];
    }

    if (retry) {
      this.queue.unshift(...batch);
      if (this.onSent) {
        this.dropFleeting();
        if (this.disposed) return;
      }
      if (this.snapshot.connection !== 'offline' || !this.snapshot.waiting) this.update({ connection: 'offline', waiting: true });
      if (!this.disposed && this.retryTimer === null) {
        this.retryTimer = this.timers.setTimeout(() => {
          this.retryTimer = null;
          void this.flush();
        }, saveRetryDelay(this.saveFailures));
        // Counted with the retry it makes wait: a line drawn meanwhile tries at once, and must not make the pause after it longer.
        this.saveFailures += 1;
      }
      return;
    }

    this.saveFailures = 0;
    // Through before the retry (with a new line, or once the connection is back): left there, the next failure would wait for its old long pause.
    if (this.retryTimer !== null) {
      this.timers.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    const updated = ops.flatMap((op): [string, WhiteboardItemData][] => (op.type === 'update' ? [[op.id, op.data]] : []));
    created.forEach((id) => this.pendingCreate.delete(id));
    removed.forEach((id) => this.pendingRemove.delete(id));
    // The update went through; unless a newer one replaced it, the snapshot no longer needs patching.
    for (const [id, data] of updated) {
      if (this.pendingUpdate.get(id) === data) this.pendingUpdate.delete(id);
    }
    // … but the one that left before this save does: the own echo is skipped, and the line was gone from the sheet of the one who had drawn it.
    if (this.resyncing && !skipped) {
      created.forEach((id) => this.since.created.add(id));
      removed.forEach((id) => this.since.removed.add(id));
      updated.forEach(([id, data]) => this.since.updated.set(id, data));
    }
    if (this.queue.length > 0) this.scheduleFlush(0);
    else if (this.snapshot.waiting) this.update({ waiting: false });
    this.tellQueue();
    if (this.readsAfter && this.queue.length === 0) {
      this.readsAfter = false;
      this.requestSnapshot();
    }
    this.settle();
    this.tellSaved();
  }

  /** Something of this sheet is not at the server yet, a picture too. */
  private isUnsaved(page: number): boolean {
    const isHere = (id: string) => (this.items.get(id) ?? this.graveyard.get(id))?.page === page;
    return !this.snapshot.closed && ([...this.pendingCreate].some(isHere) || this.unconfirmed.some((op) => (op.type === 'update' ? isHere(op.id) : op.type === 'remove' && op.ids.some(isHere))));
  }

  /**
   * «Сдать»: the server draws the picture from what it has, and the last lines may still be on their way to it. What waits for its next try goes now. false —
   * they have not arrived in the time a save may take (`waitMs`); of a board that has closed the server says so itself.
   */
  async saved(page: number, waitMs = SAVE_TIMEOUT_MS): Promise<boolean> {
    if (!this.isUnsaved(page)) return true;
    this.retryNow();
    return new Promise<boolean>((resolve) => {
      const done = (saved: boolean) => {
        this.timers.clearTimeout(timer);
        this.savedListeners.delete(ask);
        resolve(saved);
      };
      const ask = () => {
        if (!this.isUnsaved(page)) done(true);
      };
      const timer = this.timers.setTimeout(() => done(false), waitMs);
      this.savedListeners.add(ask);
    });
  }

  private tellSaved(): void {
    [...this.savedListeners].forEach((listener) => listener());
  }

  /** The connection is back: what waits goes now, not after the rest of its pause. */
  retryNow(): void {
    if (this.retryTimer === null) return;
    this.timers.clearTimeout(this.retryTimer);
    this.retryTimer = null;
    void this.flush();
  }

  /* ───── undo / redo ───── */

  /** The sheet of a step is that of the things themselves: while a photo was on its way he may have been called to another one. */
  pushUndo(change: UndoChange): void {
    const id = change.kind === 'updates' ? change.changes[0]?.id : change.ids[0];
    const page = (this.items.get(id) ?? this.graveyard.get(id))?.page ?? this.page;
    this.undoStack = pushBounded(this.undoStack, { ...change, page });
    this.redoStack = dropPage(this.redoStack, page);
    this.syncUndo();
  }

  /** The own additions that can be undone, for the memory of the board. */
  get additions(): BoardMemory['added'] {
    return [...this.toRestore, ...additionsOf(this.undoStack)];
  }

  /**
   * What was undoable when the board was left goes under what has been done since. The page is drawn from a kept answer first, which
   * may not have the last own lines: they are looked for once the board has been read.
   */
  restoreAdditions(added: BoardMemory['added']): void {
    if (added.length > 0 && !this.resumed) this.toRestore = added;
  }

  private restoreUndo(): void {
    if (this.toRestore.length === 0) return;
    this.undoStack = [...additionsLeft(this.toRestore, this.items, this.userId), ...this.undoStack];
    this.toRestore = [];
    this.syncUndo();
  }

  private syncUndo(): void {
    const undo = countOnPage(this.undoStack, this.page);
    const redo = countOnPage(this.redoStack, this.page);
    if (undo !== this.snapshot.undo || redo !== this.snapshot.redo) this.update({ undo, redo });
  }

  private applyEntry(entry: UndoEntry, direction: 'undo' | 'redo'): void {
    if (entry.kind === 'updates') {
      for (const change of entry.changes) {
        const data = direction === 'undo' ? change.before : change.after;
        this.setItemData(change.id, data, false);
        this.enqueue({ type: 'update', id: change.id, data });
      }
      this.bump();
      return;
    }
    const removing = (entry.kind === 'add') === (direction === 'undo');
    if (removing) {
      this.removeLocal(entry.ids);
      this.enqueue({ type: 'remove', ids: entry.ids });
    } else {
      this.restoreLocal(entry.ids);
      this.enqueue({ type: 'restore', ids: entry.ids });
    }
  }

  undo(): void {
    if (!this.canDraw()) return;
    const entry = takeLastOnPage(this.undoStack, this.page);
    if (!entry) return;
    this.applyEntry(entry, 'undo');
    this.redoStack.push(entry);
    this.syncUndo();
  }

  redo(): void {
    if (!this.canDraw()) return;
    const entry = takeLastOnPage(this.redoStack, this.page);
    if (!entry) return;
    this.applyEntry(entry, 'redo');
    this.undoStack.push(entry);
    this.syncUndo();
  }

  /* ───── edits the screen makes ───── */

  /** A finished stroke, shape or text: on the board, in the outbox and one undo entry. */
  create(kind: 'STROKE' | 'TEXT', page: number, data: StrokeData | TextData, id = this.newId()): WhiteboardItem {
    const item: WhiteboardItem = { id, page, kind, authorId: this.userId, data, createdAt: new Date(this.timers.now()).toISOString() };
    this.addLocal(item);
    this.enqueue({ type: 'create', items: [{ id, page, kind, data }] });
    this.pushUndo({ kind: 'add', ids: [id] });
    return item;
  }

  /** Removes items (erase, delete, clear page) with one undo entry. */
  remove(ids: readonly string[], undo = true): void {
    if (ids.length === 0) return;
    this.removeLocal(ids);
    this.enqueue({ type: 'remove', ids: [...ids] });
    if (undo) this.pushUndo({ kind: 'remove', ids: [...ids] });
  }

  /** Several data changes at once: on screen, to the server and one undo entry. */
  applyChanges(changes: readonly ItemChange[]): void {
    if (changes.length === 0) return;
    for (const change of changes) {
      this.setItemData(change.id, change.after, false);
      this.enqueue({ type: 'update', id: change.id, data: change.after });
    }
    this.bump();
    this.pushUndo({ kind: 'updates', changes: [...changes] });
  }

  /** The board's state from a leader (the lock, his sheet); optimistic. */
  sendState(patch: { studentsLocked?: boolean; teacherPage?: number }): void {
    this.update({ state: { ...this.snapshot.state, ...patch } });
    this.enqueue({ type: 'state', ...patch });
  }

  /** Where the teacher is, as his call says it: the state of the board that says the same may come after it. */
  noteTeacherPage(teacherPage: number): void {
    if (this.snapshot.state.teacherPage !== teacherPage) this.update({ state: { ...this.snapshot.state, teacherPage } });
  }

  /**
   * The answer to «Новый лист»: the sheet is there, whether the event of the board has come before it or comes after. Sheets are only ever added. A leader
   * says once more that he is there: a turn of a moment ago, in the queue or on its way, would reach the server after the new sheet, and everybody was told a
   * wrong one until he turned again.
   */
  addSheet({ page, owners }: AddBoardPageResult): void {
    const isLeader = this.role === 'leader';
    if (isLeader) {
      this.queue = this.queue.flatMap((op): ClientOp[] => {
        if (op.type !== 'state') return [op];
        return op.studentsLocked === undefined ? [] : [{ type: 'state', studentsLocked: op.studentsLocked }];
      });
      this.enqueue({ type: 'state', teacherPage: page });
    }
    const current = this.snapshot.state;
    this.update({
      state: {
        ...current,
        pageCount: Math.max(current.pageCount, page + 1),
        owners: owners.length > current.owners.length ? owners : current.owners,
        teacherPage: isLeader ? page : current.teacherPage,
      },
    });
  }

  /* ───── images ───── */

  /** Puts a picture on the board at once (from the device) and uploads it; a failure removes it. */
  uploadImage(file: PhotoUpload, data: ImageData, page: number): string {
    const id = this.newId();
    this.localImageUris.set(id, file.uri);
    this.localImageFiles.set(id, file);
    this.items.set(id, { id, page, kind: 'IMAGE', authorId: this.userId, data, createdAt: new Date(this.timers.now()).toISOString() });
    this.pendingCreate.add(id);
    this.uploading += 1;
    this.bump();
    void (async () => {
      try {
        await this.sendImage({ clientId: this.clientId, id, page, ...data, file });
        if (this.resyncing) this.since.created.add(id);
      } catch (error) {
        if (this.disposed) return;
        this.removeLocal([id]);
        if (writeFailureKind(error) === 'closed') this.setClosed('expired');
        this.toast({ kind: 'imageFailed', error: messageOf(error) });
      } finally {
        this.pendingCreate.delete(id);
        this.uploading -= 1;
        this.settle();
        this.tellSaved();
      }
    })();
    return id;
  }

  /** One upload; while the board is busy with the writes of the others it waits and asks again: the same id is recognised. */
  private async sendImage(input: Parameters<BoardEngineApi['uploadImage']>[0]): Promise<void> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        await withTimeout(this.timers, this.api.uploadImage(input), LONG_TIMEOUT_MS);
        return;
      } catch (error) {
        if (attempt >= IMAGE_BUSY_RETRIES || !isBusy(error) || this.disposed) throw error;
        await new Promise<void>((resolve) => {
          this.timers.setTimeout(resolve, IMAGE_BUSY_PAUSE_MS);
        });
      }
    }
  }

  /** Copies of items moved by `shift`: strokes and texts in one create, images by upload. */
  async cloneItems(source: readonly WhiteboardItem[], shift: { dx: number; dy: number }, page: number): Promise<string[]> {
    if (!this.canDraw() || source.length === 0) return [];
    const created: { id: string; page: number; kind: 'STROKE' | 'TEXT'; data: StrokeData | TextData }[] = [];
    const ids: string[] = [];
    const now = new Date(this.timers.now()).toISOString();
    for (const item of source) {
      const data = translateItemData(item, shift.dx, shift.dy);
      if (item.kind === 'IMAGE') {
        try {
          // A picture put from this device is copied from the device: its upload may still be in flight (the
          // server has no file yet) or the device may be offline. Any other picture is read from the server.
          const file = this.localImageFiles.get(item.id) ?? (await this.api.readImageFile(item.id));
          ids.push(this.uploadImage(file, data as ImageData, page));
        } catch {
          this.toast({ kind: 'generic' });
        }
        continue;
      }
      const id = this.newId();
      this.items.set(id, { id, page, kind: item.kind, authorId: this.userId, data, createdAt: now });
      created.push({ id, page, kind: item.kind as 'STROKE' | 'TEXT', data: data as StrokeData | TextData });
      ids.push(id);
    }
    if (created.length > 0) this.enqueue({ type: 'create', items: created });
    this.bump();
    if (ids.length > 0) this.pushUndo({ kind: 'add', ids });
    return ids;
  }

  /* ───── resync ───── */

  private createLoader(): SnapshotLoader {
    return createSnapshotLoader({
      load: () => this.readSnapshot(),
      onFailing: (failing) => {
        if (this.snapshot.snapshotFailing !== failing) this.update({ snapshotFailing: failing });
      },
      setTimer: this.timers.setTimeout,
      clearTimer: this.timers.clearTimeout,
    });
  }

  /** Reads the board again until it works; requests made meanwhile become one more read after it (C7). */
  requestSnapshot(): void {
    // Nobody looks at a board that has been left: it is read when he is back.
    if (this.onSent === null) this.loader.request();
  }

  /** One read of the board, laid under the own unconfirmed edits, and under everything that has come or has been saved while it was on its way. */
  private async readSnapshot(): Promise<SnapshotOutcome> {
    if (this.snapshot.closed) return 'stop';
    this.resyncing = true;
    this.buffered = [];
    this.since = newerThanRead();
    try {
      const view = await withTimeout(this.timers, this.api.getBoard(), SNAPSHOT_TIMEOUT_MS);
      if (this.disposed) return 'stop';
      if (view.phase === 'closed') {
        this.setClosed('expired');
        return 'stop';
      }
      // The lesson was moved and its board is not open yet: the page itself says when it opens.
      if (!view.snapshot) {
        this.movedListener?.();
        return 'stop';
      }
      this.items = resyncItems({
        snapshot: view.snapshot.items,
        buffered: this.buffered,
        local: this.items,
        pendingCreate: new Set([...this.since.created, ...this.pendingCreate]),
        pendingRemove: new Set([...this.since.removed, ...this.pendingRemove]),
        pendingUpdate: new Map([...this.since.updated, ...this.pendingUpdate]),
      });
      this.bump();
      this.restoreUndo();
      // The teacher has turned, or has switched drawing off, while the answer was on its way: whoever followed him was led back.
      this.receiveState(this.since.state?.state ?? view.snapshot.state, this.since.state?.clientId ?? null);
      this.sayLost();
      return 'ok';
    } catch (error) {
      if (this.disposed) return 'stop';
      const kind = writeFailureKind(error);
      if (kind === 'closed') this.setClosed('expired');
      else if (isApiError(error) && error.status === 404) this.setClosed('noAccess');
      else if (kind !== 'session') return 'retry';
      return 'stop';
    } finally {
      this.resyncing = false;
      this.buffered = [];
      this.since = newerThanRead();
    }
  }

  /**
   * A line the server has skipped, as the board that was just read has it. Its sheet can be somebody else's only when the board was deleted and begun anew:
   * with «Отправим, когда появится связь» over it, it was lost without a word (round 10; 101-sync-board §2.8).
   */
  private sayLost(): void {
    const lost = this.doubted.splice(0).filter(({ id }) => !this.items.has(id));
    const { state } = this.snapshot;
    const why = (page: number) => (page >= state.pageCount ? 'badPage' : isForeignSheet(this.role, this.userId, state, page) ? 'foreignSheet' : null);
    const reason = lost.map(({ page }) => why(page)).find((found) => found !== null);
    if (reason) this.toast({ kind: 'lineLost', why: reason });
  }

  /* ───── the stream ───── */

  private streamOpen = false;

  /**
   * One event of `board.subscribe`. `presence` handles `presence` / `cursor` and returns true for them; the
   * own echo (same clientId and actor) is skipped before it.
   */
  handleEvent(event: BoardStreamEvent, presence?: (event: BoardStreamEvent) => boolean): void {
    if (event.type === 'connected') {
      this.streamOpen = true;
      this.setConnection('live');
      this.requestSnapshot();
      void this.flush();
      return;
    }
    if (event.type === 'closed') {
      this.setClosed(event.reason);
      return;
    }
    if (event.type === 'moved') {
      this.movedListener?.();
      return;
    }
    if (event.type === 'call') {
      this.callListener?.({ to: event.to, guide: event.guide, page: event.page });
      return;
    }
    if (event.type === 'state') {
      if (this.resyncing) this.since.state = event;
      this.receiveState(event.state, event.clientId);
      return;
    }
    // The own echo — by client and author: a clientId is visible to all, a forged one must not hide edits.
    if ('clientId' in event && event.clientId === this.clientId) {
      const actor = event.type === 'live' ? event.authorId : event.type === 'cursor' ? event.userId : 'actorId' in event ? event.actorId : undefined;
      if (actor === undefined || actor === this.userId) return;
    }
    if (presence?.(event)) return;
    if (event.type === 'live') {
      this.applyRemoteLive(event);
      return;
    }
    if (event.type === 'items') {
      if (this.resyncing) this.buffered.push({ items: event.items, removed: event.removed });
      for (const item of event.items) {
        // Somebody else has changed it after the own save.
        this.since.updated.delete(item.id);
        this.since.removed.delete(item.id);
        this.items.set(item.id, item);
        this.graveyard.delete(item.id);
        if (this.remoteLive.has(item.id)) this.liveToDrop.push(item.id);
      }
      for (const id of event.removed) {
        const item = this.items.get(id);
        if (item) {
          this.graveyard.set(id, item);
          this.items.delete(id);
        }
      }
      this.bump();
    }
  }

  /** The stream left `open` (or the app went to the background). */
  streamDropped(): void {
    this.streamOpen = false;
  }

  /* ───── remote live strokes ───── */

  private applyRemoteLive(event: Extract<BoardStreamEvent, { type: 'live' }>): void {
    const id = event.strokeId;
    // The stored stroke is here already (a chunk overtook it), or the stroke was dropped: no draft.
    if (this.items.has(id) || this.graveyard.has(id) || this.cancelledLive.has(id)) return;
    const existing = this.remoteLive.get(id);
    if (existing && existing.authorId !== event.authorId) return;
    if (event.cancel) {
      this.cancelledLive.add(id);
      if (this.cancelledLive.size > CANCELLED_LIVE_LIMIT) this.cancelledLive.clear();
      this.dropRemoteLive(id);
      return;
    }
    let entry = existing;
    if (!entry) {
      // The order starts at the first chunk that arrived (joined mid-stroke: draw from there).
      entry = {
        authorId: event.authorId,
        page: event.page,
        tool: event.tool,
        color: event.color,
        width: event.width,
        points: [],
        shown: 0,
        order: { nextSeq: event.seq, pending: new Map() },
        gapTimer: null,
        lastAt: 0,
      };
      this.remoteLive.set(id, entry);
    }
    const live = entry;
    live.lastAt = this.timers.now();
    live.points.push(...acceptLiveChunk(live.order, event.seq, event.points));
    // A chunk ran ahead: wait for the missing one briefly, then draw what there is.
    if (live.order.pending.size > 0 && live.gapTimer === null) {
      live.gapTimer = this.timers.setTimeout(() => {
        live.gapTimer = null;
        live.points.push(...flushLiveGap(live.order));
        this.queueReveal();
      }, WHITEBOARD_LIVE_GAP_MS);
    }
    this.queueReveal();
  }

  dropRemoteLive(id: string): void {
    const entry = this.remoteLive.get(id);
    if (!entry) return;
    if (entry.gapTimer !== null) this.timers.clearTimeout(entry.gapTimer);
    this.remoteLive.delete(id);
    this.bumpLive();
  }

  /** After the items layer rendered: drafts whose stored stroke arrived go away (no blink). */
  dropArrivedLive(): void {
    for (const id of this.liveToDrop.splice(0)) this.dropRemoteLive(id);
  }

  /** One reveal step: a share of each draft's backlog per frame. */
  revealLive(): void {
    let more = false;
    let changed = false;
    this.remoteLive.forEach((entry) => {
      const backlog = (entry.points.length - entry.shown) / 2;
      if (backlog <= 0) return;
      entry.shown = Math.min(entry.points.length, entry.shown + liveRevealPoints(backlog) * 2);
      changed = true;
      more = more || entry.shown < entry.points.length;
    });
    if (changed) this.bumpLive();
    if (more) this.queueReveal();
  }

  /** A frame or, when frames are throttled, a 50 ms timer — whichever comes first. */
  private queueReveal(): void {
    if (this.revealFrame !== null || this.disposed) return;
    const run = () => {
      if (this.revealFrame !== null) this.timers.cancelFrame(this.revealFrame);
      if (this.revealFallback !== null) this.timers.clearTimeout(this.revealFallback);
      this.revealFrame = null;
      this.revealFallback = null;
      this.revealLive();
    };
    this.revealFrame = this.timers.requestFrame(run);
    this.revealFallback = this.timers.setTimeout(run, 50);
  }

  private scheduleStaleSweep(): void {
    this.staleTimer = this.timers.setTimeout(() => {
      this.staleTimer = null;
      if (this.disposed) return;
      this.sweepStaleLive();
      this.scheduleStaleSweep();
    }, 2000);
  }

  /** Drafts without chunks for `LIVE_STALE_MS` are dropped (the writer is gone). */
  sweepStaleLive(): void {
    const now = this.timers.now();
    this.remoteLive.forEach((entry, id) => {
      if (now - entry.lastAt > LIVE_STALE_MS) this.dropRemoteLive(id);
    });
  }

  /* ───── the own live stroke ───── */

  setOwnStroke(stroke: OwnStroke | null): void {
    this.ownStroke = stroke;
    this.bumpLive();
  }

  setMarquee(box: Box | null): void {
    this.marquee = box;
    this.bumpLive();
  }

  /** What the rectangle takes now; the same set does not draw again. */
  setMarqueeHits(ids: readonly string[]): void {
    if (ids.join() === this.marqueeHits.join()) return;
    this.marqueeHits = ids;
    this.bumpLive();
  }

  setSubmitFrame(frame: { page: number; box: Box } | null): void {
    if (frame === this.submitFrame) return;
    this.submitFrame = frame;
    this.bumpLive();
  }

  /** A new own stroke: its id marks the chunks, the stored stroke replaces them. */
  startDraft(input: { page: number; tool: StrokeData['tool']; color: string; width: number; x: number; y: number }): LiveDraft {
    const draft: LiveDraft = { id: this.newId(), page: input.page, tool: input.tool, color: input.color, width: input.width, points: [input.x, input.y], sent: 0, seq: 0, liveOff: false, done: false };
    this.liveSender.draft = draft;
    this.scheduleLive(draft);
    return draft;
  }

  private sendLiveChunk(draft: LiveDraft, cancel = false): void {
    const sender = this.liveSender;
    const points = cancel ? [] : draft.points.slice(draft.sent).map((value) => Math.round(value * 10) / 10);
    if (draft.liveOff || (!cancel && points.length === 0)) return;
    const chunk = {
      clientId: this.clientId,
      strokeId: draft.id,
      page: draft.page,
      seq: draft.seq,
      tool: draft.tool,
      color: draft.color,
      width: draft.width,
      points,
      ...(cancel ? { cancel: true } : {}),
    };
    draft.sent = draft.points.length;
    draft.seq += 1;
    sender.inFlight += 1;
    sender.lastAt = this.timers.now();
    withTimeout(this.timers, this.api.sendLive(chunk), LIVE_TIMEOUT_MS)
      .catch((error: unknown) => {
        // Refused (locked, closed): no more chunks; the stored stroke still goes and is refused there.
        if (isApiError(error) && error.code !== 'rateLimited' && error.code !== 'network') draft.liveOff = true;
      })
      .finally(() => {
        sender.inFlight -= 1;
        if (sender.draft === draft && !draft.done && draft.sent < draft.points.length) this.scheduleLive(draft);
      });
  }

  /** Every 30 ms while drawing, at most 3 chunks in flight. */
  scheduleLive(draft: LiveDraft): void {
    const sender = this.liveSender;
    if (sender.inFlight >= LIVE_MAX_IN_FLIGHT || sender.timer !== null || draft.liveOff || draft.done) return;
    const wait = LIVE_INTERVAL_MS - (this.timers.now() - sender.lastAt);
    if (wait <= 0) {
      this.sendLiveChunk(draft);
      return;
    }
    sender.timer = this.timers.setTimeout(() => {
      sender.timer = null;
      if (sender.draft === draft && !draft.done) this.sendLiveChunk(draft);
    }, wait);
  }

  /** The stroke was dropped (a second finger, the system): the others' draft disappears. */
  cancelDraft(draft: LiveDraft): void {
    draft.done = true;
    if (this.liveSender.draft === draft) this.liveSender.draft = null;
    if (draft.seq > 0) this.sendLiveChunk(draft, true);
  }

  /** The gesture ended normally: no more chunks (the stored stroke follows). */
  endDraft(draft: LiveDraft): void {
    draft.done = true;
    if (this.liveSender.draft === draft) this.liveSender.draft = null;
  }

  /* ───── lifetime ───── */

  /** The board has been left with nothing on its way that lasts: there is nothing to keep it for. */
  get idle(): boolean {
    return this.snapshot.closed || (this.uploading === 0 && !this.unconfirmed.some(isLasting));
  }

  /**
   * The page is left while something drawn here has not been taken yet: the outbox (94 R6) goes on without it — the promise «правки
   * отправятся, когда она вернётся» was broken by «К занятию» — and everything that is for the eye stops. `onSent` — the last of it is
   * at the server, or the board has closed; `start` takes the page back. A turn and a lock do not go on: they are of their minute, and by the time the
   * connection is back the class may be led from another device.
   */
  park(onSent: () => void): void {
    this.onSent = onSent;
    this.streamDropped();
    this.stopLooking();
    this.dropFleeting();
  }

  private dropFleeting(): void {
    this.queue = this.queue.filter(isLasting);
    this.tellQueue();
    this.settle();
  }

  private settle(): void {
    if (this.onSent && this.idle) this.onSent();
  }

  /** Stopped for good, or until the page that has it is there again. */
  get stopped(): boolean {
    return this.disposed;
  }

  /** Stops every timer; queued ops stay (a remount with `start` sends them). */
  dispose(): void {
    this.disposed = true;
    this.onSent = null;
    this.stopLooking();
    for (const handle of [this.flushTimer, this.retryTimer]) {
      if (handle !== null) this.timers.clearTimeout(handle);
    }
    this.flushTimer = null;
    this.retryTimer = null;
  }

  /** What only a page needs: the reads of the board, the live strokes and their reveal. */
  private stopLooking(): void {
    this.loader.dispose();
    for (const handle of [this.staleTimer, this.revealFallback, this.liveSender.timer]) {
      if (handle !== null) this.timers.clearTimeout(handle);
    }
    this.staleTimer = null;
    this.revealFallback = null;
    this.liveSender.timer = null;
    if (this.revealFrame !== null) this.timers.cancelFrame(this.revealFrame);
    this.revealFrame = null;
    this.remoteLive.forEach((entry) => {
      if (entry.gapTimer !== null) this.timers.clearTimeout(entry.gapTimer);
      entry.gapTimer = null;
    });
  }
}
