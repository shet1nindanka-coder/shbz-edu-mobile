import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import type { PhotoUpload } from '@/api/types';

import { PhotoCropSheet } from './photo-crop-sheet';
import { nextCropStep, planCropJob, settleCropStep, type CropJob, type CropStep } from './queue';

/** What has become of a photo of the batch, by its place in it: the file to add, null — left out (✕). Told as soon as it is known. */
type OnSettled = (index: number, file: PhotoUpload | null) => void;
type Job = CropJob<PhotoUpload> & { resolve: (files: PhotoUpload[]) => void; onSettled?: OnSettled };

export type PhotoCropQueue = {
  /**
   * Shows the photos of `files` that may be cropped (within `room`, not a PDF) one at a time; resolves
   * with the files to add, in the original order — cropped, original («Без обрезки», an untouched frame),
   * or left out (✕). Resolves once the window has left the screen, so the caller may present a sheet. A photo the queue never came
   * to — the screen has left — is not settled, and stays with the caller as it was taken.
   */
  cropPhotos: (files: PhotoUpload[], room: number, onSettled?: OnSettled) => Promise<PhotoUpload[]>;
  /** The window; the caller renders it (inside the sheet that is open at the time, on iOS). */
  cropSheet: ReactNode;
};

/**
 * The crop queue (93-sync-student §3.8 S8; site `usePhotoCropQueue`): every picked or shot photo passes the
 * crop window before it is uploaded. A screen that leaves in the middle of a queue resolves it with what is
 * ready, so the waiting pick never hangs. `subject` — what the photos are for, the title of the window.
 */
export function usePhotoCropQueue({ subject }: { subject?: string } = {}): PhotoCropQueue {
  const jobRef = useRef<Job | null>(null);
  const [step, setStep] = useState<CropStep<PhotoUpload> | null>(null);
  // The results of a finished job, handed over when the window has gone (iOS refuses a modal presented
  // while another one is still being dismissed: the lesson's preview opens right after).
  const pendingRef = useRef<(() => void) | null>(null);

  const advance = useCallback(() => {
    const job = jobRef.current;
    if (!job) return;
    const next = nextCropStep(job);
    if (next) {
      setStep(next);
      return;
    }
    jobRef.current = null;
    const { resolve, results } = job;
    pendingRef.current = () => resolve(results);
    setStep(null);
  }, []);

  const cropPhotos = useCallback(
    (files: PhotoUpload[], room: number, onSettled?: OnSettled) => {
      const planned = planCropJob(files, room);
      // A window is already open (a second pick over it cannot happen, but just in case) or nothing to crop.
      if (jobRef.current || pendingRef.current || !planned) {
        files.forEach((file, index) => onSettled?.(index, file));
        return Promise.resolve(files);
      }
      // What gets no window is settled as it is.
      planned.entries.forEach(({ file, crop }, index) => (crop ? undefined : onSettled?.(index, file)));
      return new Promise<PhotoUpload[]>((resolve) => {
        const job: Job = { ...planned, resolve, onSettled };
        jobRef.current = job;
        const next = nextCropStep(job);
        if (next) {
          setStep(next);
          return;
        }
        jobRef.current = null;
        resolve(job.results);
      });
    },
    [],
  );

  const settle = useCallback(
    (result: PhotoUpload | null) => {
      const job = jobRef.current;
      if (!job) return;
      job.onSettled?.(job.index, result);
      settleCropStep(job, result);
      advance();
    },
    [advance],
  );
  const onDone = useCallback((photo: PhotoUpload) => settle(photo), [settle]);
  const onCancel = useCallback(() => settle(null), [settle]);
  const onDismissed = useCallback(() => {
    const deliver = pendingRef.current;
    pendingRef.current = null;
    deliver?.();
  }, []);

  // The screen left in the middle of a queue: hand over what is ready, so the waiting pick does not hang.
  useEffect(
    () => () => {
      const job = jobRef.current;
      jobRef.current = null;
      job?.resolve(job.results);
      onDismissed();
    },
    [onDismissed],
  );

  return {
    cropPhotos,
    cropSheet: (
      <PhotoCropSheet
        photo={step?.file ?? null}
        photoKey={step?.key ?? 0}
        position={step?.position ?? 0}
        total={step?.total ?? 0}
        subject={subject}
        onDone={onDone}
        onCancel={onCancel}
        onDismissed={onDismissed}
      />
    ),
  };
}
