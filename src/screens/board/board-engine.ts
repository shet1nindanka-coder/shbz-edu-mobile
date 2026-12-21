// The sync engine of the lesson whiteboard (93-sync-whiteboard §3.8.5): a port of the data half of the site's
// `components/lesson-whiteboard.tsx` — the items, the ops outbox, resync, undo / redo, the own live stroke,
// the remote live strokes and image uploads. Plain TypeScript with injected timers and API calls, so the
// rules are tested without React (`tests/board-engine.test.ts`); `use-board-sync.ts` binds it to the screen.
import { isApiError } from '@/api/errors';
import type {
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
  canDrawOnWhiteboard,
  flushLiveGap,
  liveRevealPoints,
  newWhiteboardItemId,
  type Box,
  type ImageData,
  type LiveOrderState,
  type StrokeData,
  type TextData,
  type WhiteboardItem,
  type WhiteboardItemData,
  type WhiteboardRole,
  type WhiteboardState,
} from '@/domain/whiteboard';
import { translateItemData } from '@/domain/whiteboard-select';
import {
  CANCELLED_LIVE_LIMIT,
  LIVE_INTERVAL_MS,
  LIVE_MAX_IN_FLIGHT,
  LIVE_STALE_MS,
  RETRY_MS,
  batchTake,
  connectionOf,
  mergeOps,
  pushBounded,
  queueWithUpdate,
  resyncItems,
  type BoardConnection,
  type ClientOp,
  type ItemChange,
  type UndoEntry,
} from './board-logic';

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

/** A message for the toast; the screen words it (`dict.whiteboard.errors.*`). */
export type BoardToast =
  | { kind: 'saveFailed'; error: string | null }
  | { kind: 'imageFailed'; error: string | null }
  | { kind: 'imageUnreadable' }
  | { kind: 'generic' };

