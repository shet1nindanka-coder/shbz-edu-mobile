/**
 * Pending writes — a small durable queue for the few writes that should survive a lost connection.
 *
 * WHY: mutations fail fast offline (see `query-client.ts`). For most actions that is right — the user sees
 * the error and decides. A typed draft is different: losing a note because the train entered a tunnel is
 * not acceptable (docs/spec/02-student-study.md Q12), nor is the teacher's note about a student. Such a write is put here instead of being thrown
 * away: it is kept on the device, shown as "will be saved when you are back online", and sent when the
 * connection returns.
 *
 * HOW TO USE (area code):
 *
 * 1. Register the kind once, at module scope or in the composition root:
 *
 *    ```ts
 *    pendingWrites.register<{ note: string }, { note: string }>("student.note", async (write, { api, queryClient }) => {
 *      const saved = await api.studentStudy.saveNumberNote(write.id, write.payload.note);
 *      void queryClient.invalidateQueries({ queryKey: qk("studentStudy", "getNumberDetail") });
 *      return saved;                       // handed to the caller of `submit` as `outcome.result`
 *    });
 *    ```
 *
 * 2. Save through the queue instead of calling the API directly:
 *
 *    ```ts
 *    const outcome = await pendingWrites.submit("student.note", homeworkNumberId, { note });
 *    // "sent"     → the server has it (`outcome.result` = what the handler returned)
 *    // "queued"   → no answer (or nobody may send now); kept locally and sent later
 *    // "rejected" → the server refused it (validation, 404…): show `outcome.error.message`
 *    ```
 *
 * 3. Show the waiting state with `usePendingWrite(kind, id)` (`@/providers`), which re-renders on changes.
 *
 * STATES OF AN ENTRY (one per `kind + id`, owned by `userId`)
 *
 *   (none) ──submit──▶ SENDING ──answer──────────────────────────────▶ (none)          delivered
 *                         │ ──no answer (isRetryable)──▶ WAITING                       kept, attempts + 1
 *                         │ ──session gone (isHeld)────▶ WAITING                       kept, flush stops (unless
 *                         │                                                            a sign-in since asked for one)
 *                         └ ──refusal──▶ REFUSED  if `keepRefused(error)` returns the refusal to remember,
 *                                        (none)   otherwise (and `onRejected` when nobody awaited it)
 *   WAITING ──flush──▶ SENDING      flush: on reconnect, in the foreground, after sign-in, and — when
 *                                   `retryDelaysMs` is set — by itself with backoff while the device is
 *                                   online (a timeout while "online" brings no reconnect event).
 *                                   A flush asked for while another one runs is not lost: the running one
 *                                   makes one more pass over the entries as they are THEN (a write that
 *                                   became sendable meanwhile is in it). So, while signed in and online, a
 *                                   WAITING write always has a request in flight, a pass coming, or a
 *                                   backoff timer armed — it is never left waiting for an outside event.
 *   REFUSED ──flush──▶ REFUSED      never re-sent by itself (a refused write cannot succeed unchanged); the
 *                                   UI shows `refusal`, the user re-submits or `discard`s it.
 *   any ──submit (newer payload)──▶ SENDING   last write wins; a refusal is forgotten with the old payload.
 *   any ──keep (newer payload)──▶ HELD        [MOBILE] (102 · 5.7) a text that is still being written: on the device, and
 *                                             sent to nobody — no flush, no backoff, no sign-in takes it. A request for the
 *                                             text before it goes on; its answer neither takes the held one away nor sends it.
 *                                             (`isHeld` of the options is another thing: a session that may not send.)
 *   HELD ──release, or submit──▶ SENDING      it is finished.
 *   HELD ──the app was killed──▶ WAITING      read at the next start as any waiting one: nobody is writing it any more.
 *   REFUSED ──keep({ overRefusal })──▶ REFUSED   with the newer payload: while the wait the server has named runs nothing
 *                                             is sent, and what is typed in it is on the device all the same.
 *   any ──discard / clear──▶ (none)           `clear` = explicit sign-out (the user confirmed losing them).
 *   other users' entries ──dropOtherUsers(id)──▶ (none)   a different account signed in on this device — also
 *                                                        the ones a stored copy not read yet still holds.
 *
 * THE STORED COPY (`storage`)
 *
 *   NOT READ ──hydrate ok──▶ READ           stored entries merged in (memory wins for keys touched already)
 *   NOT READ ──hydrate fails──▶ NOT READ    the queue works in memory; the read is tried again by the next
 *                                           `hydrate` and before every write of the stored copy
 *   NOT READ ──change──▶ read, merge, write — or NO write when the read fails again: a store that could not
 *                                           be read is never overwritten as if it were empty
 *   entries merged by such a late read are flushed at once while signed in and online (the sign-in flush
 *   may be over by then)
 *   any ──clear──▶ READ, stored copy removed (explicit sign-out)
 *   A removal that cannot reach the stored copy is not undone at the next start. Every entry taken out of
 *   memory (sent, discarded, dropped, cleared) leaves a TOMBSTONE — its key and the `updatedAt` it had —
 *   until a write of the stored copy succeeds. A failed write falls back to storing "[]"; when that fails
 *   too, the tombstones are stored under `<key>::removed`. `hydrate` applies them before any other filter:
 *   a stored entry whose `updatedAt` is not newer than its tombstone is gone (a `clear` of a store that was
 *   never read leaves an "everything up to" floor instead). A submit after a removal always gets an
 *   `updatedAt` above the tombstone, whatever the device clock says, so a removal never drops a later draft.
 *   A stored entry whose payload fails its kind's guard (`register(kind, handler, isPayload)`) is dropped
 *   when read: one corrupted row must not break the screens that show it, nor be "sent" forever.
 *
 * WHO MAY SEND: only the signed-in user (`getUserId`) sends, and only their own entries. While nobody is
 * signed in because the session EXPIRED (not a sign-out), `getOwnerId` names the user whose drafts are
 * kept: a submit made then (an editor flushing as the tree unmounts) is stored for that user and sent when
 * the same user signs in again. Another user never sees or sends them, and signing in as someone else
 * drops them.
 *
 * RULES
 * - One entry per `kind + id`: a newer payload replaces the older one (last write wins) — a queue of drafts
 *   for the same field would only replay stale text. "Newer" is the order of `submit` calls, so a caller
 *   must submit a draft when it is made, never hold it back privately and submit it later (two editors of
 *   one entry would otherwise let the older draft land last). One that is not finished yet is handed over
 *   as well, by `keep`. The entry is the single source of truth of "what waits to be saved" for every editor of it.
 * - Whoever keeps an entry sees to it that it is released: its writer stops, leaves, or the app goes away. The
 *   queue does that by itself only at the next start.
 * - One request per `kind + id` at a time, `submit` and `flush` alike: a write waits until the previous
 *   request for the same entry has settled and then sends the NEWEST payload. Two overlapping requests could
 *   reach the server in the wrong order and the older text would win. A submit whose payload was superseded
 *   while it waited gets the outcome of the request that carried the newer payload.
 * - `flush()` stops at the first failure without an answer (the rest would fail the same way).
 * - Backoff (`retryDelaysMs`): the n-th consecutive failure without an answer waits `retryDelaysMs[n]` (the
 *   last value repeats); a delivery resets it. Nothing is scheduled while signed out, and a timer that fires
 *   while offline leaves the next try to the reconnect event.
 * - NOT for actions with side effects the user must witness (issuing homework, starting a check, uploads).
 *
 * Pure: storage, clock, timers, connectivity, handler context and the error classification are injected.
 */

