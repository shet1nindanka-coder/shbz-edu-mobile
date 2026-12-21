// Native: a photo drawn over white and written as a JPEG (94 R20 — the board's `canvas.toBlob(…, "image/jpeg",
// 0.85)` after filling the canvas white). The image manipulator has no fill on iOS / Android (its `extent` is
// web-only), and a JPEG of a transparent PNG turns the transparent part black, so the resized image goes out as
// a PNG (alpha kept) and Skia — in Expo Go — composes it over white on a CPU surface and encodes the JPEG.
// `encode-on-white.web.ts` does the same with the manipulator's canvas.
import { ImageFormat, Skia } from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import { SaveFormat, type ImageRef } from 'expo-image-manipulator';

import { PHOTO_EXTENSION, PHOTO_FLATTEN_BACKGROUND } from './photo-rules';

let sequence = 0;

/** `image` over white as a JPEG of `quality` (0 – 1); resolves to the file's URI. Throws when it cannot. */
export async function encodeOnWhite(image: ImageRef, quality: number): Promise<string> {
  const png = await image.saveAsync({ format: SaveFormat.PNG });
  const encoded = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(png.uri));
  if (!encoded) throw new Error('The photo could not be decoded');
  const surface = Skia.Surface.Make(encoded.width(), encoded.height());
  if (!surface) throw new Error('No surface for the photo');
  const canvas = surface.getCanvas();
  canvas.clear(Skia.Color(PHOTO_FLATTEN_BACKGROUND));
  canvas.drawImage(encoded, 0, 0);
  surface.flush();
  const bytes = surface.makeImageSnapshot().encodeToBytes(ImageFormat.JPEG, Math.round(quality * 100));
  if (bytes.length === 0) throw new Error('The photo could not be encoded');
  sequence += 1;
  const file = new File(Paths.cache, `photo-on-white-${Date.now()}-${sequence}${PHOTO_EXTENSION}`);
  await file.write(bytes);
  // The PNG was only a step: the JPEG is what gets uploaded.
  try {
    new File(png.uri).delete();
  } catch {
    // A leftover in the cache directory is harmless; the OS clears it.
  }
  return file.uri;
}
