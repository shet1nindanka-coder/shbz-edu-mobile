// The pictures of the shots that have not been sent (native). The picker leaves them in the cache, which the system empties when it
// likes: a copy goes into the document folder at once. The absolute path of that folder changes with an update of the app, so only
// the key is remembered (`store.ts`), never the address.
import { Directory, File, Paths } from 'expo-file-system';

import { safeFileId } from '@/services/files/file-names';

import type { UnsentPhotoFiles } from './types';

const DIRECTORY = 'unsent-photos';

const directory = () => new Directory(Paths.document, DIRECTORY);
const fileOf = (key: string) => new File(directory(), `${safeFileId(key)}.jpg`);

export const unsentPhotoFiles: UnsentPhotoFiles = {
  async keep(key, uri) {
    try {
      const folder = directory();
      if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
      const target = fileOf(key);
      // The cropped shot takes the place of the whole one; until it is there, the whole one is.
      if (target.uri !== uri) await new File(uri).copy(target, { overwrite: true });
    } catch {
      // No room, or the shot is gone: it lives as long as the page does, as it always did.
    }
  },
  async open(key) {
    try {
      const file = fileOf(key);
      return file.exists && file.size > 0 ? file.uri : null;
    } catch {
      return null;
    }
  },
  async drop(keys) {
    for (const key of keys) {
      try {
        const file = fileOf(key);
        if (file.exists) file.delete();
      } catch {
        // Nothing there.
      }
    }
  },
  async sweep(keys) {
    try {
      const folder = directory();
      if (!folder.exists) return;
      const kept = new Set(keys.map((key) => fileOf(key).name));
      for (const entry of folder.list()) if (!kept.has(entry.name)) entry.delete();
    } catch {
      // Tried again at the next start.
    }
  },
};
