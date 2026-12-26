/**
 * The shots a student has taken and the server has not got yet: of a homework, of a number of a lesson. A shot taken with the
 * camera is nowhere else, not even in the gallery; they used to live in the state of the page, and a look at «обзор» or a killed app
 * took them away without a word (test people, round 5).
 *
 * WHAT IS KEPT. The picture is copied and its line written down the moment it is taken, BEFORE the crop window: whoever closes the
 * app there finds the whole photo. The pictures lie in `files`, the index in the storage of the app, for one owner — the user who
 * took them. Another account on this device drops them; a session that has only expired keeps them.
 *
 *   (none) ──add──▶ CROPPING ──settle(file)──▶ WAITING ──sent──▶ SENDING ──taken by the server──▶ (none)
 *                       └────settle(null)────▶ (none)     ▲          │ ──no answer────────────────▶ WAITING, tried
 *                                                         └──restart─┤ ──refused──────────────────▶ FAILED
 *   any but SENDING ──remove (✕, handed in, the homework or the lesson is gone)──▶ (none)
 *   After a restart everything is WAITING: a window is closed, a request is over, a wait of the server has passed.
 *
 * Nothing here is ever sent by itself (96 R38): `sender.ts` sends when the student presses.
 *
 * No React, no RN: storage and files are injected. Every change makes new objects, so a snapshot handed to a component stays as it was
 * (the React Compiler rule of CLAUDE.md). Tests: tests/unsent-photos.test.ts.
 */
import type { PhotoUpload } from '@/api/types';

import type { KeyValueStorage } from '../preferences';
import { NOTHING_UNSENT, type UnsentPhoto, type UnsentPhotoFiles, type UnsentPlace, type UnsentSnapshot, type UnsentStatus } from './types';

export const UNSENT_PHOTOS_STORAGE_KEY = 'shbz-unsent-photos';

/** A shot as the store has it: what a page draws, and what tells whether the server has it already. */
export type UnsentEntry = UnsentPhoto & {
  /**
   * Set when it is sent. A homework: the ids of the photos that were attached then, a photo of the same name beside them is this one.
   * A lesson: the hand-in the number had, `[]` — none. null — not known, and nothing is concluded.
   */
  before: readonly string[] | null;
  /** The address is that of the kept copy: it goes with the sweep of the next start, not under the eyes of the student. */
  kept: boolean;
};

type Shelf = Omit<UnsentSnapshot, 'photos'> & { place: UnsentPlace; photos: readonly UnsentEntry[] };
type Row = { key: string; place: UnsentPlace; name: string; mimeType: PhotoUpload['mimeType']; size: number; tried: boolean; before: readonly string[] | null };

type Session = { n: number; userId: string | null; shelves: ReadonlyMap<string, Shelf>; /** What the last run has left has been read: the index is not written before. */ ready: Promise<void> };

const nobody = (n: number): Session => ({ n, userId: null, shelves: new Map(), ready: Promise.resolve() });

export function placeKey(place: UnsentPlace): string {
  return `${place.kind}:${place.id}`;
}

function isPlace(value: unknown): value is UnsentPlace {
  if (typeof value !== 'object' || value === null) return false;
  const { kind, id, lessonId } = value as Record<string, unknown>;
  return typeof id === 'string' && (kind === 'homework' || (kind === 'lesson' && typeof lessonId === 'string'));
}

function isRow(value: unknown): value is Row {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.key === 'string' &&
    isPlace(row.place) &&
    typeof row.name === 'string' &&
    (row.mimeType === 'image/jpeg' || row.mimeType === 'image/png') &&
    typeof row.size === 'number' &&
    typeof row.tried === 'boolean' &&
    (row.before === null || (Array.isArray(row.before) && row.before.every((id) => typeof id === 'string')))
  );
}

/** The stored index; anything malformed is dropped row by row. */
export function parseUnsentIndex(raw: string | null): { userId: string; photos: Row[] } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { userId?: unknown; photos?: unknown } | null;
    if (typeof parsed?.userId !== 'string' || !Array.isArray(parsed.photos)) return null;
    return { userId: parsed.userId, photos: parsed.photos.filter(isRow) };
  } catch {
    return null;
  }
}

