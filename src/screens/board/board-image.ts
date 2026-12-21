// Pictures for the lesson whiteboard (93-sync-whiteboard §3.8.9): the natural size of a picked photo (the
// picker already prepared it: ≤ 1600 px, JPEG 0.85 over white, 94 R20) and the same preparation for a
// condition's picture file (`FileService.download` → re-encode → the photo path), where the site's
// `prepareBoardImage` draws the file on a white canvas.
import { ImageManipulator } from 'expo-image-manipulator';
import { Image } from 'react-native';

import type { PhotoUpload } from '@/api';
import { WHITEBOARD_IMAGE_MAX_SIDE } from '@/domain/whiteboard';
import { readLocalFileBytes } from '@/services/files';
import { encodeOnWhite, planPhotoResize } from '@/services/photos';

/** The board's JPEG quality (the site's `canvas.toBlob(…, "image/jpeg", 0.85)`). */
export const BOARD_IMAGE_QUALITY = 0.85;

/** The natural size of a local picture; rejects when it cannot be read. */
export function imageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => (width > 0 && height > 0 ? resolve({ width, height }) : reject(new Error('Empty image'))),
      (error) => reject(error instanceof Error ? error : new Error('Unreadable image')),
    );
  });
}

/** A local picture file → the board's upload: at most 1600 px, drawn over white, JPEG 0.85. */
export async function prepareBoardImage(uri: string): Promise<{ file: PhotoUpload; width: number; height: number }> {
  const natural = await imageSize(uri);
  const context = ImageManipulator.manipulate(uri);
  const resize = planPhotoResize(natural.width, natural.height, WHITEBOARD_IMAGE_MAX_SIDE);
  if (resize) context.resize(resize);
  const image = await context.renderAsync();
  try {
    const encoded = await encodeOnWhite(image, BOARD_IMAGE_QUALITY);
    const bytes = await readLocalFileBytes(encoded);
    return {
      file: { uri: encoded, name: 'board.jpg', mimeType: 'image/jpeg', size: bytes?.length ?? 1 },
      width: image.width,
      height: image.height,
    };
  } finally {
    image.release();
    context.release();
  }
}
