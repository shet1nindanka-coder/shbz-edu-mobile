// Photo re-encoding options of the pickers (94 R20): the board's 1600 / 0.85 / on white, the defaults kept.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { photoGridPositions } from '../src/components/files/photo-label';
import { preparedPick } from '../src/services/photos/pick-result';
import { PHOTO_JPEG_QUALITY, PHOTO_MAX_SIDE, planPhotoResize, resolvePhotoEncoding } from '../src/services/photos/photo-rules';

describe('photo encoding options', () => {
  it('defaults are unchanged: 2560, 0.88, no flattening', () => {
    assert.deepEqual(resolvePhotoEncoding({}), { maxSide: 2560, jpegQuality: 0.88, flattenOnWhite: false });
    assert.equal(PHOTO_MAX_SIDE, 2560);
    assert.equal(PHOTO_JPEG_QUALITY, 0.88);
  });

  it('the board asks for 1600, 0.85 and white', () => {
    assert.deepEqual(resolvePhotoEncoding({ maxSide: 1600, jpegQuality: 0.85, flattenOnWhite: true }), {
      maxSide: 1600,
      jpegQuality: 0.85,
      flattenOnWhite: true,
    });
  });

  it('unusable values fall back to the defaults', () => {
    assert.deepEqual(resolvePhotoEncoding({ maxSide: 0, jpegQuality: 1.5 }), { maxSide: 2560, jpegQuality: 0.88, flattenOnWhite: false });
    assert.deepEqual(resolvePhotoEncoding({ maxSide: Number.NaN, jpegQuality: 0 }), { maxSide: 2560, jpegQuality: 0.88, flattenOnWhite: false });
    assert.equal(resolvePhotoEncoding({ maxSide: 1599.6 }).maxSide, 1600);
  });

  it('the resize follows the chosen side', () => {
    assert.deepEqual(planPhotoResize(4000, 3000, 1600), { width: 1600 });
    assert.deepEqual(planPhotoResize(3000, 4000, 1600), { height: 1600 });
    assert.equal(planPhotoResize(1200, 900, 1600), null);
  });
});

describe('a pick with photos the device cannot open (95-sync-student §2.2)', () => {
  it('goes on without them and names them', () => {
    assert.deepEqual(preparedPick(['a', 'b'], [], 'ru'), { status: 'picked', files: ['a', 'b'] });
    assert.deepEqual(preparedPick(['a'], ['IMG_1.HEIC'], 'ru'), { status: 'picked', files: ['a'], unreadable: ['IMG_1.HEIC'] });
  });

  it('with nothing left is refused in words', () => {
    assert.deepEqual(preparedPick([], ['IMG_1.HEIC', 'IMG_2.HEIC'], 'ru'), {
      status: 'invalid',
      message: 'Не удалось открыть: IMG_1.HEIC, IMG_2.HEIC. Сохрани файл как JPG и прикрепи снова.',
    });
    assert.deepEqual(preparedPick([], [], 'ru'), { status: 'picked', files: [] });
  });
});

describe('the photo grid', () => {
  it('a photo that waits on the phone is one of the set, one on its way is not yet', () => {
    const tiles = [{}, { failed: true }, { waiting: true }, { uploading: true }];
    assert.deepEqual(photoGridPositions(tiles), [
      { index: 0, total: 3 },
      { index: 1, total: 3 },
      { index: 2, total: 3 },
      undefined,
    ]);
  });
});

describe('no place, no phone model', () => {
  // A solution photo must not say where the student lives (the site cuts EXIF out of what it stores). The picker is not
  // asked for it, and the re-encoded JPEG is written from the decoded picture.
  it('neither the camera nor the gallery is asked for EXIF', () => {
    const source = readFileSync(new URL('../src/services/photos/photo-picker.ts', import.meta.url), 'utf8');
    const calls = source.match(/ImagePicker\.launch\w+Async\(\{[\s\S]*?\}\)/g) ?? [];
    assert.equal(calls.length, 2);
    for (const call of calls) assert.match(call, /exif: false/);
  });
});
