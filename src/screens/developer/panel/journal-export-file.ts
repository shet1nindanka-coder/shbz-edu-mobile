// The journal export as a file the share sheet can take (native). The mock answers `exportJournal` with a
// `data:` URI (it cannot write bytes — 91-sync-developer C8 SPEC-GAP); the share sheet needs a file, so the
// text is written into the app cache here. A `file://` URI (the HTTP client) is returned unchanged.
// SHARED-NEED: a text-document save in `src/services/files` (or the mock's documents) would make this go.
// Metro picks `journal-export-file.web.ts` on web, where a `data:` URI is a valid download link.
import { Directory, File, Paths } from 'expo-file-system';

import type { DownloadedFile } from '@/api/types';

const DIRECTORY = 'shbz-journal-export';

/** The local URI to share: the downloaded file, or the `data:` text written into the cache. */
export async function journalExportUri(file: DownloadedFile): Promise<string> {
  if (!file.uri.startsWith('data:')) return file.uri;
  const comma = file.uri.indexOf(',');
  const text = decodeURIComponent(file.uri.slice(comma + 1));
  const directory = new Directory(Paths.cache, DIRECTORY);
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  const target = new File(directory, file.fileName);
  target.create({ overwrite: true });
  await target.write(text);
  return target.uri;
}
