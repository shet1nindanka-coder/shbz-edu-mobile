/**
 * Sends the photos of a homework that lie in the store (95-sync-student §2.2). Several photos heavier than 15 MB together go in
 * several requests, one after another; a file that does not fit is named and does not cancel the others, and one that is attached
 * already is told of: the server passes over it without a word.
 *
 * WHO SENDS. A press of the student, always. Where attaching a photo hands nothing in (the AI modes), a shot goes up once right after it
 * is taken or picked (`add`, `settle` — that press is his). Where an attached photo IS handed in — the AI is off, the teacher gets it the
 * moment it is up — the page asks to `hold` it (test people, round 9): the shot waits here, untried, until he presses «Сдать на проверку»,
 * and a wrong page can still be taken out. What has not gone goes with his next press (`send`). Nothing is sent, or sent again, because
 * the connection is back (96 R38). To send a homework photo twice is safe: the server knows it by its bytes.
 *
 * The answers are written into the pages the app keeps, whichever page is open: he may be on «обзор» by then.
 * No React: the client, the cache and the words are injected. Tests: tests/unsent-photos.test.ts.
 */
import type { QueryClient } from '@tanstack/react-query';

import { errorText, hasErrorCode, isNetworkError, isNotFoundError, isSessionExpired, retryAfterOf } from '@/api/errors';
import type { ApiClient } from '@/api/client';
import type { AttachedPhoto, GetHomeworkResponse, GetHomeworksResponse, GetLessonResponse, PhotoUpload, ScheduleResponse } from '@/api/types';
import { LESSON_SUBMISSION_MAX_TOTAL_BYTES } from '@/domain/lesson-live';
import { alreadyAttached, arrivedShots, batchParts, isTooHeavy, localShots, partBytes, type LocalShot } from '@/domain/photo-batch';
import { lessonPhase } from '@/domain/schedule-view';

import { mergeLocalWrite } from '../query/merge-local-write';
import { mergeQueryData } from '../query/merge-query-data';
import { refreshQueries } from '../query/refresh-queries';
import type { UnsentEntry, UnsentPhotosStore } from './store';
import type { UnsentPlace } from './types';

const MEGABYTE = 1024 * 1024;

export type UnsentPhotoTexts = {
  uploadFailed: string;
  /** «Фото слишком большие: {size} МБ …». */
  tooLarge: (size: number, max: number) => string;
  /** `n` photos of the request are attached to the homework already. */
  alreadyThere: (n: number) => string;
};

/** `hold`: no request leaves, the shot waits for the student's press. `UnsentPhoto.tried` stays false: it was never on its way. */
export type UnsentHold = { hold?: boolean };

export type UnsentPhotoSender = {
  /**
   * Writes the shots down. `cropping` — the crop window is about to open: each goes on with its own `settle`. Without it a photo of a
   * homework goes up at once, or — `hold` — waits for `send`. Returns the keys, in the order of the files.
   */
  add(place: UnsentPlace, files: readonly PhotoUpload[], options?: { cropping?: boolean } & UnsentHold): string[];
  /** The crop window has given the photo, or null: the student has left it out. A photo of a homework goes up, unless it is held. */
  settle(key: string, file: PhotoUpload | null, options?: UnsentHold): void;
  /**
   * The press of the student: everything of the homework that has not gone. `left` — how many the server still has not got; `rejected` —
   * how many files it will not take at all: they have left the phone, and whoever hands the homework in after this does it without them.
   */
  send(assignmentId: string): Promise<{ left: number; rejected: number }>;
  /**
   * What is left of the wait the server has named, in seconds; 0 — none. One bucket for all homeworks: a page asks when it opens, or a
   * press on it did nothing and it did not know why. Not the wait of the refusal it was named in — that is over long before the refusal.
   */
  waitSeconds(): number;
  /** ✕, or the lesson has taken them. A photo of a homework that is on its way stays: the server may have it already. */
  remove(keys: readonly string[]): void;
  /** Before the shots of a number go to the lesson: whether they have arrived is then seen by a hand-in other than this one. */
  markTried(keys: readonly string[], handInId?: string | null): void;
  dismissRejected(assignmentId: string): void;
  /** A homework has been read: a shot whose answer was lost and that is there after all leaves the store. */
  homeworkRead(assignmentId: string, photos: readonly AttachedPhoto[]): void;
  /** The homework is gone, and its shots with it. */
  homeworkGone(assignmentId: string): void;
  /**
   * The lesson has been read. `fresh` — by the server just now, not a poll or a mark written into an older answer. `isStillOpen` — asked of a lesson
   * that is not the one in the answer: of two that are on at once the answer brings one, and the shots of the other wait on (102 · 4.14).
   */
  lessonRead(lesson: Pick<GetLessonResponse, 'active'>, fresh: boolean, isStillOpen?: (lessonId: string) => boolean): void;
};

