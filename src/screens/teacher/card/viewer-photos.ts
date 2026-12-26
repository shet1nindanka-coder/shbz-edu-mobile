import type { HomeworkPhotoRef } from '@/api/types';
import type { ViewerFile } from '@/components/files';
import { getFileExtension, getMimeTypeFromExtension } from '@/domain/files';

/** A check snapshot photo has no stored MIME type; the name's extension tells PNG from JPEG. */
function photoMimeType(originalName: string): string {
  const mime = getMimeTypeFromExtension(getFileExtension(originalName));
  return mime.startsWith('image/') ? mime : 'image/jpeg';
}

/** The solution photos of a homework as the file viewer takes them. */
export function viewerPhotos(photos: readonly HomeworkPhotoRef[]): ViewerFile[] {
  return photos.map(({ fileId, originalName }) => ({ id: fileId, originalName, mimeType: photoMimeType(originalName) }));
}
