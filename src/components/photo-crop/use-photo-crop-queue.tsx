import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import type { PhotoUpload } from '@/api/types';

import { PhotoCropSheet } from './photo-crop-sheet';
import { nextCropStep, planCropJob, settleCropStep, type CropJob, type CropStep } from './queue';

type Job = CropJob<PhotoUpload> & { resolve: (files: PhotoUpload[]) => void };

export type PhotoCropQueue = {
  /**
   * Shows the photos of `files` that may be cropped (within `room`, not a PDF) one at a time; resolves
   * with the files to add, in the original order — cropped, original («Без обрезки», an untouched frame),
   * or left out (✕). Resolves once the window has left the screen, so the caller may present a sheet.
   */
  cropPhotos: (files: PhotoUpload[], room: number) => Promise<PhotoUpload[]>;
  /** The window; the caller renders it (inside the sheet that is open at the time, on iOS). */
  cropSheet: ReactNode;
};

/**
 * The crop queue (93-sync-student §3.8 S8; site `usePhotoCropQueue`): every picked or shot photo passes the
 * crop window before it is uploaded. A screen that leaves in the middle of a queue resolves it with what is
 * ready, so the waiting pick never hangs.
 */
export function usePhotoCropQueue(): PhotoCropQueue {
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
    (files: PhotoUpload[], room: number) => {
      const planned = planCropJob(files, room);
      // A window is already open (a second pick over it cannot happen, but just in case) or nothing to crop.
      if (jobRef.current || pendingRef.current || !planned) return Promise.resolve(files);
      return new Promise<PhotoUpload[]>((resolve) => {
        const job: Job = { ...planned, resolve };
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
        onDone={onDone}
        onCancel={onCancel}
        onDismissed={onDismissed}
      />
    ),
  };
}
