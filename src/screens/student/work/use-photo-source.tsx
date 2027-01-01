import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Linking, Platform } from 'react-native';

import type { PhotoUpload } from '@/api/types';
import type { PhotoSource } from '@/components/files';
import { usePhotoCropQueue } from '@/components/photo-crop';
import { format, useI18n } from '@/i18n';
import { unsentPhotos } from '@/providers';
import { pickFromCamera, pickFromLibrary, type PickResult } from '@/services/photos';
import type { UnsentPlace } from '@/services/unsent-photos';
import { Notice, TextButton } from '@/ui';

/** Why a pick produced no photos, in words for the student. */
export type PickProblem = {
  /** `warning` when photos were added but not all of them; `error` (default) when none were. */
  tone?: 'error' | 'warning';
  title?: string;
  text: string;
  /** The OS will not ask again: offer the device settings. */
  settings: boolean;
};

export type PhotoSourceFlow = {
  /** The "camera or gallery" sheet is open. */
  sheetOpen: boolean;
  openSheet: () => void;
  closeSheet: () => void;
  /** Runs the chosen picker; resolves when it has finished (the photos are in the store, or a problem set). */
  select: (source: PhotoSource) => void;
  /** A picker is open or the photos are being re-encoded. */
  preparing: boolean;
  problem: PickProblem | null;
  clearProblem: () => void;
  /**
   * The crop window every picked photo passes (93-sync-student §2.12). Render it where a
   * modal may be presented: inside the sheet that is open while photos are added from it (iOS presents a
   * modal only from the window on top).
   */
  cropSheet: ReactNode;
};

// iOS cannot present the system picker while the source sheet is still being dismissed (its exit takes
// 160 ms); the call would be dropped silently.
const IOS_SHEET_EXIT_MS = 320;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type PhotoSourceOptions = {
  /** Free slots: the picker is capped at them. */
  limit: number;
  /** What the photos are for (`@/services/unsent-photos`); null — nothing is chosen, and nothing can be taken. */
  place: UnsentPlace | null;
  /** The same in words, for the title of the crop window. */
  subject?: string;
  /** A homework no AI checks: an attached photo is handed in there, so «Готово» leaves the shot on the phone, and it goes by his own press. */
  hold?: boolean;
  /** Photos have been added, and the crop window has gone: the next window may open. */
  onTaken: () => void;
};

/**
 * Camera / gallery flow for solution photos (03 §1 H2.a and L2 "Mobile translation"; 90-addendum-5 A.6
 * rule 9): the picker is capped at `limit` free slots, and what comes back is already a bounded JPEG that
 * passed the site's upload rules. It is written down at once, BEFORE the crop window (93-sync-student §2.12) that each photo then
 * goes through — cropped, kept whole («Без обрезки») or left out (✕): whoever closes the app there finds the whole photo.
 */