export interface PendingWritesStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export type PendingWrite<P = unknown> = {
  /** Registered kind, e.g. "student.note". */
  kind: string;
  /** What the write addresses inside its kind (an entity id). `kind + id` is unique. */
  id: string;
  payload: P;
  /** Owner of the write; a different signed-in user never sends it. */
  userId: string;
  createdAt: number;
  updatedAt: number;
  /** Failed attempts so far. */
  attempts: number;
  /** Set when the server refused this payload in the background and the refusal is kept for the UI. */
  refusal?: PendingWriteRefusal;
  /** Still being written (`keep`): sent to nobody until it is released. Never set on an entry read from an earlier run. */
  held?: true;
  /**
   * An earlier payload of this entry may have reached the server — it was on its way, or got no answer — when this one took its place. So
   * the text the server is believed to have has to be sent as well, when it is put back: dropping the entry would leave the earlier one there.
   */
  unsure?: true;
};

/** What the queue remembers about a refused write (see `keepRefused`). */
export type PendingWriteRefusal = {
  /** Machine code of the refusal, or null. */
  code: string | null;
  /** Localised text at the time of the refusal, or null (the UI shows its fallback). */
  message: string | null;
  /** Epoch ms before which the server will refuse again (`rateLimited`), or null. */
  retryAt: number | null;
  at: number;
};

