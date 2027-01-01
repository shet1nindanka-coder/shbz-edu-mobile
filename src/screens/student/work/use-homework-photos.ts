import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { hasErrorCode, isNetworkError, qk, useApi } from '@/api';
import type { AttachedPhoto, GetHomeworkResponse, GetHomeworksResponse, StudentCheckDto, StudentHomeworkGalleryDto } from '@/api/types';
import { useRetryWait, type RetryWait } from '@/components/retry-wait';
import type { LocalShot } from '@/domain/photo-batch';
import { plural, useI18n } from '@/i18n';
import { unsentPhotos, useUnsentPhotos } from '@/providers';
import { useIsOnline } from '@/services/network';
import { mergeLocalWrite, mergeQueryData, refreshQueries } from '@/services/query';
import type { UnsentPhoto } from '@/services/unsent-photos';
import { useEventAnnouncement } from '@/ui';

import { splitBatch } from './check-model';
import { serverReason } from './hand-in-failure';
import { applyDeletedPhoto, applyPhotosCountToList, freePhotoSlots } from './logic';
import { usePhotoSource, type PhotoSourceFlow } from './use-photo-source';

export type HomeworkPhotos = {
  /** Taken by the check that runs: they open, but cannot be taken back (`splitBatch`). */
  sent: AttachedPhoto[];
  /** Attached and waiting for the next hand-in; without the AI — for the teacher, who sees them. */
  waiting: AttachedPhoto[];
  /** On the phone alone, in the order they were taken; the one in the crop window is not here yet. */
  unsent: readonly UnsentPhoto[];
  /** … of them those that were to go up and have not. One that waits for his press (`hold`) is not among them: nothing has failed. */
  notUploaded: readonly UnsentPhoto[];
  /** Everything a hand-in takes: `waiting` and `unsent`. */
  toHandIn: number;
  /** The photos attached on this visit, by `fileId`: their tiles keep the shot they were made of. */
  shots: Readonly<Record<string, LocalShot>>;
  uploading: boolean;
  /** 0..100 of the request being sent. */
  progress: number;
  /** What the server had to say of the photos it has refused. */
  refusal: string | null;
  /** Files that were left out while the others were taken. */
  rejected: readonly string[];
  dismissRejected: () => void;
  /** «Загрузить», «Повторить»: every photo that is on the phone alone. */
  upload: () => void;
  removeUnsent: (key: string) => void;
  source: PhotoSourceFlow;
  /** Places left; 0 — the add tile and «Сдать фото» are off. */
  free: number;
  /** Upload and delete share one per-user bucket (60 / 60 s). */
  limit: RetryWait;
  /** A photo could not be taken off; `reason` — in the server's words, when it had any. */
  removeFailure: { reason: string | null } | null;
  dismissRemoveFailure: () => void;
  /** The photo the dialog asks about. */
  deleting: AttachedPhoto | null;
  removing: boolean;
  askDelete: (photo: AttachedPhoto | null) => void;
  confirmDelete: () => void;
};

/**
 * The photo batch of a homework: what is attached, what is still on the phone (`@/services/unsent-photos` keeps and sends it), taking
 * a photo and taking one back. The photo card draws it, and the pinned button of the page opens the same camera sheet.
 */
