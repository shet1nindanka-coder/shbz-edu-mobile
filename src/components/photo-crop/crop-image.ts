// Reading a photo's size and writing the cropped JPEG (93-sync-student §3.8 S8 «Output»). expo-image-manipulator
// has a canvas implementation on web, and `Image.getSize` works on both, so this runs unchanged there.
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Image } from 'react-native';

import type { PhotoUpload } from '@/api/types';
import { cropOutputSize, cropSourceRect, rotatedSize, type CropRect, type CropSize, type QuarterTurn } from '@/domain/photo-crop';
import { normalisedPhotoName, PHOTO_JPEG_QUALITY, PHOTO_MAX_SIDE, PHOTO_MIME_TYPE } from '@/services/photos';
import { getLocalFileSize } from '@/services/photos/file-size';

/**
 * Pixel size of the photo at `uri`, or null when it cannot be decoded (then the photo goes on uncropped, as
 * the site sends a HEIC that Chrome cannot draw).
 */
export function readPhotoSize(uri: string): Promise<CropSize | null> {
  return new Promise((resolve) => {
    try {
      Image.getSize(
        uri,
        (width, height) => resolve(width > 0 && height > 0 ? { width, height } : null),
        () => resolve(null),
      );
    } catch {
      resolve(null);
    }
  });
}

/**
 * The part of `photo` inside `crop` (fractions of the turned photo), turned by `rotation`: a JPEG of at most
 * `PHOTO_MAX_SIDE` px at `PHOTO_JPEG_QUALITY`, as the picker writes them. Rejects when the device cannot
 * draw it; the caller then keeps the original (the site's `catch` → `finish(file)`).
 */
export async function cropPhoto(photo: PhotoUpload, natural: CropSize, crop: CropRect, rotation: QuarterTurn): Promise<PhotoUpload> {
  const source = cropSourceRect(crop, natural, rotation);
  const output = cropOutputSize(source, rotation, PHOTO_MAX_SIDE);
  if (output.width === 0) throw new Error('Empty crop.');
  const context = ImageManipulator.manipulate(photo.uri);
  context.crop({ originX: source.x, originY: source.y, width: source.width, height: source.height });
  if (rotation !== 0) context.rotate(rotation);
  const turned = rotatedSize({ width: source.width, height: source.height }, rotation);
  if (output.width !== turned.width || output.height !== turned.height) context.resize({ width: output.width, height: output.height });
  const image = await context.renderAsync();
  try {
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: PHOTO_JPEG_QUALITY });
    return {
      uri: saved.uri,
      name: normalisedPhotoName(photo.name, Date.now(), 0),
      mimeType: PHOTO_MIME_TYPE,
      size: await getLocalFileSize(saved.uri),
    };
  } finally {
    // Shared native objects hold the decoded bitmap; free them as soon as the file is written.
    image.release();
    context.release();
  }
}