export type BoardEngineSnapshot = {
  /** Bumped on every change of the items. */
  version: number;
  state: WhiteboardState;
  connection: BoardConnection;
  closed: boolean;
  undo: number;
  redo: number;
};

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
export type OwnStroke = { tool: StrokeData['tool']; color: string; width: number; points: number[]; straight?: boolean; arrow?: boolean };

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
  /** The selection rectangle being dragged on empty space (world units). */
  marquee: Box | null = null;

  private readonly api: BoardEngineApi;
  private readonly timers: BoardTimers;
  private readonly newId: () => string;
  private snapshot: BoardEngineSnapshot;
  private readonly listeners = new Set<Listener>();
  private readonly liveListeners = new Set<Listener>();
  private liveVersion = 0;
  private toastListener: ((toast: BoardToast) => void) | null = null;
  private stateListener: ((state: WhiteboardState, previous: WhiteboardState) => void) | null = null;

  private readonly pendingCreate = new Set<string>();
  private readonly pendingRemove = new Set<string>();
  private readonly pendingUpdate = new Map<string, WhiteboardItemData>();
  private resyncing = false;
  private buffered: { items: WhiteboardItem[]; removed: string[] }[] = [];
  private queue: ClientOp[] = [];
  private inFlight = false;
  private flushTimer: unknown = null;
  private retryTimer: unknown = null;
  private undoStack: UndoEntry[] = [];
  private redoStack: UndoEntry[] = [];
  private readonly cancelledLive = new Set<string>();
  /** Drafts whose stored stroke arrived: dropped after the next render, so the line never blinks. */
  private liveToDrop: string[] = [];
  private revealFrame: unknown = null;
  private revealFallback: unknown = null;
  private staleTimer: unknown = null;
  private readonly liveSender = { inFlight: 0, timer: null as unknown, lastAt: 0, draft: null as LiveDraft | null };
  private disposed = false;

  constructor(options: BoardEngineOptions) {
    this.api = options.api;
    this.clientId = options.clientId;
    this.userId = options.userId;
    this.role = options.role;
    this.timers = options.timers ?? DEFAULT_TIMERS;
    this.newId = options.newId ?? (() => newWhiteboardItemId());
    for (const item of options.initial.items) this.items.set(item.id, item);
    this.snapshot = { version: 0, state: options.initial.state, connection: 'connecting', closed: false, undo: 0, redo: 0 };
  }

  /** Starts the timers (an effect calls it; `dispose` in its cleanup). */
  start(): void {
    this.disposed = false;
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

  getLiveVersion = (): number => this.liveVersion;

  onToast(listener: ((toast: BoardToast) => void) | null): void {
    this.toastListener = listener;
  }

  /** A `state` event or a resync changed the board's state (a student follows `teacherPage`). */
  onState(listener: ((state: WhiteboardState, previous: WhiteboardState) => void) | null): void {
    this.stateListener = listener;
  }

  private update(patch: Partial<BoardEngineSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private bump(): void {
    this.update({ version: this.snapshot.version + 1 });
  }

  private bumpLive(): void {
    this.liveVersion += 1;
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

  canDraw(): boolean {
    return !this.snapshot.closed && canDrawOnWhiteboard(this.role, this.snapshot.state);
  }

  private setState(state: WhiteboardState): void {
    const previous = this.snapshot.state;
    this.update({ state });
    this.stateListener?.(state, previous);
  }

  setClosed(): void {
    if (this.snapshot.closed) return;
    this.update({ closed: true });
  }

  setConnection(connection: BoardConnection): void {
    if (this.snapshot.connection !== connection) this.update({ connection });
  }

  /** The stream's state: open → live, connecting, refused / closed → offline. */
  onStreamState(state: RealtimeConnectionState): void {
    if (state.status === 'closed' && this.snapshot.closed) return;
    this.setConnection(connectionOf(state));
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
    // An undone remove is visible again after a resync too.
    if (op.type === 'restore') op.ids.forEach((id) => this.pendingRemove.delete(id));
    if (op.type === 'update') {
      this.pendingUpdate.set(op.id, op.data);
      this.queue = queueWithUpdate(this.queue, op);
    } else {
      this.queue.push(op);
    }
    this.scheduleFlush();
  }

  /** Queued ops (tests and the «unsaved» state). */
  get queued(): readonly ClientOp[] {
    return this.queue;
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
    const ops = mergeOps(batch);
    const created = ops.flatMap((op) => (op.type === 'create' ? op.items.map((item) => item.id) : []));
    const removed = ops.flatMap((op) => (op.type === 'remove' ? op.ids : []));
    this.inFlight = true;
    let retry = false;
    try {
      const result = await this.api.applyOps({ clientId: this.clientId, ops });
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
      if (result.skipped > 0) void this.resync();
    } catch (error) {
      const kind = writeFailureKind(error);
      if (kind === 'closed') this.setClosed();
      else if (kind === 'retry') retry = true;
      else if (kind === 'other') {
        this.toast({ kind: 'saveFailed', error: messageOf(error) });
        void this.resync();
      }
    } finally {
      this.inFlight = false;
    }

    if (retry) {
      this.queue.unshift(...batch);
      this.setConnection('offline');
      if (!this.disposed && this.retryTimer === null) {
        this.retryTimer = this.timers.setTimeout(() => {
          this.retryTimer = null;
          void this.flush();
        }, RETRY_MS);
      }
      return;
    }

    created.forEach((id) => this.pendingCreate.delete(id));
    removed.forEach((id) => this.pendingRemove.delete(id));
    // The update went through; unless a newer one replaced it, the snapshot no longer needs patching.
    for (const op of ops) {
      if (op.type === 'update' && this.pendingUpdate.get(op.id) === op.data) this.pendingUpdate.delete(op.id);
    }
    if (this.queue.length > 0) this.scheduleFlush(0);
  }

  /* ───── undo / redo ───── */

  pushUndo(entry: UndoEntry): void {
    this.undoStack = pushBounded(this.undoStack, entry);
    this.redoStack = [];
    this.syncUndo();
  }

  private syncUndo(): void {
    this.update({ undo: this.undoStack.length, redo: this.redoStack.length });
  }

  private applyEntry(entry: UndoEntry, direction: 'undo' | 'redo'): void {
    if (entry.kind === 'update') {
      const data = direction === 'undo' ? entry.before : entry.after;
      this.setItemData(entry.id, data);
      this.enqueue({ type: 'update', id: entry.id, data });
      return;
    }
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
    const entry = this.undoStack[this.undoStack.length - 1];
    if (!entry) return;
    this.undoStack = this.undoStack.slice(0, -1);
    this.applyEntry(entry, 'undo');
    this.redoStack = [...this.redoStack, entry];
    this.syncUndo();
  }

  redo(): void {
    if (!this.canDraw()) return;
    const entry = this.redoStack[this.redoStack.length - 1];
    if (!entry) return;
    this.redoStack = this.redoStack.slice(0, -1);
    this.applyEntry(entry, 'redo');
    this.undoStack = [...this.undoStack, entry];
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

  /** The board's state from a leader (page count, lock, the leader's page); optimistic. */
  sendState(patch: { studentsLocked?: boolean; pageCount?: number; teacherPage?: number }): void {
    const current = this.snapshot.state;
    this.setState({
      pageCount: Math.max(current.pageCount, patch.pageCount ?? current.pageCount),
      studentsLocked: patch.studentsLocked ?? current.studentsLocked,
      teacherPage: patch.teacherPage ?? current.teacherPage,
    });
    this.enqueue({ type: 'state', ...patch });
  }

  /* ───── images ───── */

  /** Puts a picture on the board at once (from the device) and uploads it; a failure removes it. */
  uploadImage(file: PhotoUpload, data: ImageData, page: number): string {
    const id = this.newId();
    this.localImageUris.set(id, file.uri);
    this.localImageFiles.set(id, file);
    this.items.set(id, { id, page, kind: 'IMAGE', authorId: this.userId, data, createdAt: new Date(this.timers.now()).toISOString() });
    this.pendingCreate.add(id);
    this.bump();
    void (async () => {
      try {
        await this.api.uploadImage({ clientId: this.clientId, id, page, ...data, file });
      } catch (error) {
        if (this.disposed) return;
        this.removeLocal([id]);
        if (writeFailureKind(error) === 'closed') this.setClosed();
        this.toast({ kind: 'imageFailed', error: messageOf(error) });
      } finally {
        this.pendingCreate.delete(id);
      }
    })();
    return id;
  }

  /** Copies of items shifted by `offset`: strokes and texts in one create, images by upload. */
  async cloneItems(source: readonly WhiteboardItem[], offset: number, page: number): Promise<string[]> {
    if (!this.canDraw() || source.length === 0) return [];
    const created: { id: string; page: number; kind: 'STROKE' | 'TEXT'; data: StrokeData | TextData }[] = [];
    const ids: string[] = [];
    const now = new Date(this.timers.now()).toISOString();
    for (const item of source) {
      const data = translateItemData(item, offset, offset);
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

  /** Reads the board again and lays it under the own unconfirmed edits. */
  async resync(): Promise<void> {
    this.resyncing = true;
    this.buffered = [];
    try {
      const view = await this.api.getBoard();
      if (this.disposed) return;
      if (view.phase === 'closed') {
        this.setClosed();
        return;
      }
      if (!view.snapshot) return;
      this.items = resyncItems({
        snapshot: view.snapshot.items,
        buffered: this.buffered,
        local: this.items,
        pendingCreate: this.pendingCreate,
        pendingRemove: this.pendingRemove,
        pendingUpdate: this.pendingUpdate,
      });
      this.bump();
      this.setState(view.snapshot.state);
    } catch (error) {
      if (writeFailureKind(error) === 'closed') this.setClosed();
      // No network: the next `connected` resyncs again.
    } finally {
      this.resyncing = false;
      this.buffered = [];
    }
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
      void this.resync();
      void this.flush();
      return;
    }
    if (event.type === 'closed') {
      this.setClosed();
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
      return;
    }
    if (event.type === 'state') {
      this.setState(event.state);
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
    this.api
      .sendLive(chunk)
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

  /** Stops every timer; queued ops stay (a remount with `start` sends them). */
  dispose(): void {
    this.disposed = true;
    for (const handle of [this.flushTimer, this.retryTimer, this.staleTimer, this.revealFallback, this.liveSender.timer]) {
      if (handle !== null) this.timers.clearTimeout(handle);
    }
    this.flushTimer = null;
    this.retryTimer = null;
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
