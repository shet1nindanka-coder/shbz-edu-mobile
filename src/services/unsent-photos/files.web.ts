// The pictures of the shots that have not been sent (web): a `blob:` address dies with the page, so the bytes go into IndexedDB.
import type { UnsentPhotoFiles } from './types';

const DATABASE = 'shbz-unsent-photos';
const STORE = 'photos';

let opened: Promise<IDBDatabase | null> | null = null;

function database(): Promise<IDBDatabase | null> {
  opened ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      // A private window, or no database at all.
      resolve(null);
    }
  });
  return opened;
}

/** Runs one request in a transaction of its own; null when it fails. */
async function run<T>(mode: IDBTransactionMode, make: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const db = await database();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const request = make(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export const unsentPhotoFiles: UnsentPhotoFiles = {
  async keep(key, uri) {
    try {
      const blob = await (await fetch(uri)).blob();
      await run('readwrite', (store) => store.put(blob, key));
    } catch {
      // The address is dead: there is nothing to keep.
    }
  },
  async open(key) {
    const blob = await run<unknown>('readonly', (store) => store.get(key));
    return blob instanceof Blob && blob.size > 0 ? URL.createObjectURL(blob) : null;
  },
  async drop(keys) {
    for (const key of keys) await run('readwrite', (store) => store.delete(key));
  },
  async sweep(keys) {
    const kept = new Set<unknown>(keys);
    const all = await run('readonly', (store) => store.getAllKeys());
    for (const key of all ?? []) if (!kept.has(key)) await run('readwrite', (store) => store.delete(key));
  },
};