function withRestored(shelves: ReadonlyMap<string, Shelf>, found: readonly { row: Row; uri: string }[]): ReadonlyMap<string, Shelf> {
  if (found.length === 0) return shelves;
  const next = new Map<string, Shelf>();
  for (const { row, uri } of found) {
    const id = placeKey(row.place);
    const shelf = next.get(id) ?? { ...NOTHING_UNSENT, place: row.place, photos: [] };
    const photo: UnsentEntry = { key: row.key, file: { uri, name: row.name, mimeType: row.mimeType, size: row.size }, status: 'waiting', tried: row.tried, before: row.before, kept: true };
    next.set(id, { ...shelf, photos: [...shelf.photos, photo] });
  }
  for (const [id, shelf] of shelves) next.set(id, { ...shelf, photos: [...(next.get(id)?.photos ?? []), ...shelf.photos] });
  return next;
}

export type UnsentPhotosStore = {
  /** The user who is signed in: his shots of the last run come back, those of anybody else go. Resolves when they are there. */
  open(userId: string): Promise<void>;
  /** The session has expired: nothing is shown any more, everything stays for the same user. */
  release(): void;
  /** Everything goes, from the disk too: a sign-out that has asked, new demo data. */
  clear(): Promise<void>;
  snapshot(place: UnsentPlace): UnsentSnapshot;
  entries(place: UnsentPlace): readonly UnsentEntry[];
  /** The places that have shots now. */
  places(): UnsentPlace[];
  /** The homeworks with a photo the server has not got, one on its way too: the snapshot of `useUnsentHomeworks`. */
  homeworks(): ReadonlySet<string>;
  /** How many shots there are, whatever becomes of them. */
  count(): number;
  add(place: UnsentPlace, files: readonly PhotoUpload[], status: UnsentStatus): string[];
  /** The crop window is done with it: the photo it gave, null — the student has left it out. Returns its place, if it is still there. */
  settle(key: string, file: PhotoUpload | null): UnsentPlace | null;
  mark(keys: readonly string[], change: Partial<Pick<UnsentEntry, 'status' | 'tried' | 'before'>>): void;
  remove(keys: readonly string[]): void;
  /** The parts of the snapshot beside the photos. */
  note(place: UnsentPlace, change: Partial<Omit<UnsentSnapshot, 'photos'>>): void;
  /** Grows when the owner changes: work begun for one session leaves the next one alone. */
  session(): number;
  subscribe(listener: () => void): () => void;
  /** Resolves when everything known so far is on the disk (tests). */
  saved(): Promise<void>;
};