/** What `keepRefused` extracts from an error; `retryAfterSeconds` becomes `retryAt`. */
export type PendingWriteRefusalInfo = { code: string | null; message: string | null; retryAfterSeconds: number | null };

/** Timer functions (injected in tests). */
export type PendingWritesTimers = { set: (callback: () => void, ms: number) => unknown; clear: (handle: unknown) => void };

/** Sends one write. What it resolves to is handed to the caller of `submit` (e.g. the server's normalised value). */
export type PendingWriteHandler<P, C, R = unknown> = (write: PendingWrite<P>, context: C) => Promise<R>;

export type SubmitOutcome<R = unknown> =
  | { status: "sent"; result: R }
  | { status: "queued" }
  | { status: "rejected"; error: unknown };

export type FlushResult = { sent: number; rejected: number; remaining: number };

export type PendingWritesOptions<C> = {
  storage: PendingWritesStorage;
  /** Storage key of the serialized queue. */
  storageKey?: string;
  /** Builds what handlers receive (API client, query client). Called per flush / submit. */
  getContext: () => C;
  /** The signed-in user id, or null when signed out (nothing is sent then). */
  getUserId: () => string | null;
  /** True when a failure means "no response" and the write should wait; anything else is a final refusal. */
  isRetryable: (error: unknown) => boolean;
  /**
   * True when the failure means "this session may not send" (it expired, or the rules of the platform are not accepted yet): kept, the flush stops, no
   * backoff — whoever owns the session asks for a flush once it may.
   */
  isHeld?: (error: unknown) => boolean;
  /**
   * A refusal to keep with the entry (state REFUSED) so the UI can show it later, or null to drop the entry.
   * Without it every refusal drops the entry.
   */
  keepRefused?: (error: unknown) => PendingWriteRefusalInfo | null;
  /** A write the server refused during a background flush (nobody is awaiting it). */
  onRejected?: (write: PendingWrite, error: unknown) => void;
  /**
   * Who owns writes submitted while nobody is signed in (the user whose session expired), or null. Such a
   * write is kept for that user and not sent. Without it a submit while signed out is refused.
   */
  getOwnerId?: () => string | null;
  /** Backoff of the automatic flush after a failure without an answer; empty or absent = no automatic flush. */
  retryDelaysMs?: readonly number[];
  /** Connectivity; an automatic flush is skipped while offline (the reconnect flushes). Default: online. */
  isOnline?: () => boolean;
  timers?: PendingWritesTimers;
  now?: () => number;
};

export interface PendingWritesQueue<C> {
  /** Loads the stored queue. Idempotent; every other method waits for it. */
  hydrate(): Promise<void>;
  /**
   * Registers the sender of a kind; returns the unregister function. `isPayload` guards the payloads read
   * back from storage: a stored entry of this kind that fails it is dropped.
   */
  register<P, R = unknown>(kind: string, handler: PendingWriteHandler<P, C, R>, isPayload?: (payload: unknown) => payload is P): () => void;
  /** Tries to send now; on a network failure the write is kept for later. */
  submit<P, R = unknown>(kind: string, id: string, payload: P): Promise<SubmitOutcome<R>>;
  /**
   * Puts a payload that is still being written in the place of whatever the entry holds: on the device, sent to nobody until `release` (or a
   * `submit`). `overRefusal` — an entry the server has refused stays refused, with the newer payload. False — there is nobody it belongs to.
   */
  keep<P>(kind: string, id: string, payload: P, options?: { overRefusal?: boolean }): Promise<boolean>;
  /** The kept payload is finished: sent like one just submitted. Null — nothing of the entry is held (any more). */
  release<R = unknown>(kind: string, id: string): Promise<SubmitOutcome<R> | null>;
  /** Sends everything that can be sent. A call during a run joins it and makes it do one more pass. */
  flush(): Promise<FlushResult>;
  get<P = unknown>(kind: string, id: string): PendingWrite<P> | null;
  list(kind?: string): PendingWrite[];
  /** Drops one entry (the user discarded the draft). */
  discard(kind: string, id: string): Promise<void>;
  /** Drops every entry (explicit sign-out). */
  clear(): Promise<void>;
  /** Drops the entries of every user but `userId` (another account signed in on this device). */
  dropOtherUsers(userId: string): Promise<void>;
  /** Called after every change of the queue. */
  subscribe(listener: () => void): () => void;
  /** Monotonic counter of changes — a cheap snapshot for `useSyncExternalStore`. */
  version(): number;
  /**
   * True while a request for `kind + id` is in flight (submit or flush alike). A waiting entry that is not
   * being sent is waiting for its next try. Starting and settling a request count as changes.
   */
  isSending(kind: string, id: string): boolean;
}

