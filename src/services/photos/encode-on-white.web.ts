// Web: the photo drawn over white and written as a JPEG (94 R20), exactly as the site's board does it — the
// manipulator's canvas is filled white (`extent` with a background) and the image drawn on top.
import { ImageManipulator, SaveFormat, type ImageRef } from 'expo-image-manipulator';

import { PHOTO_FLATTEN_BACKGROUND } from './photo-rules';

/** `image` over white as a JPEG of `quality` (0 – 1); resolves to its URI (a blob URL on web). */
export async function encodeOnWhite(image: ImageRef, quality: number): Promise<string> {
  const context = ImageManipulator.manipulate(image).extent({
    backgroundColor: PHOTO_FLATTEN_BACKGROUND,
    width: image.width,
    height: image.height,
  });
  const flattened = await context.renderAsync();
  try {
    const saved = await flattened.saveAsync({ format: SaveFormat.JPEG, compress: quality });
    return saved.uri;
  } finally {
    flattened.release();
    context.release();
  }
}