export function createUnsentPhotosStore(options: { storage: KeyValueStorage; files: UnsentPhotoFiles; now?: () => number }): UnsentPhotosStore {
  const { storage, files } = options;
  const now = options.now ?? Date.now;

  /** What belongs to one user in a row. It outlives its end for as long as a write of it runs: the shot of the last second is his, too. */
  let current: Session = nobody(0);
  let homeworks: ReadonlySet<string> = new Set();
  let disk: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();
  let seq = 0;

  const put = (next: ReadonlyMap<string, Shelf>) => {
    current.shelves = next;
    const waiting = [...next.values()].flatMap(({ place, photos }) => (place.kind === 'homework' && photos.some(({ status }) => status !== 'cropping') ? [place.id] : []));
    if (waiting.length !== homeworks.size || waiting.some((id) => !homeworks.has(id))) homeworks = new Set(waiting);
    // A copy: a listener may unsubscribe while it is being called.
    for (const listener of [...listeners]) listener();
  };

  /** One after another, and always what is true at that moment. */
  const onDisk = (work: () => Promise<unknown>) => {
    disk = disk.then(work).then(noop, noop);
  };
  const save = () => {
    const session = current;
    const { userId } = session;
    if (userId === null) return;
    onDisk(async () => {
      await session.ready;
      const photos = [...session.shelves.values()].flatMap(({ place, photos: rows }) => rows.map(({ key, file, tried, before }): Row => ({ key, place, name: file.name, mimeType: file.mimeType, size: file.size, tried, before })));
      if (photos.length === 0) await storage.removeItem(UNSENT_PHOTOS_STORAGE_KEY);
      else await storage.setItem(UNSENT_PHOTOS_STORAGE_KEY, JSON.stringify({ userId, photos }));
    });
  };

  const shelfOf = (place: UnsentPlace): Shelf => current.shelves.get(placeKey(place)) ?? { ...NOTHING_UNSENT, place, photos: [] };
  /** `lasting: false` — the change is of this run alone, and the disk need not know of it. */
  const withPhotos = (change: (photos: readonly UnsentEntry[]) => readonly UnsentEntry[], lasting = true) => {
    let changed = false;
    const next = new Map(current.shelves);
    for (const [key, shelf] of current.shelves) {
      const photos = change(shelf.photos);
      if (photos === shelf.photos) continue;
      changed = true;
      next.set(key, { ...shelf, photos });
    }
    if (!changed) return;
    put(next);
    if (lasting) save();
  };
  const find = (key: string) => {
    for (const { place, photos } of current.shelves.values()) {
      const photo = photos.find((entry) => entry.key === key);
      if (photo) return { place, photo };
    }
    return null;
  };

  const remove = (keys: readonly string[]) => {
    const gone = keys.flatMap((key) => find(key)?.photo ?? []);
    if (gone.length === 0) return;
    withPhotos((photos) => (photos.some((photo) => gone.includes(photo)) ? photos.filter((photo) => !gone.includes(photo)) : photos));
    // The tile of a photo that has just been attached still shows a kept copy, and the server of a demo build may still read it.
    const free = gone.filter(({ kept }) => !kept).map(({ key }) => key);
    if (free.length > 0) onDisk(() => files.drop(free));
  };

  /** What the last run has left, in front of what has been taken since. */
  const restore = async (session: Session, written: Promise<void>) => {
    await written;
    let raw: string | null;
    try {
      raw = await storage.getItem(UNSENT_PHOTOS_STORAGE_KEY);
    } catch {
      // Not read is not empty: the copies stay for the next start.
      return;
    }
    const stored = parseUnsentIndex(raw);
    const found: { row: Row; uri: string }[] = [];
    if (stored?.userId === session.userId) {
      for (const row of stored?.photos ?? []) {
        const uri = await files.open(row.key);
        if (uri !== null) found.push({ row, uri });
      }
    }
    const shelves = withRestored(session.shelves, found);
    if (session !== current) {
      session.shelves = shelves;
      return;
    }
    if (found.length > 0) put(shelves);
    if (raw !== null && (stored === null || found.length < stored.photos.length)) save();
    // Copies nobody asks for: sent ones, those of another account, a line that was never written.
    onDisk(() => (session === current ? files.sweep([...session.shelves.values()].flatMap(({ photos }) => photos.map(({ key }) => key))) : Promise.resolve()));
  };

  const leave = () => {
    const had = current.shelves.size > 0;
    current = nobody(current.n + 1);
    if (had) put(new Map());
  };

  return {
    open(next) {
      if (next === current.userId) return current.ready;
      leave();
      current.userId = next;
      current.ready = restore(current, disk);
      return current.ready;
    },
    release: leave,
    async clear() {
      const { userId } = current;
      leave();
      current.userId = userId;
      onDisk(async () => {
        await storage.removeItem(UNSENT_PHOTOS_STORAGE_KEY);
        await files.sweep([]);
      });
      await disk;
    },
    snapshot: (place) => current.shelves.get(placeKey(place)) ?? NOTHING_UNSENT,
    entries: (place) => shelfOf(place).photos,
    places: () => [...current.shelves.values()].flatMap(({ place, photos }) => (photos.length > 0 ? [place] : [])),
    homeworks: () => homeworks,
    count: () => [...current.shelves.values()].reduce((sum, { photos }) => sum + photos.length, 0),
    add(place, taken, status) {
      // Nobody is signed in: the pages are leaving, and there is nobody to keep it for.
      if (taken.length === 0 || current.userId === null) return [];
      const stamp = now().toString(36);
      const added = taken.map((file): UnsentEntry => ({ key: `shot-${stamp}-${(seq += 1)}`, file, status, tried: false, before: null, kept: false }));
      const shelf = shelfOf(place);
      put(new Map(current.shelves).set(placeKey(place), { ...shelf, photos: [...shelf.photos, ...added] }));
      for (const { key, file } of added) onDisk(() => files.keep(key, file.uri));
      save();
      return added.map(({ key }) => key);
    },
    settle(key, file) {
      const known = find(key);
      if (!known) return null;
      if (file === null) {
        remove([key]);
        return null;
      }
      if (file.uri !== known.photo.file.uri) onDisk(() => files.keep(key, file.uri));
      withPhotos((photos) => (photos.includes(known.photo) ? photos.map((photo) => (photo === known.photo ? { ...photo, file, status: 'waiting', kept: false } : photo)) : photos));
      return known.place;
    },
    mark(keys, change) {
      withPhotos(
        (photos) => (photos.some(({ key }) => keys.includes(key)) ? photos.map((photo) => (keys.includes(photo.key) ? { ...photo, ...change } : photo)) : photos),
        change.tried !== undefined || change.before !== undefined,
      );
    },
    remove,
    note(place, change) {
      if (current.userId === null) return;
      put(new Map(current.shelves).set(placeKey(place), { ...shelfOf(place), ...change }));
    },
    session: () => current.n,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    async saved() {
      await current.ready;
      await disk;
    },
  };
}

function noop(): void {}
