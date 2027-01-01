import type { PhotoUpload } from '@/api/types';
import type { LocalShot } from '@/domain/photo-batch';

/** What a shot was taken for: a homework (its photos are of the whole of it), or one number of a lesson. */
export type UnsentPlace = { kind: 'homework'; id: string } | { kind: 'lesson'; /** The item of the lesson. */ id: string; lessonId: string };

export type UnsentStatus =
  /** The crop window is open over it. */
  | 'cropping'
  /** Kept on the phone: not sent yet, or no answer has come. The next press of the student sends it. */
  | 'waiting'
  | 'sending'
  /** The server has refused it; `failure` says why. */
  | 'failed';

export type UnsentPhoto = {
  key: string;
  file: PhotoUpload;
  status: UnsentStatus;
  /** It was on its way once: the server may have it. False of one that waits: it is held for the press of the student (`hold`). */
  tried: boolean;
};

/** Everything a page draws of the shots of one place. An immutable snapshot, the same object until something changes. */
export type UnsentSnapshot = {
  /** In the order they were taken. */
  photos: readonly UnsentPhoto[];
  /** 0..100 of the request that runs for this place; null when none does. */
  progress: number | null;
  /** Why the refused photos were refused, in the words of the server. A photo that waits has no reason here: the strip on top has. */
  failure: string | null;
  /** That refusal itself: `limit.note(refusal)` starts the cool-down of the page (`retryAfterSeconds`). */
  refusal: unknown;
  /** Files that were left out while the others were taken: the server's sentences with their names, and «Такое фото уже есть…». */
  rejected: readonly string[];
  /** The photos attached in this run, by `fileId`: their tiles keep the shot they were made of. */
  shots: Readonly<Record<string, LocalShot>>;
  /** What has come of the last round of requests; `n` grows with every round, so a page speaks it once. */
  outcome: { n: number; sent: number; left: number } | null;
};

export const NOTHING_UNSENT: UnsentSnapshot = { photos: [], progress: null, failure: null, refusal: null, rejected: [], shots: {}, outcome: null };

/** Where the pictures lie: `files.ts` on a phone, `files.web.ts` in a browser. No method throws. */
export type UnsentPhotoFiles = {
  /** Copies the picture; a later one under the same key takes its place. */
  keep(key: string, uri: string): Promise<void>;
  /** The address of the kept copy in this run of the app; null — there is none. */
  open(key: string): Promise<string | null>;
  drop(keys: readonly string[]): Promise<void>;
  /** Drops every copy but these. */
  sweep(keys: readonly string[]): Promise<void>;
};
