// A file the API answered with (`DownloadedFile`), as a local file the share sheet can take (native). The mock
// answers a generated file with a `data:` URI — it cannot write bytes — so its content is written into the app
// cache here: a text (`exportJournal`) or base64 bytes (the Excel file of the statistics). A `file://` URI (the
// HTTP client saves the server's bytes itself) is returned unchanged. Metro picks `downloaded-file.web.ts` on web.
import { File } from 'expo-file-system';

import type { DownloadedFile } from '@/api/types';

import { parseDataUri } from './data-uri';
import { exportsDirectory } from './file-cache';

/** The local URI to hand to `shareFile`. The next file of the same name replaces this one; a sign-out removes them all. */
export async function downloadedFileUri(file: DownloadedFile): Promise<string> {
  const data = parseDataUri(file.uri);
  if (data === null) return file.uri;
  const directory = exportsDirectory();
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  const target = new File(directory, file.fileName);
  target.create({ overwrite: true });
  if (data.encoding === 'base64') await target.write(data.content, { encoding: 'base64' });
  else await target.write(data.content);
  return target.uri;
}