export const PENDING_WRITES_STORAGE_KEY = "shbz-pending-writes";

/** Tombstones of removed entries: per key the last removed `updatedAt`, plus an optional floor for all. */
type Tombstones = { keys: Map<string, number>; floor: number | null };

/** Reads stored tombstones; anything malformed reads as none. */
function parseTombstones(raw: string | null): Tombstones {
  const result: Tombstones = { keys: new Map(), floor: null };
  if (!raw) return result;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null) return result;
    const { keys, floor } = parsed as { keys?: unknown; floor?: unknown };
    if (typeof floor === "number" && Number.isFinite(floor)) result.floor = floor;
    if (Array.isArray(keys)) {
      for (const item of keys) {
        if (Array.isArray(item) && typeof item[0] === "string" && typeof item[1] === "number" && Number.isFinite(item[1])) result.keys.set(item[0], item[1]);
      }
    }
  } catch {
    // Unreadable tombstones remove nothing.
  }
  return result;
}

function entryKey(kind: string, id: string): string {
  return `${kind}\u0000${id}`;
}

function isRefusal(value: unknown): value is PendingWriteRefusal {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    (row.code === null || typeof row.code === "string") &&
    (row.message === null || typeof row.message === "string") &&
    (row.retryAt === null || typeof row.retryAt === "number") &&
    typeof row.at === "number"
  );
}

function isPendingWrite(value: unknown): value is PendingWrite {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    (row.refusal === undefined || isRefusal(row.refusal)) &&
    typeof row.kind === "string" &&
    typeof row.id === "string" &&
    typeof row.userId === "string" &&
    typeof row.createdAt === "number" &&
    typeof row.updatedAt === "number" &&
    typeof row.attempts === "number" &&
    "payload" in row
  );
}

/** The entry without its `held`: nobody is writing it any more. */
function finished(write: PendingWrite): PendingWrite {
  const rest = { ...write };
  delete rest.held;
  return rest;
}

/** Reads a stored queue; anything malformed is dropped entry by entry. */
export function parsePendingWrites(raw: string | null | undefined): PendingWrite[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isPendingWrite) : [];
  } catch {
    return [];
  }
}