export function usePhotoSource({ limit, place, subject, hold = false, onTaken }: PhotoSourceOptions): PhotoSourceFlow {
  const { dict, locale, m } = useI18n();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [problem, setProblem] = useState<PickProblem | null>(null);
  // The source rows are plain list rows (no press guard), and `preparing` read from a render is stale: a
  // double tap must not open the picker twice.
  const running = useRef(false);
  const { cropPhotos, cropSheet } = usePhotoCropQueue({ subject });
  // As it is when the window answers, and when the page goes.
  const holdRef = useRef(hold);
  useEffect(() => {
    holdRef.current = hold;
  });
  /** The photos in the crop window, by the key they are kept under. A page that leaves in the middle keeps them whole. */
  const inWindow = useRef(new Map<string, PhotoUpload>());
  useEffect(() => {
    const open = inWindow.current;
    return () => {
      for (const [key, file] of open) unsentPhotos.settle(key, file, { hold: holdRef.current });
      open.clear();
    };
  }, []);

  const handle = useCallback(
    async (result: PickResult<PhotoUpload>) => {
      const t = m.common.photos;
      switch (result.status) {
        case 'picked': {
          const room = Math.max(1, limit);
          const kept = result.files.slice(0, room);
          // Where the picker ignores the selection limit the extra photos are left out: say so rather than
          // drop them silently (the site refuses such a batch with an error).
          const dropped = (result.dropped ?? 0) + (result.files.length - kept.length);
          const leftOut = [
            dropped > 0 && kept.length > 0 ? format(m.studentWork.photos.tooMany, { picked: kept.length + dropped, added: kept.length }) : null,
            // Photos the device could not open (an iCloud photo that did not download): the others go on without them.
            result.unreadable?.length ? format(dict.student.solutionFiles.fileUnreadable, { names: result.unreadable.join(', ') }) : null,
          ].filter((text): text is string => text !== null);
          if (leftOut.length > 0) setProblem({ tone: 'warning', text: leftOut.join(' '), settings: false });
          if (kept.length === 0 || !place) return;
          const keys = unsentPhotos.add(place, kept, { cropping: true });
          const open = inWindow.current;
          keys.forEach((key, index) => open.set(key, kept[index]));
          // The window resolves once it has left the screen: `onTaken` may present the lesson's preview.
          const cropped = await cropPhotos(kept, room, (index, file) => {
            const key = keys[index];
            if (key === undefined || !open.delete(key)) return;
            unsentPhotos.settle(key, file, { hold: holdRef.current });
          });
          if (cropped.length > 0) onTaken();
          return;
        }
        case 'cancelled':
          return;
        case 'denied': {
          const camera = result.permission === 'camera';
          setProblem({
            title: camera ? t.cameraPermissionTitle : t.galleryPermissionTitle,
            text: result.canAskAgain ? (camera ? t.cameraPermissionBody : t.galleryPermissionBody) : t.permissionDenied,
            settings: !result.canAskAgain,
          });
          return;
        }
        case 'unavailable':
          setProblem({ text: t.cameraUnavailable, settings: false });
          return;
        case 'invalid':
          setProblem({ text: result.message, settings: false });
          return;
        default:
          setProblem({ text: t.pickFailed, settings: false });
      }
    },
    [cropPhotos, dict, limit, m, onTaken, place],
  );

  const select = useCallback(
    (source: PhotoSource) => {
      if (limit <= 0 || running.current) return;
      running.current = true;
      setProblem(null);
      setPreparing(true);
      const run = async () => {
        if (Platform.OS === 'ios') await wait(IOS_SHEET_EXIT_MS);
        return source === 'camera' ? pickFromCamera({ locale }) : pickFromLibrary({ multiple: limit > 1, limit, locale });
      };
      run()
        .then(handle, () => setProblem({ text: m.common.photos.pickFailed, settings: false }))
        .finally(() => {
          running.current = false;
          setPreparing(false);
        });
    },
    [handle, limit, locale, m],
  );

  return {
    sheetOpen,
    openSheet: useCallback(() => setSheetOpen(true), []),
    closeSheet: useCallback(() => setSheetOpen(false), []),
    select,
    preparing,
    problem,
    clearProblem: useCallback(() => setProblem(null), []),
    cropSheet,
  };
}

/** The notice of a failed pick; with "open settings" when the OS will not ask for the permission again. */
export function PickProblemNotice({ problem, onDismiss, testID }: { problem: PickProblem; onDismiss: () => void; testID?: string }) {
  const { m } = useI18n();
  return (
    <Notice
      tone={problem.tone ?? 'error'}
      title={problem.title}
      text={problem.text}
      onDismiss={onDismiss}
      dismissLabel={m.common.actions.close}
      // The browser has no app settings to open.
      action={
        problem.settings && Platform.OS !== 'web' ? (
          <TextButton label={m.common.actions.openSettings} onPress={() => void Linking.openSettings()} />
        ) : undefined
      }
      testID={testID}
    />
  );
}
