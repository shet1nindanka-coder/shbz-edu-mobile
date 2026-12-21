// Pure parts of the photo crop (93-sync-student §3.8 S8): the queue that shows the picked photos one at a
// time (the site's `usePhotoCropQueue`, components/photo-crop-dialog.tsx) and the hit test that tells which
// handle of the frame a finger took. No React Native import: unit-tested (tests/photo-crop-queue.test.ts).
import { cropQueuePlan, type CropHandle, type CropRect } from '@/domain/photo-crop';

/** Touch zone of a corner and of an edge of the frame, pt: Apple's minimum for a finger (the site's `HIT`). */
export const CROP_HIT = 44;

/** Space between the photo and the edges of the stage: the frame's corners stay under a finger (`STAGE_PADDING`). */
export const CROP_STAGE_PADDING = 24;

/** A file of the queue: what `cropQueuePlan` reads (the name and the MIME type). */
export type CropQueueFile = { name: string; mimeType: string };

/** One batch of picked files on its way through the crop window. */
export type CropJob<T> = {
  entries: readonly { file: T; crop: boolean }[];
  /** The entry being decided. */
  index: number;
  /** What is kept so far, in the original order. */
  results: T[];
};

/** The photo the window shows now: «Фото {position} из {total}» among those that get the window. */
export type CropStep<T> = { file: T; position: number; total: number; key: number };

/**
 * A job for `files`, or null when none of them gets the window (PDFs, unsupported files and photos beyond
 * the free `room` pass as they are) — then the caller keeps `files` unchanged.
 */
export function planCropJob<T extends CropQueueFile>(files: readonly T[], room: number): CropJob<T> | null {
  const plan = cropQueuePlan(
    files.map((file) => ({ name: file.name, type: file.mimeType })),
    room,
  );
  if (!plan.some(Boolean)) return null;
  return { entries: files.map((file, index) => ({ file, crop: plan[index] })), index: 0, results: [] };
}

/**
 * Moves the job past the files that skip the window (they are kept as they are) and returns the next photo
 * to show, or null when the job is over and `job.results` is complete.
 */
export function nextCropStep<T>(job: CropJob<T>): CropStep<T> | null {
  while (job.index < job.entries.length && !job.entries[job.index].crop) {
    job.results.push(job.entries[job.index].file);
    job.index += 1;
  }
  if (job.index >= job.entries.length) return null;
  const cropIndexes = job.entries.flatMap((entry, index) => (entry.crop ? [index] : []));
  return {
    file: job.entries[job.index].file,
    position: cropIndexes.indexOf(job.index) + 1,
    total: cropIndexes.length,
    key: job.index,
  };
}

/** Settles the shown photo: the cropped or original file is kept, `null` (the student's ✕) drops it. */
export function settleCropStep<T>(job: CropJob<T>, result: T | null): void {
  if (result) job.results.push(result);
  job.index += 1;
}

/**
 * Which handle a touch at `point` takes (both in the photo's coordinates): a corner within half of `hit` of
 * a vertex first (the nearest one when the frame is small), then an edge — a strip of `hit` along the side,
 * between the corners — then the inside of the frame, which moves it whole. Outside all of them: null.
 */
export function cropHandleAt(point: { x: number; y: number }, frame: CropRect, hit: number = CROP_HIT): CropHandle | null {
  const half = hit / 2;
  const left = frame.x;
  const top = frame.y;
  const right = frame.x + frame.width;
  const bottom = frame.y + frame.height;

  const corners: [CropHandle, number, number][] = [
    ['nw', left, top],
    ['ne', right, top],
    ['se', right, bottom],
    ['sw', left, bottom],
  ];
  let corner: CropHandle | null = null;
  let cornerDistance = Number.POSITIVE_INFINITY;
  for (const [handle, x, y] of corners) {
    if (Math.abs(point.x - x) > half || Math.abs(point.y - y) > half) continue;
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance < cornerDistance) {
      corner = handle;
      cornerDistance = distance;
    }
  }
  if (corner) return corner;

  const alongX = point.x >= left + half && point.x <= right - half;
  const alongY = point.y >= top + half && point.y <= bottom - half;
  const edges: [CropHandle, number][] = [];
  if (alongX && Math.abs(point.y - top) <= half) edges.push(['n', Math.abs(point.y - top)]);
  if (alongX && Math.abs(point.y - bottom) <= half) edges.push(['s', Math.abs(point.y - bottom)]);
  if (alongY && Math.abs(point.x - left) <= half) edges.push(['w', Math.abs(point.x - left)]);
  if (alongY && Math.abs(point.x - right) <= half) edges.push(['e', Math.abs(point.x - right)]);
  if (edges.length > 0) return edges.reduce((best, edge) => (edge[1] < best[1] ? edge : best))[0];

  if (point.x >= left && point.x <= right && point.y >= top && point.y <= bottom) return 'move';
  return null;
}
