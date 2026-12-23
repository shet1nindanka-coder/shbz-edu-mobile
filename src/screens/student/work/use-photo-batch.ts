import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import { errorText, hasErrorCode, qk, useApi } from '@/api';
import type { GetHomeworkResponse, PhotoUpload } from '@/api/types';
import type { RetryWait } from '@/components/retry-wait';
import { LESSON_SUBMISSION_MAX_TOTAL_BYTES } from '@/domain/lesson-live';
import { format, plural, useI18n } from '@/i18n';
import { refreshQueries } from '@/services/query';
import { useEventAnnouncement } from '@/ui';

import { applyUploadedPhotos } from './logic';
import { mergeLocalWrite } from './merge-local-write';
import { batchParts, isFileRefusal, isTooHeavy, partBytes, photoBatchReducer, type BatchPhoto } from './photo-batch';

/** How long the "photos added" confirmation stays (the site's `SUCCESS_HOLD_MS`). */
const SUCCESS_HOLD_MS = 900;

const MEGABYTE = 1024 * 1024;

/** Photos of one screen are told apart by a running number: shots come faster than once a millisecond. */
let photoSeq = 0;

export type PhotoBatch = {
  /** Photos being sent and photos that were not sent, in the order they were added. */
  photos: BatchPhoto[];
  uploading: boolean;
  /** 0..100 of the request being sent; null when none is. */
  progress: number | null;
  /** «Фото добавлены», for a moment after everything has gone. */
  added: boolean;
  /** Why the photos that were not sent were not sent. */
  failure: string | null;
  /** Files the server refused while it took the others: ready sentences with their names. */
  rejected: string[];
  add: (files: PhotoUpload[]) => void;
  /** Sends every photo that was not sent once more. */
  retry: () => void;
  removeFailed: (key: string) => void;
  dismissRejected: () => void;
};

/**
 * Sends the photos of a homework (95-sync-student §2.2). Several photos heavier than 15 MB together go in several
 * requests, one after another; a file that does not fit is named and does not cancel the others; what was not sent
 * stays with «Повторить». Nothing is sent again by itself.
 */
export function usePhotoBatch(options: {
  assignmentId: string;
  /** The cool-down the add tile and «Повторить» share with deleting (one bucket of the server). */
  limit: RetryWait;
  /** The homework is gone (`404 homeworkNotFound`). */
  onGone: () => void;
}): PhotoBatch {
  const { assignmentId, limit, onGone } = options;
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m, locale } = useI18n();
  const t = dict.student.photos;
  const tooLarge = dict.student.lessonView.photosTooLarge;
  const { note } = limit;

  const [photos, dispatch] = useReducer(photoBatchReducer, []);
  const [progress, setProgress] = useState<number | null>(null);
  const [added, setAdded] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [rejected, setRejected] = useState<string[]>([]);
  // Spoken only on this screen; an upload that ends while another tab is in front is spoken on return.
  const announce = useEventAnnouncement();

  const addedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (addedTimer.current) clearTimeout(addedTimer.current);
    },
    [],
  );

  const { mutateAsync: upload } = useMutation({
    mutationFn: (files: PhotoUpload[]) =>
      api.studentWork.uploadHomeworkPhotos(assignmentId, files, { onProgress: (percent) => setProgress(percent) }),
  });

  const send = useCallback(
    async (batch: readonly BatchPhoto[]) => {
      const detailKey = qk('studentWork', 'getHomework', assignmentId);
      const refused: string[] = [];
      let reason: string | null = null;
      let failedCount = 0;
      let stopped = false;
      setFailure(null);
      setRejected([]);
      setAdded(false);

      for (const part of batchParts(batch)) {
        const keys = part.map((photo) => photo.key);
        const fail = () => {
          failedCount += keys.length;
          dispatch({ type: 'partFailed', keys });
        };
        if (stopped) {
          fail();
          continue;
        }
        if (isTooHeavy(part)) {
          reason = format(tooLarge, { size: Math.ceil(partBytes(part) / MEGABYTE), max: LESSON_SUBMISSION_MAX_TOTAL_BYTES / MEGABYTE });
          fail();
          continue;
        }
        setProgress(0);
        try {
          const result = await upload(part.map((photo) => photo.file));
          mergeLocalWrite<GetHomeworkResponse>(queryClient, detailKey, (detail) =>
            applyUploadedPhotos(detail, result.photos, result.photosCount),
          );
          void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'listHomeworks') });
          refused.push(...result.rejected);
          dispatch({ type: 'partSent', keys });
          // Some were attached by an earlier request whose answer was lost: the list on the screen lacks them.
          if (result.photos.length + result.rejected.length < part.length) {
            void refreshQueries(queryClient, { queryKey: detailKey, exact: true });
          }
        } catch (error) {
          if (hasErrorCode(error, 'homeworkNotFound')) {
            onGone();
            return;
          }
          reason = errorText(error, t.uploadFailed);
          note(error);
          fail();
          stopped = !isFileRefusal(error);
          // Only the answer may have been lost: the photos are then on the server already, and the student sees them
          // in the list before he sends them again.
          void refreshQueries(queryClient, { queryKey: detailKey, exact: true });
        }
      }

      setProgress(null);
      setFailure(reason);
      setRejected(refused);
      if (failedCount > 0) {
        announce(plural(locale, failedCount, t.notSentForms));
        return;
      }
      if (refused.length > 0) return;
      setAdded(true);
      announce(m.studentWork.photos.added);
      if (addedTimer.current) clearTimeout(addedTimer.current);
      addedTimer.current = setTimeout(() => setAdded(false), SUCCESS_HOLD_MS);
    },
    [announce, assignmentId, locale, m.studentWork.photos.added, note, onGone, queryClient, t.notSentForms, t.uploadFailed, tooLarge, upload],
  );

  // One batch at a time, in the order they were added.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const enqueue = useCallback(
    (batch: readonly BatchPhoto[]) => {
      queue.current = queue.current.then(() => send(batch));
    },
    [send],
  );

  const add = useCallback(
    (files: PhotoUpload[]) => {
      if (files.length === 0) return;
      const batch = files.map((file): BatchPhoto => ({ key: `pending-${(photoSeq += 1)}`, file, status: 'sending' }));
      dispatch({ type: 'added', photos: batch });
      enqueue(batch);
    },
    [enqueue],
  );
  const retry = useCallback(() => {
    const failed = photos.filter((photo) => photo.status === 'failed');
    if (failed.length === 0) return;
    dispatch({ type: 'retried' });
    enqueue(failed);
  }, [enqueue, photos]);

  return {
    photos,
    uploading: photos.some((photo) => photo.status === 'sending'),
    progress,
    added,
    failure,
    rejected,
    add,
    retry,
    removeFailed: useCallback((key) => dispatch({ type: 'removed', key }), []),
    dismissRejected: useCallback(() => setRejected([]), []),
  };
}
