import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { errorText, hasErrorCode, qk, useApi } from '@/api';
import type { AttachedPhoto, GetHomeworkResponse, StudentCheckDto } from '@/api/types';
import { useRetryWait, type RetryWait } from '@/components/retry-wait';
import { useI18n } from '@/i18n';

import { splitBatch } from './check-model';
import { applyDeletedPhoto, freePhotoSlots } from './logic';
import { mergeLocalWrite } from './merge-local-write';
import { usePhotoBatch, type PhotoBatch } from './use-photo-batch';
import { usePhotoSource, type PhotoSourceFlow } from './use-photo-source';

export type HomeworkPhotos = {
  /** Attached photos, oldest first: the ones a running check has taken stand before the rest. */
  photos: AttachedPhoto[];
  /** Taken by the check that runs: they open, but cannot be taken back (`splitBatch`). */
  sent: AttachedPhoto[];
  /** Attached and waiting for the next hand-in. */
  waiting: AttachedPhoto[];
  batch: PhotoBatch;
  source: PhotoSourceFlow;
  /** Places left; 0 — the add tile and «Сдать фото» are off. */
  free: number;
  /** Upload and delete share one per-user bucket (60 / 60 s). */
  limit: RetryWait;
  error: string | null;
  dismissError: () => void;
  /** The photo the dialog asks about. */
  deleting: AttachedPhoto | null;
  removing: boolean;
  askDelete: (photo: AttachedPhoto | null) => void;
  confirmDelete: () => void;
};

/**
 * The photo batch of a homework: what is attached, what is on its way, taking a photo and taking one back. The photo card
 * draws it, and the pinned button of the page opens the same camera sheet.
 */
export function useHomeworkPhotos(options: {
  assignmentId: string;
  photos: AttachedPhoto[];
  check: StudentCheckDto | null;
  /** `limits.maxPhotosPerAssignment`. */
  maxPhotos: number;
  /** The homework is gone (`404 homeworkNotFound`): the screen leaves. */
  onGone: () => void;
  /** Photos have been taken or picked, and the crop window has gone. */
  onAdded: () => void;
}): HomeworkPhotos {
  const { assignmentId, check, maxPhotos, onGone, onAdded } = options;
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict } = useI18n();
  const detailKey = qk('studentWork', 'getHomework', assignmentId);

  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState<AttachedPhoto | null>(null);
  const limit = useRetryWait();
  const batch = usePhotoBatch({ assignmentId, limit, onGone });
  const { sent, waiting } = splitBatch(options.photos, check);

  const remove = useMutation({
    mutationFn: (photo: AttachedPhoto) => api.studentWork.deleteHomeworkPhoto(assignmentId, photo.id),
    onMutate: () => setError(null),
    onSuccess: (result, photo) => {
      mergeLocalWrite<GetHomeworkResponse>(queryClient, detailKey, (detail) => applyDeletedPhoto(detail, photo.id, result.photosCount));
      void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'listHomeworks') });
    },
    onError: (failure) => {
      setError(errorText(failure, dict.student.photos.deleteFailed));
      limit.note(failure);
      // The photo is already gone (deleted on another device, consumed by a finished check).
      if (hasErrorCode(failure, 'photoNotFound')) void queryClient.invalidateQueries({ queryKey: detailKey });
    },
    // On an error the dialog closes too and the notice of the block carries the message (03 §1 H4).
    onSettled: () => setAsked(null),
  });

  // Photos on their way and photos that were not sent take places too: sent again, they must still fit.
  const free = freePhotoSlots(maxPhotos, options.photos.length, batch.photos.length);
  const { add } = batch;
  const source = usePhotoSource(free, (files) => {
    setError(null);
    add(files);
    onAdded();
  });

  // The question goes with its photo: it has been taken off, or a check has begun meanwhile (on another device) and it is not his
  // to take back any more.
  const deleting = asked && waiting.some((photo) => photo.id === asked.id) ? asked : null;
  if (asked && !deleting && !remove.isPending) setAsked(null);

  return {
    photos: [...sent, ...waiting],
    sent,
    waiting,
    batch,
    source,
    free,
    limit,
    error,
    dismissError: () => setError(null),
    deleting,
    removing: remove.isPending,
    askDelete: setAsked,
    confirmDelete: () => {
      if (deleting) remove.mutate(deleting);
    },
  };
}
