// Web variant: a `data:` URI (the mock) or a blob / http URL is a valid download link as it is.
import type { DownloadedFile } from '@/api/types';

export async function downloadedFileUri(file: DownloadedFile): Promise<string> {
  return file.uri;
}