export function useHomeworkPhotos(options: {
  assignmentId: string;
  /** What the photos are for, in the title of the crop window: the name of the homework; undefined — not read yet. */
  title?: string;
  photos: AttachedPhoto[];
  check: StudentCheckDto | null;
  /** What the checks have taken, by the server (`photoGallery`): the running one is among them once the homework has been read after its start. */
  gallery: StudentHomeworkGalleryDto | undefined;
  /** An AI checks what is attached (`aiMode !== "off"`). Without it a photo that is up is handed in: what the page says of it is read again. */
  aiChecks: boolean;
  /**
   * No AI checks the homework now: a shot stays on the phone after the crop, and goes up by the press «Сдать на проверку» alone. «Готово» of that window had
   * been the hand-in, and nothing said so (six pupils of round 9).
   */
  hold: boolean;
  /** `limits.maxPhotosPerAssignment`. */
  maxPhotos: number;
  /** Photos have been taken or picked, and the crop window has gone. */
  onAdded: () => void;
}): HomeworkPhotos {
  const { assignmentId, title, check, gallery, aiChecks, hold: holds, maxPhotos, onAdded } = options;
  const api = useApi();
  const queryClient = useQueryClient();
  const { m, locale } = useI18n();
  const copy = m.studentWork.photos;
  const online = useIsOnline();
  const detailKey = qk('studentWork', 'getHomework', assignmentId);

  const [removeFailure, setRemoveFailure] = useState<{ reason: string | null } | null>(null);
  const [asked, setAsked] = useState<AttachedPhoto | null>(null);
  const limit = useRetryWait();
  const { hold } = limit;
  const { photos: shotsHere, progress, failure, refusal, rejected, shots, outcome } = useUnsentPhotos({ kind: 'homework', id: assignmentId });
  // Without a connection nothing is on its way, whatever the request still hopes for: «Загружаем… 0%» stood there offline.
  const unsent = shotsHere.flatMap((photo): UnsentPhoto[] =>
    photo.status === 'cropping' ? [] : [photo.status === 'sending' && !online ? { ...photo, status: 'waiting' } : photo],
  );
  const uploading = unsent.some((photo) => photo.status === 'sending');
  const batch = check === null ? undefined : gallery?.checked.find((entry) => entry.checkId === check.id);
  const { sent, waiting } = splitBatch(options.photos, check, { files: batch ? new Set(batch.photos.map((photo) => photo.fileId)) : null, limit: maxPhotos > 0 ? maxPhotos : undefined });

  // What is LEFT of the wait the server has named, at the opening of any homework: the refusal stays with its photos for ever, and its full
  // minute began anew at every visit; and the wait named over one homework is that of all of them.
  const holdWait = useCallback(() => hold(unsentPhotos.waitSeconds()), [hold]);
  useEffect(holdWait, [holdWait, assignmentId, refusal]);

  // How a round of uploads has ended, once: when nothing more is on its way, in the words of the page.
  const announce = useEventAnnouncement();
  const round = outcome?.n ?? 0;
  const [seenRound, setSeenRound] = useState(round);
  const toldRound = useRef(round);
  const still = shotsHere.some((photo) => photo.status === 'sending' || photo.status === 'cropping');
  const left = unsent.length;
  if (round !== seenRound) {
    setSeenRound(round);
    // «Фото не убрано» is over once another photo has gone through.
    if (outcome && outcome.sent > 0) setRemoveFailure(null);
  }
  useEffect(() => {
    if (still || round === toldRound.current) return;
    toldRound.current = round;
    if (left > 0) announce(plural(locale, left, copy.notUploadedForms));
    // What was left out is spoken by its notice; what has gone by his press is «Сдано», and «Фото добавлены» was said as the crop window went.
    else if (rejected.length === 0 && !holds) announce(copy.added);
  }, [announce, copy, holds, left, locale, rejected, round, still]);

  // «Сдано, ждёт проверки» and «Учитель проверил решение» are the server's words of the photos it has: one more, or one less, and they are read again.
  const readAgain = useCallback(() => {
    if (!aiChecks) void refreshQueries(queryClient, { queryKey: ['studentWork', 'getHomework', assignmentId], exact: true });
  }, [aiChecks, assignmentId, queryClient]);
  const readFor = useRef(round);
  const somethingUp = (outcome?.sent ?? 0) > 0;
  useEffect(() => {
    if (round === readFor.current) return;
    readFor.current = round;
    if (somethingUp) readAgain();
  }, [readAgain, round, somethingUp]);

  const remove = useMutation({
    mutationFn: (photo: AttachedPhoto) => api.studentWork.deleteHomeworkPhoto(assignmentId, photo.id),
    onMutate: () => setRemoveFailure(null),
    onSuccess: (result, photo) => {
      mergeLocalWrite<GetHomeworkResponse>(queryClient, detailKey, (detail) => applyDeletedPhoto(detail, photo.id, result.photosCount));
      const listKey = qk('studentWork', 'listHomeworks');
      mergeQueryData<GetHomeworksResponse>(queryClient, listKey, (list) => applyPhotosCountToList(list, assignmentId, result.photosCount));
      void queryClient.invalidateQueries({ queryKey: listKey });
      readAgain();
    },
    onError: (error) => {
      setRemoveFailure({ reason: serverReason(error) });
      limit.note(error);
      // The photo is already gone (deleted on another device, consumed by a finished check), or only the answer was lost.
      if (hasErrorCode(error, 'photoNotFound')) void queryClient.invalidateQueries({ queryKey: detailKey });
      else if (isNetworkError(error)) void refreshQueries(queryClient, { queryKey: detailKey, exact: true });
    },
    // On an error the dialog closes too and the notice of the block carries the message (03 §1 H4).
    onSettled: () => setAsked(null),
  });

  // Photos on the phone take places too: sent again, they must still fit.
  const free = freePhotoSlots(maxPhotos, options.photos.length, shotsHere.length);
  const source = usePhotoSource({
    limit: free,
    place: { kind: 'homework', id: assignmentId },
    subject: title === undefined ? undefined : copy.cropHomework.replace('{title}', title),
    hold: holds,
    onTaken: () => {
      if (holds) announce(copy.added);
      setRemoveFailure(null);
      holdWait();
      onAdded();
    },
  });

  // The question goes with its photo: it has been taken off, or a check has begun meanwhile (on another device) and it is not his
  // to take back any more.
  const deleting = asked && waiting.some((photo) => photo.id === asked.id) ? asked : null;
  if (asked && !deleting && !remove.isPending) setAsked(null);

  return {
    sent,
    waiting,
    unsent,
    // A shot nobody has tried to send is one he has not pressed for, and that only while photos are held: otherwise it was meant to go at once — the app
    // was closed in the crop window, the server had named a wait, the photos before it broke off — and its tile looked as if the server had it.
    notUploaded: unsent.filter((photo) => photo.status === 'failed' || (photo.status === 'waiting' && (photo.tried || !holds))),
    toHandIn: waiting.length + unsent.length,
    shots,
    uploading,
    progress: progress ?? 0,
    refusal: failure,
    rejected,
    dismissRejected: () => unsentPhotos.dismissRejected(assignmentId),
    upload: () => {
      holdWait();
      void unsentPhotos.send(assignmentId).then(({ left: still, rejected: refused }) => {
        // Without the AI a photo that is up is handed in. One the server will not have is not: its notice says so.
        if (holds && still === 0 && refused === 0) announce(m.studentWork.check.sent);
      });
    },
    removeUnsent: (key) => unsentPhotos.remove([key]),
    source,
    free,
    limit,
    removeFailure,
    dismissRemoveFailure: () => setRemoveFailure(null),
    deleting,
    removing: remove.isPending,
    askDelete: setAsked,
    confirmDelete: () => {
      if (deleting) remove.mutate(deleting);
    },
  };
}