export function createUnsentPhotoSender(deps: {
  store: UnsentPhotosStore;
  api: () => ApiClient;
  queryClient: () => QueryClient;
  texts: () => UnsentPhotoTexts;
  now?: () => number;
}): UnsentPhotoSender {
  const { store } = deps;
  const now = deps.now ?? Date.now;
  /** One request at a time, whatever homework it is of. */
  let queue: Promise<void> = Promise.resolve();
  /** The server has named a wait (one bucket for all homeworks): until it is over it would refuse again. A duration: a clock set back ends it. */
  let closed = { at: 0, ms: 0 };
  let rounds = 0;

  const homework = (id: string): UnsentPlace => ({ kind: 'homework', id });
  const detailKey = (id: string) => ['studentWork', 'getHomework', id] as const;
  const listKey = ['studentWork', 'listHomeworks'] as const;

  const attachedNow = (id: string): readonly AttachedPhoto[] | null => deps.queryClient().getQueryData<GetHomeworkResponse>(detailKey(id))?.assignment.photos ?? null;

  const homeworkGone = (id: string) => store.remove(store.entries(homework(id)).map(({ key }) => key));

  const taken = (id: string, photos: AttachedPhoto[], photosCount: number, shots: Record<string, LocalShot>) => {
    const client = deps.queryClient();
    const place = homework(id);
    store.note(place, { shots: { ...store.snapshot(place).shots, ...shots } });
    // These are the photos of this request. A shot of the same name that waits for its answer is another one.
    for (const { key, before } of store.entries(place)) if (before !== null) store.mark([key], { before: [...before, ...photos.map((photo) => photo.id)] });
    mergeLocalWrite<GetHomeworkResponse>(client, detailKey(id), (detail) => {
      const known = new Set(detail.assignment.photos.map((photo) => photo.id));
      return { ...detail, assignment: { ...detail.assignment, photosCount, photos: [...detail.assignment.photos, ...photos.filter((photo) => !known.has(photo.id))] } };
    });
    // The row says «фото не сдано» by this figure, and he may be looking at it.
    mergeQueryData<GetHomeworksResponse>(client, listKey, (list) =>
      list.assignments.some((row) => row.id === id && row.photosCount !== photosCount)
        ? { ...list, assignments: list.assignments.map((row) => (row.id === id ? { ...row, photosCount } : row)) }
        : list,
    );
    void client.invalidateQueries({ queryKey: listKey });
  };

  /** Resolves with the number of files the server has rejected. */
  const round = async (id: string, keys: readonly string[], session: number): Promise<number> => {
    const place = homework(id);
    const ended = () => store.session() !== session;
    const texts = deps.texts();
    const batch = store.entries(place).filter((photo) => keys.includes(photo.key));
    if (ended() || batch.length === 0) return 0;
    const refused: string[] = [];
    let rejected = 0;
    let failure: string | null = null;
    let refusal: unknown = null;
    let there = 0;
    let sent = 0;
    let stopped: UnsentEntry['status'] | null = null;
    store.note(place, { failure: null, refusal: null, rejected: [] });

    for (const part of batchParts(batch)) {
      const partKeys = part.map((photo) => photo.key);
      if (stopped) {
        // Its turn did not come, but he has pressed for it as well: it has not gone up, and that is said of each (`notUploaded` of the page).
        store.mark(partKeys, { status: stopped, tried: true, before: attachedNow(id)?.map((photo) => photo.id) ?? null });
        continue;
      }
      if (isTooHeavy(part)) {
        failure = texts.tooLarge(Math.ceil(partBytes(part) / MEGABYTE), LESSON_SUBMISSION_MAX_TOTAL_BYTES / MEGABYTE);
        store.mark(partKeys, { status: 'failed' });
        continue;
      }
      // Written down before the request: a phone that is switched off in the middle of it finds out what has arrived.
      store.mark(partKeys, { tried: true, before: attachedNow(id)?.map((photo) => photo.id) ?? null });
      store.note(place, { progress: 0 });
      try {
        const answer = await deps.api().studentWork.uploadHomeworkPhotos(
          id,
          part.map((photo) => photo.file),
          { onProgress: (progress) => (ended() ? undefined : store.note(place, { progress })) },
        );
        if (ended()) return 0;
        store.remove(partKeys);
        taken(id, answer.photos, answer.photosCount, localShots(part, answer.photos));
        refused.push(...answer.rejected);
        rejected += answer.rejected.length;
        there += alreadyAttached(part, answer);
        sent += part.length - answer.rejected.length;
        // Some were attached by an earlier request whose answer was lost: the list on the screen lacks them.
        if (answer.photos.length + answer.rejected.length < part.length) {
          void refreshQueries(deps.queryClient(), { queryKey: detailKey(id), exact: true });
        }
      } catch (error) {
        if (ended()) return 0;
        if (hasErrorCode(error, 'homeworkNotFound')) {
          homeworkGone(id);
          store.note(place, { progress: null });
          // The page learns it from its own read, and leaves.
          void refreshQueries(deps.queryClient(), { queryKey: detailKey(id), exact: true });
          return 0;
        }
        const unanswered = isNetworkError(error) || isSessionExpired(error);
        if (!unanswered) {
          failure = errorText(error, texts.uploadFailed);
          refusal = error;
          if (retryAfterOf(error) > 0) closed = { at: now(), ms: retryAfterOf(error) * 1000 };
        }
        const status = unanswered ? 'waiting' : 'failed';
        store.mark(partKeys, { status });
        if (!isFileRefusal(error)) stopped = status;
        // Only the answer may have been lost: the photos are then on the server already, and `homeworkRead` sees them.
        void refreshQueries(deps.queryClient(), { queryKey: detailKey(id), exact: true });
      }
    }

    if (there > 0) refused.push(texts.alreadyThere(there));
    rounds += 1;
    store.note(place, { progress: null, failure, refusal, rejected: refused, outcome: { n: rounds, sent, left: leftOf(id) } });
    return rejected;
  };

  /** Milliseconds. */
  const closedFor = (): number => {
    const passed = now() - closed.at;
    return passed >= 0 && passed < closed.ms ? closed.ms - passed : 0;
  };

  const leftOf = (id: string) => store.entries(homework(id)).length;

  /** The tiles answer the press at once; the requests go in their turn. */
  const enqueue = (id: string, keys: readonly string[]): Promise<number> => {
    if (closedFor() > 0) return queue.then(() => 0);
    const session = store.session();
    if (keys.length > 0) store.mark(keys, { status: 'sending' });
    const answer = queue
      .then(() => round(id, keys, session))
      // Not a refusal of the server but a mistake of ours: the photos wait, and the next request has its turn.
      .catch(() => {
        if (store.session() === session) store.mark(keys, { status: 'waiting' });
        return 0;
      });
    queue = answer.then(() => undefined);
    return answer;
  };

  return {
    add(place, files, { cropping = false, hold = false } = {}) {
      const keys = store.add(place, files, cropping ? 'cropping' : 'waiting');
      if (!cropping && !hold && place.kind === 'homework' && keys.length > 0) void enqueue(place.id, keys);
      return keys;
    },
    settle(key, file, { hold = false } = {}) {
      const place = store.settle(key, file);
      if (file && !hold && place?.kind === 'homework') void enqueue(place.id, [key]);
    },
    async send(assignmentId) {
      const keys = store.entries(homework(assignmentId)).flatMap(({ key, status }) => (status === 'waiting' || status === 'failed' ? [key] : []));
      const rejected = await enqueue(assignmentId, keys);
      return { left: leftOf(assignmentId), rejected };
    },
    waitSeconds: () => Math.ceil(closedFor() / 1000),
    remove(keys) {
      const onTheirWay = new Set(store.places().flatMap((place) => (place.kind === 'homework' ? store.entries(place).flatMap(({ key, status }) => (status === 'sending' ? [key] : [])) : [])));
      store.remove(keys.filter((key) => !onTheirWay.has(key)));
    },
    markTried(keys, handInId) {
      store.mark(keys, { tried: true, before: handInId === undefined ? null : handInId === null ? [] : [handInId] });
    },
    dismissRejected: (assignmentId) => store.note(homework(assignmentId), { rejected: [] }),
    homeworkRead(assignmentId, photos) {
      const place = homework(assignmentId);
      const arrived = arrivedShots(
        store.entries(place).filter(({ tried, status }) => tried && status !== 'sending'),
        photos,
      );
      if (arrived.length === 0) return;
      const shots = Object.fromEntries(arrived.map(({ photo, fileId }) => [fileId, { key: photo.key, uri: photo.file.uri }]));
      store.note(place, { shots: { ...store.snapshot(place).shots, ...shots } });
      store.remove(arrived.map(({ photo }) => photo.key));
      if (leftOf(assignmentId) === 0) store.note(place, { failure: null, refusal: null });
    },
    homeworkGone,
    lessonRead({ active }, fresh, isStillOpen = () => false) {
      for (const place of store.places()) {
        if (place.kind !== 'lesson') continue;
        const photos = store.entries(place);
        if (active?.lessonId !== place.lessonId) {
          // The lesson is over: none is open, or another one is and this one is not. An answer kept from an earlier run may be older than the shot:
          // it closes nothing.
          if (fresh && !(active && isStillOpen(place.lessonId))) store.remove(photos.map(({ key }) => key));
          continue;
        }
        const item = active.items.find(({ id }) => id === place.id);
        const handIn = item?.submission?.id ?? null;
        const gone = photos.filter(({ before }) => !item || item.closed || (before !== null && handIn !== null && !before.includes(handIn)));
        if (gone.length > 0) store.remove(gone.map(({ key }) => key));
      }
    },
  };
}

/**
 * The server refused the files of one request, so the next request still has a chance. After any other failure — no
 * answer, a limit, a busy server, no room — the rest of the batch is not sent: it would fail the same way.
 */
export function isFileRefusal(failure: unknown): boolean {
  return hasErrorCode(failure, 'uploadRejected', 'uploadUnsupportedType', 'uploadBadName', 'uploadTooLarge');
}

/** A read of the homework that failed because there is no such homework any more. */
export function isHomeworkGone(error: unknown): boolean {
  return isNotFoundError(error);
}

/**
 * Whether a lesson the live lesson says nothing of still takes solutions: of two that overlap the answer names one, and in the last twenty minutes of a
 * lesson the next one. By the schedule the app has; not read yet, it is not known, and what he has made is not thrown away for that.
 */
export function isOpenInSchedule(schedule: Pick<ScheduleResponse, 'lessons'> | undefined, lessonId: string, now: number): boolean {
  if (!schedule) return true;
  const lesson = schedule.lessons.find(({ id }) => id === lessonId);
  const phase = lesson?.enrolled ? lessonPhase(lesson, now) : null;
  return phase !== null && phase !== 'upcoming';
}
