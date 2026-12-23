/**
 * Who holds the camera (docs/spec/95-sync-lesson-call.md §3.4.5; the site's `suspendCamera`).
 *
 * A phone has one camera session: while a lesson call shows the student's notebook, the system camera opened for a
 * solution photo gets a black picture or an error. So the running call registers itself as the holder, and whoever
 * needs the camera borrows it first. Nobody else has to know about calls — every photo of the app goes through
 * `pickFromCamera`, which borrows for all of them.
 *
 * Pure (no React, no React Native): `tests/camera-loan.test.ts`.
 */
export type CameraHolder = {
  /** Lets the camera go. Resolves when it is free, with the function that gives it back. */
  suspend(): Promise<() => void>;
};

/** After the borrower has gone the system still needs a moment to close its camera (the site's 150 ms). */
export const CAMERA_RETURN_DELAY_MS = 150;

let holder: CameraHolder | null = null;

/** The running call registers itself; one holder at a time, the latest one. Returns the unregister function. */
export function registerCameraHolder(next: CameraHolder): () => void {
  holder = next;
  return () => {
    // A call that has already been replaced must not take the new one away.
    if (holder === next) holder = null;
  };
}

const nothingToReturn = () => undefined;

/**
 * Before any other use of the camera; resolves at once when nobody holds it. The returned function gives the camera
 * back, once however often it is called. A holder that cannot let go does not stop the borrower: a photo is worth a
 * try, and the system says itself when the camera is busy.
 */
export async function borrowCamera(): Promise<() => void> {
  if (holder === null) return nothingToReturn;
  let giveBack: () => void;
  try {
    giveBack = await holder.suspend();
  } catch {
    return nothingToReturn;
  }
  let returned = false;
  return () => {
    if (returned) return;
    returned = true;
    giveBack();
  };
}

/** Runs `work` with the camera borrowed and gives it back `CAMERA_RETURN_DELAY_MS` later, however `work` has ended. */
export async function withBorrowedCamera<T>(work: () => Promise<T>): Promise<T> {
  const release = await borrowCamera();
  try {
    return await work();
  } finally {
    setTimeout(release, CAMERA_RETURN_DELAY_MS);
  }
}
