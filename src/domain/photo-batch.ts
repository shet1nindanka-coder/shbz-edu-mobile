/**
 * The requests in which the photos of a homework go to the server (95-sync-student §2.2, §3.5), and what an answer says about each
 * of them. A shot taken with the camera is nowhere else — not even in the phone's gallery — so it is forgotten only when the server
 * has answered for it (`@/services/unsent-photos`). No React: tests/domain-photo-batch.test.ts.
 */
import { LESSON_SUBMISSION_MAX_TOTAL_BYTES } from "@/domain/lesson-live";
import { splitBySize } from "@/domain/solution-photo-format";

export type BatchPhoto = {
  key: string;
  /** `PhotoUpload` of the API. */
  file: { uri: string; name: string; size: number };
  /** Sent once before and the answer was lost, perhaps: the server may have it already, and that is no news to the student. */
  tried?: boolean;
};

/**
 * The requests a batch goes in, in order: at most 15 MB each. A photo heavier than that by itself is a part of its own
 * (`isTooHeavy`) and is not sent at all.
 */
export function batchParts<T extends BatchPhoto>(photos: readonly T[]): T[][] {
  return splitBySize([...photos], LESSON_SUBMISSION_MAX_TOTAL_BYTES);
}

/** How many photos of a request the server has passed over without a word: their files are attached to the homework already. */
export function alreadyAttached(part: readonly BatchPhoto[], answer: { photos: readonly unknown[]; rejected: readonly unknown[] }): number {
  if (part.some((photo) => photo.tried)) return 0;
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

/**
 * The shots that were sent, whose answer was lost, and that the homework has after all: a photo of the same name that was not among
 * the attached ones when the shot was sent (`before`). `before: null` — what was attached then is not known, and nothing is said.
 */
export function arrivedShots<T extends BatchPhoto & { before: readonly string[] | null }>(
  sent: readonly T[],
  attached: readonly { id: string; fileId: string; originalName: string }[],
): { photo: T; fileId: string }[] {
  const taken = new Set<string>();
  return sent.flatMap((photo) => {
    if (photo.before === null) return [];
    const before = photo.before;
    const own = attached.find((entry) => entry.originalName === photo.file.name && !before.includes(entry.id) && !taken.has(entry.id));
    if (!own) return [];
    taken.add(own.id);
    return [{ photo, fileId: own.fileId }];
  });
}

export function partBytes(part: readonly { file: { size: number } }[]): number {
  return part.reduce((sum, photo) => sum + photo.file.size, 0);
}

export function isTooHeavy(part: readonly BatchPhoto[]): boolean {
  return partBytes(part) > LESSON_SUBMISSION_MAX_TOTAL_BYTES;
}