export function createPendingWritesQueue<C>(options: PendingWritesOptions<C>): PendingWritesQueue<C> {
  const { storage, getContext, getUserId, isRetryable, onRejected, isHeld, keepRefused, getOwnerId } = options;
  const storageKey = options.storageKey ?? PENDING_WRITES_STORAGE_KEY;
  const now = options.now ?? Date.now;
  const retryDelays = options.retryDelaysMs ?? [];
  const isOnline = options.isOnline ?? (() => true);
  const timers: PendingWritesTimers = options.timers ?? {
    set: (callback, ms) => setTimeout(callback, ms),
    clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  };

  const entries = new Map<string, PendingWrite>();
  const handlers = new Map<string, PendingWriteHandler<unknown, C>>();
  const payloadGuards = new Map<string, (payload: unknown) => boolean>();
  const listeners = new Set<() => void>();
  let changes = 0;
  let hydration: Promise<void> | null = null;
  let flushing: Promise<FlushResult> | null = null;
  /** A flush was asked for while one was running: the running one makes one more pass. */
  let flushAgain = false;
  let saveChain: Promise<void> = Promise.resolve();
  /** The stored copy has been read (successfully) and merged in; until then it is never overwritten. */
  let storedRead = false;
  /** Keys changed in memory (submit / discard) — newer than whatever a late read of storage still holds. */
  const touched = new Set<string>();
  /**
   * The only owner whose stored entries may still be merged by a late read, or `null` when none may (two
   * different accounts signed in before the read succeeded); unset until `dropOtherUsers` runs. The rule
   * "signing in as someone else drops them" applies to drafts still sitting in an unread store too.
   */
  let storedKeep: { user: string | null } | undefined;
  /** Keys with a request in flight. */
  const inFlight = new Set<string>();
  const tombstoneKey = `${storageKey}::removed`;
  /** Removals the stored copy may not reflect yet (see THE STORED COPY). Pruned once it does. */
  const tombstones: Tombstones = { keys: new Map(), floor: null };
  /** Tombstones are (or may be) stored under `tombstoneKey`: kept in memory until that row is gone. */
  let tombstonesStored = false;

  const bury = (key: string, updatedAt: number) => {
    tombstones.keys.set(key, Math.max(tombstones.keys.get(key) ?? updatedAt, updatedAt));
  };
  /** Takes `key` out of memory, leaving its tombstone. */
  const removeEntry = (key: string): boolean => {
    const write = entries.get(key);
    if (!write) return false;
    entries.delete(key);
    bury(key, write.updatedAt);
    return true;
  };
  const isBuried = (write: PendingWrite): boolean => {
    if (tombstones.floor !== null && write.updatedAt <= tombstones.floor) return true;
    const removedAt = tombstones.keys.get(entryKey(write.kind, write.id));
    return removedAt !== undefined && write.updatedAt <= removedAt;
  };
  /** The lowest `updatedAt` a new write of `key` may get: above any removal of it. */
  const aboveTombstone = (key: string): number => {
    const removedAt = Math.max(tombstones.floor ?? -Infinity, tombstones.keys.get(key) ?? -Infinity);
    return Number.isFinite(removedAt) ? removedAt + 1 : -Infinity;
  };
  const absorbTombstones = (stored: Tombstones) => {
    if (stored.floor !== null) tombstones.floor = Math.max(tombstones.floor ?? stored.floor, stored.floor);
    for (const [key, updatedAt] of stored.keys) bury(key, updatedAt);
  };
  const hasTombstones = () => tombstones.floor !== null || tombstones.keys.size > 0;

  const notify = () => {
    changes += 1;
    listeners.forEach((listener) => listener());
  };

  const payloadOk = (write: PendingWrite): boolean => {
    const guard = payloadGuards.get(write.kind);
    return !guard || guard(write.payload);
  };

  /**
   * The stored entries and the stored tombstones, or null when the store could not be read (which is not
   * the same as "empty"). Without its tombstones a stored copy could bring back removed drafts: both or none.
   */
  const readStored = async (): Promise<{ writes: PendingWrite[]; removed: Tombstones } | null> => {
    try {
      const raw = await storage.getItem(storageKey);
      const removed = await storage.getItem(tombstoneKey);
      return { writes: parsePendingWrites(raw), removed: parseTombstones(removed) };
    } catch {
      return null;
    }
  };

  /** Merges a successful read into memory: what was added, and whether the stored copy has to be written anew. */
  const mergeStored = (read: { writes: PendingWrite[]; removed: Tombstones }): { added: boolean; dropped: boolean } => {
    let added = false;
    let dropped = false;
    if (!storedRead) {
      const removedBefore = read.removed.floor !== null || read.removed.keys.size > 0;
      if (removedBefore) {
        absorbTombstones(read.removed);
        // The row goes once the stored copy is rewritten without the removed entries.
        tombstonesStored = true;
        dropped = true;
      }
      for (const write of read.writes) {
        const key = entryKey(write.kind, write.id);
        // First: a removal the stored copy did not get (a failed write before a restart) is final.
        if (isBuried(write)) {
          dropped = true;
          continue;
        }
        // A write made (or discarded) in memory meanwhile is newer than the stored one.
        if (entries.has(key) || touched.has(key)) continue;
        if (!payloadOk(write) || (storedKeep !== undefined && write.userId !== storedKeep.user)) {
          dropped = true;
          continue;
        }
        // The app was closed in the middle of it: what there is of it goes like any other waiting one, also in the stored copy.
        if (write.held) dropped = true;
        entries.set(key, finished(write));
        added = true;
      }
    }
    storedRead = true;
    return { added, dropped };
  };

  const persist = async (): Promise<void> => {
    if (!storedRead) {
      const stored = await readStored();
      // Never overwrite a store that could not be read: it may hold drafts of an earlier run.
      if (stored === null) return;
      if (mergeStored(stored).added) lateMerge();
    }
    // The snapshot is taken when this save runs: saves are serialized, so it is always the newest state.
    const snapshot = JSON.stringify([...entries.values()]);
    // Removals up to now are in this snapshot; later ones leave tombstones of their own.
    const covered = { keys: new Map(tombstones.keys), floor: tombstones.floor };
    let written = false;
    try {
      if (snapshot === "[]") await storage.removeItem(storageKey);
      else await storage.setItem(storageKey, snapshot);
      written = true;
    } catch {
      // A removal that failed may still be replaced by an empty list.
      if (snapshot === "[]") {
        try {
          await storage.setItem(storageKey, "[]");
          written = true;
        } catch {
          // Below: the tombstones.
        }
      }
    }
    if (written) {
      if (tombstonesStored) {
        try {
          await storage.removeItem(tombstoneKey);
          tombstonesStored = false;
        } catch {
          // Stale tombstones stay; the ones in memory keep later writes above them.
        }
      }
      if (!tombstonesStored) {
        // The stored copy reflects these removals now.
        for (const [key, updatedAt] of covered.keys) if (tombstones.keys.get(key) === updatedAt) tombstones.keys.delete(key);
        if (tombstones.floor === covered.floor) tombstones.floor = null;
      }
      return;
    }
    // The stored copy still holds what was removed: the next start must not bring it back (and send it).
    if (!hasTombstones()) return;
    try {
      const keys = [...tombstones.keys.entries()];
      tombstonesStored = true;
      await storage.setItem(tombstoneKey, JSON.stringify({ keys, floor: tombstones.floor }));
    } catch {
      // Nothing more to try; memory keeps working, and the next change writes again.
    }
  };

  const changed = () => {
    notify();
    saveChain = saveChain.then(persist);
  };

  /**
   * Entries of an earlier run were merged by a read that succeeded only now (the first ones failed). Sign-in,
   * reconnect and foreground flushes may all be over by then, so the queue sends them itself — a submit of
   * another key sends only that key. Offline the reconnect flushes; signed out the next sign-in does.
   */
  const lateMerge = () => {
    notify();
    if (getUserId() !== null && isOnline() && hasWaiting()) void flush();
  };

  const hydrate = (): Promise<void> => {
    if (storedRead) return hydration ?? Promise.resolve();
    hydration ??= (async () => {
      const stored = await readStored();
      if (stored === null) {
        // A failed read is not an empty queue: the next `hydrate` (and the next write) reads again.
        hydration = null;
        return;
      }
      const { added, dropped } = mergeStored(stored);
      if (added) lateMerge();
      // An entry dropped by its payload guard leaves the stored copy too, and writes made in memory while
      // the store could not be read reach it now.
      if (dropped || touched.size > 0) saveChain = saveChain.then(persist);
    })();
    return hydration;
  };

  // ── backoff of the automatic flush ──
  let retryTimer: unknown = null;
  let retryStep = 0;
  /** Entries the signed-in user could send now (not refused, and not being written). */
  const hasWaiting = () => {
    const userId = getUserId();
    if (userId === null) return false;
    for (const write of entries.values()) if (write.userId === userId && !write.refusal && !write.held) return true;
    return false;
  };
  const cancelRetry = () => {
    if (retryTimer !== null) timers.clear(retryTimer);
    retryTimer = null;
  };
  /** Nothing is left to send: no timer is. */
  const restIfIdle = () => {
    if (hasWaiting()) return;
    cancelRetry();
    retryStep = 0;
  };
  const scheduleRetry = () => {
    if (retryDelays.length === 0 || retryTimer !== null || !hasWaiting()) return;
    const delay = retryDelays[Math.min(retryStep, retryDelays.length - 1)] ?? 0;
    retryStep += 1;
    retryTimer = timers.set(() => {
      retryTimer = null;
      // Offline: the reconnect event flushes. Signed out: the next sign-in flushes.
      if (getUserId() === null || !isOnline()) return;
      void flush();
    }, delay);
  };

  type Attempt = "sent" | "retry" | "hold" | "rejected" | "skipped";
  type AttemptOutcome = { result: Attempt; error?: unknown; value?: unknown; sentAt?: number };

  /** Tail of the requests of each entry: the next request for a key starts when this settles. */
  const lanes = new Map<string, Promise<void>>();
  /** The last request that reached an answer per key, for submits whose payload it carried. */
  const answered = new Map<string, AttemptOutcome & { sentAt: number }>();

  /** Sends one entry. The entry is removed unless a NEWER payload replaced it while the request was running. */
  const send = async (key: string): Promise<AttemptOutcome> => {
    const write = entries.get(key);
    if (!write) return { result: "skipped" };
    const handler = handlers.get(write.kind);
    // No sender yet (its module is not loaded), another user's draft, a refusal waiting for the user, or a text that is being written.
    if (!handler || write.userId !== getUserId() || write.refusal || write.held) return { result: "skipped" };
    if (!payloadOk(write)) {
      // Unreadable (a guard registered after it was loaded): it can never be sent.
      removeEntry(key);
      changed();
      return { result: "skipped" };
    }

    const sentAt = write.updatedAt;
    const isStillSame = () => entries.get(key)?.updatedAt === sentAt;
    inFlight.add(key);
    notify();
    try {
      const value = await handler(write, getContext());
      if (isStillSame()) {
        removeEntry(key);
        changed();
      }
      return { result: "sent", value, sentAt };
    } catch (error) {
      if (isRetryable(error)) {
        const current = entries.get(key);
        if (current && isStillSame()) {
          entries.set(key, { ...current, attempts: current.attempts + 1 });
          changed();
        }
        return { result: "retry", error, sentAt };
      }
      if (isHeld?.(error)) return { result: "hold", error, sentAt };
      if (isStillSame()) {
        const current = entries.get(key);
        const info = keepRefused?.(error) ?? null;
        if (current && info) {
          const at = now();
          const retryAt = info.retryAfterSeconds ? at + info.retryAfterSeconds * 1000 : null;
          entries.set(key, { ...current, refusal: { code: info.code, message: info.message, retryAt, at } });
        } else removeEntry(key);
        changed();
      }
      return { result: "rejected", error, sentAt };
    } finally {
      inFlight.delete(key);
      notify();
    }
  };

  /** `send`, queued behind the request already running for the same entry (one request per key). */
  const attempt = (key: string): Promise<AttemptOutcome> => {
    const previous = lanes.get(key) ?? Promise.resolve();
    const run = previous.then(() => send(key));
    const tail = run.then(
      (outcome) => {
        if (outcome.sentAt !== undefined) answered.set(key, { ...outcome, sentAt: outcome.sentAt });
        if (outcome.result === "retry") scheduleRetry();
        else if (outcome.result === "sent") retryStep = 0;
        restIfIdle();
      },
      () => undefined,
    );
    lanes.set(key, tail);
    void tail.then(() => {
      if (lanes.get(key) === tail) {
        lanes.delete(key);
        answered.delete(key);
      }
    });
    return run;
  };

  const flush = (): Promise<FlushResult> => {
    if (flushing) {
      // The running flush took its list of keys when it started: a write that became sendable since then
      // (e.g. its backoff timer fired just now) is not in it. One more pass picks it up.
      flushAgain = true;
      return flushing;
    }
    flushing = (async () => {
      await hydrate();
      let sent = 0;
      let rejected = 0;
      for (;;) {
        flushAgain = false;
        let stopped: Attempt | null = null;
        // Oldest first, so writes reach the server in the order they were made.
        const keys = [...entries.entries()].sort((a, b) => a[1].updatedAt - b[1].updatedAt).map(([key]) => key);
        for (const key of keys) {
          const write = entries.get(key);
          const outcome = await attempt(key);
          if (outcome.result === "sent") sent += 1;
          else if (outcome.result === "rejected") {
            rejected += 1;
            if (write) onRejected?.(write, outcome.error);
          } else if (outcome.result === "retry" || outcome.result === "hold") {
            stopped = outcome.result;
            break;
          }
        }
        if (!flushAgain) break;
        if (stopped === "hold") {
          // The session that sent it expired. A sign-in since then asked for a flush (it joined this run):
          // that one belongs to the new session, which may send — one more pass. Otherwise wait for a sign-in.
          if (getUserId() === null) break;
          continue;
        }
        if (stopped === "retry") {
          // No answer: the next try belongs to the backoff (re-armed if the timer that asked has fired),
          // never to an immediate loop.
          scheduleRetry();
          break;
        }
      }
      flushAgain = false;
      return { sent, rejected, remaining: entries.size };
    })().finally(() => {
      flushing = null;
    });
    return flushing;
  };

  /** Whose a write is that is made now: while a session that expired is being torn down, its user still owns what the editors flush. */
  const owner = () => getUserId() ?? getOwnerId?.() ?? null;
  /**
   * The stamp of what takes the place of `previous`: strictly increasing per entry, so "still the same payload" checks hold even within one
   * millisecond, and above any removal of the key: a tombstone never takes a draft made after it, clock or not.
   */
  const stampAfter = (key: string, previous: PendingWrite | undefined) => Math.max(now(), previous ? previous.updatedAt + 1 : -Infinity, aboveTombstone(key));

  /** Puts a newer payload under its key, in the place of what was there. */
  const put = (kind: string, id: string, payload: unknown, userId: string, state: Pick<PendingWrite, "held" | "refusal">) => {
    const key = entryKey(kind, id);
    touched.add(key);
    const previous = entries.get(key);
    const unsure = inFlight.has(key) || (previous !== undefined && (previous.unsure === true || previous.attempts > 0 || (!previous.held && !previous.refusal)));
    const updatedAt = stampAfter(key, previous);
    entries.set(key, { kind, id, payload, userId, createdAt: previous?.createdAt ?? updatedAt, updatedAt, attempts: 0, ...(unsure ? { unsure } : {}), ...state });
    changed();
  };

  /** Sends what has just been put under `key`, and says what has come of it. */
  const deliver = async <R>(key: string): Promise<SubmitOutcome<R>> => {
    const mine = entries.get(key)?.updatedAt ?? now();
    let outcome = await attempt(key);
    if (outcome.result === "skipped") {
      // An earlier request of this entry already carried this payload (or a newer one): its answer is ours.
      const carrier = answered.get(key);
      if (carrier && carrier.sentAt >= mine) outcome = carrier;
    }
    if (outcome.result === "sent") return { status: "sent", result: outcome.value as R };
    if (outcome.result === "rejected") return { status: "rejected", error: outcome.error };
    return { status: "queued" };
  };

  return {
    hydrate,
    register<P, R = unknown>(kind: string, handler: PendingWriteHandler<P, C, R>, isPayload?: (payload: unknown) => payload is P) {
      handlers.set(kind, handler as PendingWriteHandler<unknown, C>);
      if (isPayload) {
        payloadGuards.set(kind, isPayload);
        // Entries loaded before the guard existed are checked now.
        let dropped = false;
        for (const [key, write] of entries) {
          if (write.kind !== kind || isPayload(write.payload)) continue;
          removeEntry(key);
          dropped = true;
        }
        if (dropped) changed();
      }
      return () => {
        if (handlers.get(kind) === (handler as PendingWriteHandler<unknown, C>)) handlers.delete(kind);
      };
    },
    async submit<P, R = unknown>(kind: string, id: string, payload: P): Promise<SubmitOutcome<R>> {
      await hydrate();
      const userId = owner();
      if (userId === null) return { status: "rejected", error: new Error("pending-writes: no signed-in user") };
      if (!handlers.has(kind)) return { status: "rejected", error: new Error(`pending-writes: kind "${kind}" is not registered`) };
      put(kind, id, payload, userId, {});
      return deliver<R>(entryKey(kind, id));
    },
    async keep<P>(kind: string, id: string, payload: P, options: { overRefusal?: boolean } = {}): Promise<boolean> {
      await hydrate();
      const userId = owner();
      if (userId === null || !handlers.has(kind)) return false;
      const refusal = options.overRefusal ? entries.get(entryKey(kind, id))?.refusal : undefined;
      put(kind, id, payload, userId, refusal ? { refusal } : { held: true });
      // It may have taken the place of the only one that waited.
      restIfIdle();
      return true;
    },
    async release<R = unknown>(kind: string, id: string): Promise<SubmitOutcome<R> | null> {
      await hydrate();
      const key = entryKey(kind, id);
      const write = entries.get(key);
      if (!write?.held || write.userId !== owner()) return null;
      entries.set(key, { ...finished(write), updatedAt: stampAfter(key, write) });
      changed();
      return deliver<R>(key);
    },
    flush,
    get<P = unknown>(kind: string, id: string) {
      return (entries.get(entryKey(kind, id)) as PendingWrite<P> | undefined) ?? null;
    },
    list(kind) {
      const all = [...entries.values()];
      return kind === undefined ? all : all.filter((write) => write.kind === kind);
    },
    async discard(kind, id) {
      await hydrate();
      const key = entryKey(kind, id);
      touched.add(key);
      if (removeEntry(key)) changed();
    },
    async clear() {
      await hydrate();
      cancelRetry();
      retryStep = 0;
      // The user chose to delete everything unsent — also a stored copy that could not be read.
      const unread = !storedRead;
      storedRead = true;
      if (entries.size === 0 && !unread) return;
      if (unread) {
        // Unknown entries: everything made up to now goes, by the newest stamp known (the device clock is
        // only the fallback for what memory never saw).
        let floor = now();
        for (const write of entries.values()) floor = Math.max(floor, write.updatedAt);
        tombstones.floor = Math.max(tombstones.floor ?? floor, floor);
      }
      for (const key of [...entries.keys()]) removeEntry(key);
      changed();
      await saveChain;
    },
    async dropOtherUsers(userId) {
      await hydrate();
      // A store that is still unread may hold other users' drafts: they are dropped when it is read.
      if (!storedRead) storedKeep = storedKeep === undefined || storedKeep.user === userId ? { user: userId } : { user: null };
      let dropped = false;
      for (const [key, write] of entries) {
        if (write.userId === userId) continue;
        removeEntry(key);
        dropped = true;
      }
      if (dropped) changed();
      await saveChain;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    version: () => changes,
    isSending: (kind, id) => inFlight.has(entryKey(kind, id)),
  };
}
