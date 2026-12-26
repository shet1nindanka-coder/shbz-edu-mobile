/**
 * The photos of a homework on their way to the server (95-sync-student §2.2, §3.5): what is being sent and what was not
 * sent. A shot taken with the camera is nowhere else — not even in the phone's gallery — so a photo leaves this list only
 * when the server has answered for it, or when the student takes it off. No React: tests/student-photo-batch.test.ts.
 */
import { hasErrorCode } from '@/api/errors';
import type { PhotoUpload } from '@/api/types';
import { LESSON_SUBMISSION_MAX_TOTAL_BYTES } from '@/domain/lesson-live';
import { splitBySize } from '@/domain/solution-photo-format';

export type BatchPhoto = {
  key: string;
  file: PhotoUpload;
  status: 'sending' | 'failed';
  /** Sent once before and the answer was lost, perhaps: the server may have it already, and that is no news to the student. */
  again?: boolean;
};

export type PhotoBatchEvent =
  | { type: 'added'; photos: { key: string; file: PhotoUpload }[] }
  /** Attached, refused for good or there already: they leave the list. */
  | { type: 'partSent'; keys: string[] }
  | { type: 'partFailed'; keys: string[] }
  /** Every photo that was not sent goes again. */
  | { type: 'retried' }
  /** The student takes a photo that was not sent off the page. */
  | { type: 'removed'; key: string };

export function photoBatchReducer(state: BatchPhoto[], event: PhotoBatchEvent): BatchPhoto[] {
  switch (event.type) {
    case 'added':
      return [...state, ...event.photos.map(({ key, file }): BatchPhoto => ({ key, file, status: 'sending' }))];
    case 'partSent':
      return state.filter((photo) => !event.keys.includes(photo.key));
    case 'partFailed':
      return state.map((photo) => (event.keys.includes(photo.key) ? { ...photo, status: 'failed' } : photo));
    case 'retried':
      return state.map((photo) => (photo.status === 'failed' ? { ...photo, status: 'sending', again: true } : photo));
    case 'removed':
      // A photo being sent cannot be taken back: the server may have it already.
      return state.filter((photo) => photo.key !== event.key || photo.status !== 'failed');
  }
}

/**
 * The requests a batch goes in, in order: at most 15 MB each. A photo heavier than that by itself is a part of its own
 * (`isTooHeavy`) and is not sent at all.
 */
export function batchParts(photos: readonly BatchPhoto[]): BatchPhoto[][] {
  return splitBySize([...photos], LESSON_SUBMISSION_MAX_TOTAL_BYTES);
}

/** How many photos of a request the server has passed over without a word: their files are attached to the homework already. */
export function alreadyAttached(part: readonly BatchPhoto[], answer: { photos: readonly unknown[]; rejected: readonly unknown[] }): number {
  if (part.some((photo) => photo.again)) return 0;
  return Math.max(0, part.length - answer.photos.length - answer.rejected.length);
}

/** An attached photo of this visit: the shot itself, still on the device, and the key of its tile while it was on its way. */
export type LocalShot = { key: string; uri: string };

/**
 * Which shot of a request became which photo of the server, by `fileId`: the tile goes on with the same picture, or it went grey until
 * the thumbnail had come. They answer in the order they were sent; when some were left out, only a name that is there once is sure.
 */
export function localShots(part: readonly BatchPhoto[], attached: readonly { fileId: string; originalName: string }[]): Record<string, LocalShot> {
  const alone = (name: string) => part.filter((photo) => photo.file.name === name).length === 1;
  return Object.fromEntries(
    attached.flatMap(({ fileId, originalName }, index) => {
      const shot = attached.length === part.length ? part[index] : alone(originalName) ? part.find((photo) => photo.file.name === originalName) : undefined;
      return shot ? [[fileId, { key: shot.key, uri: shot.file.uri }]] : [];
    }),
  );
}

export function partBytes(part: readonly { file: { size: number } }[]): number {
  return part.reduce((sum, photo) => sum + photo.file.size, 0);
}

export function isTooHeavy(part: readonly BatchPhoto[]): boolean {
  return partBytes(part) > LESSON_SUBMISSION_MAX_TOTAL_BYTES;
}

/**
 * The server refused the files of one request, so the next request still has a chance. After any other failure — no
 * answer, a limit, a busy server, no room — the rest of the batch is not sent: it would fail the same way.
 */
export function isFileRefusal(failure: unknown): boolean {
  return hasErrorCode(failure, 'uploadRejected', 'uploadUnsupportedType', 'uploadBadName', 'uploadTooLarge');
}
