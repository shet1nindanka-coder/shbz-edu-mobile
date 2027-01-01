import { useState, type ReactNode } from 'react';

import type { AttachedPhoto, StudentHomeworkGalleryDto } from '@/api/types';
import { FileViewerModal, PhotoSourceSheet } from '@/components/files';
import { keepEnd, keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import type { UnsentPhoto } from '@/services/unsent-photos';
import { Dialog } from '@/ui';

import { newestFirst } from './check-model';
import { handedInMoment } from './handed-in-moment';
import type { HomeworkPhotos } from './use-homework-photos';

/** A photo that is not handed in: attached already, or on the phone alone. */
export type OpenPhoto = { attached: AttachedPhoto } | { unsent: UnsentPhoto };

/** A photo of this visit is the shot that has been standing here since it was taken: the same tile, the same picture. */
export const attachedPhotoKey = ({ shots }: Pick<HomeworkPhotos, 'shots'>, photo: AttachedPhoto): string => shots[photo.fileId]?.key ?? photo.id;

/**
 * Those that open with a bin, in the order of their tiles: one that is on its way cannot be taken off, and a moment later it is one of them.
 * `withTeacher` — what is attached is handed in: it stands after the ones that are not, the newest first.
 */
export function openPhotos({ waiting, unsent }: Pick<HomeworkPhotos, 'waiting' | 'unsent'>, withTeacher = false): OpenPhoto[] {
  const here = unsent.flatMap((photo) => (photo.status === 'sending' ? [] : [{ unsent: photo }]));
  return withTeacher ? [...here, ...newestFirst(waiting).map((photo) => ({ attached: photo }))] : [...waiting.map((photo) => ({ attached: photo })), ...here];
}

const keyOf = (state: HomeworkPhotos, photo: OpenPhoto) => ('attached' in photo ? attachedPhotoKey(state, photo.attached) : photo.unsent.key);

/** Stored solution photos are PNG or JPEG only (91 §2.4). */
function photoMime(name: string): string {
  return /\.png$/i.test(name) ? 'image/png' : 'image/jpeg';
}

export type HomeworkPhotoWindows = {
  /** Opens a photo of the page over it, by the key of its tile. */
  open: (key: string) => void;
  /** Takes one off by its key: an attached one after a question. */
  takeOff: (key: string) => void;
  /** Opens a photo of a batch that has been checked. */
  openChecked: (checkId: string, index: number) => void;
  /** One of them is open. */
  isOpen: boolean;
  /** Drawn beside the page, not in it (`HomeworkPartsStore`): a tablet that is turned or split takes the page away and leaves them. */
  windows: ReactNode;
};

/**
 * What opens over a homework for its photos: camera or gallery, the crop, a photo that waits — with its bin and the question —, a photo
 * of the check that runs, one of a batch that has been checked.
 */
export function useHomeworkPhotoWindows(options: {
  state: HomeworkPhotos;
  /** Name of the photo card: the title over a photo that waits. */
  title: string;
  /** When the running check was sent; null — none runs. */
  sentAt: string | null;
  /** Nothing is taken off meanwhile. */
  handingIn: boolean;
  gallery: StudentHomeworkGalleryDto | undefined;
  /** What is attached is with the teacher: the question before one is taken off says so. */
  withTeacher: boolean;
  /** … and without this one the homework is not handed in any more (`isLastUnseen`). */
  isLastUnseen: (photoId: string) => boolean;
}): HomeworkPhotoWindows {
  const { state, title, sentAt, handingIn, gallery, withTeacher } = options;
  const { dict, m, locale, zone } = useI18n();
  const copy = m.studentWork.photos;
  const { sent, shots, source, deleting } = state;

  const open = openPhotos(state, withTeacher);
  const fileOf = (photo: AttachedPhoto) => ({ id: photo.fileId, originalName: photo.originalName, mimeType: photo.mimeType, localUri: shots[photo.fileId]?.uri });
  /** The photo the viewer opens on, by its place among those of its group. */
  const [shown, setShown] = useState<{ group: 'sent' | 'open'; index: number } | null>(null);
  // The last one has been taken off, or a refusal has something to say under the viewer.
  if (shown !== null && ((shown.group === 'open' ? open : sent).length === 0 || state.removeFailure)) setShown(null);
  const takeOff = (photo: OpenPhoto) => {
    if ('attached' in photo) return state.askDelete(photo.attached);
    // The viewer goes on to the neighbour; without one there is nothing to look at.
    if (open.length === 1) setShown(null);
    state.removeUnsent(photo.unsent.key);
  };
  /** The photo of a checked batch, by the batch and its place in it; closed, it stays drawn while the window leaves. */
  const [checked, setChecked] = useState<{ checkId: string; index: number; visible: boolean } | null>(null);
  const batch = gallery?.checked.find((entry) => entry.checkId === checked?.checkId);

  // «Убрать фото 2 из 3?»: the place is looked up by id in the current batch, so a batch that changed while the question is open
  // still names the right one.
  const place = deleting ? open.findIndex((photo) => 'attached' in photo && photo.attached.id === deleting.id) : -1;
  const question = (
    <Dialog
      visible={deleting !== null}
      title={open.length > 1 && place >= 0 ? format(copy.removeOf, { index: place + 1, total: open.length }) : copy.removeOne}
      // What he has sent is before the teacher's eyes: «вернуть не получится» alone did not say that the homework is taken back with it (Лев).
      description={!withTeacher ? copy.removeNote : deleting !== null && options.isLastUnseen(deleting.id) ? copy.removeSentLast : copy.removeSent}
      confirmLabel={copy.remove}
      pendingLabel={copy.removing}
      cancelLabel={dict.topics.widgets.confirm.cancel}
      pending={state.removing}
      onConfirm={state.confirmDelete}
      onCancel={() => state.askDelete(null)}
      testID="homework-photo-delete"
    />
  );
  const sentNote = format(copy.sentNote, { next: keepTogether(copy.sentNoteNext) });

  return {
    open: (key) => {
      const mine = open.findIndex((photo) => keyOf(state, photo) === key);
      const index = mine >= 0 ? mine : sent.findIndex((photo) => attachedPhotoKey(state, photo) === key);
      if (index < 0) return;
      // An old refusal would close the viewer at once.
      state.dismissRemoveFailure();
      setShown({ group: mine >= 0 ? 'open' : 'sent', index });
    },
    takeOff: (key) => {
      const photo = open.find((entry) => keyOf(state, entry) === key);
      if (photo) takeOff(photo);
    },
    openChecked: (checkId, index) => setChecked({ checkId, index, visible: true }),
    isOpen: source.sheetOpen || source.preparing || shown !== null || deleting !== null || checked?.visible === true,
    windows: (
      <>
        <PhotoSourceSheet
          visible={source.sheetOpen}
          onClose={source.closeSheet}
          onSelect={source.select}
          // What of: whoever had never handed anything in pressed «Сдать фото» and read «Добавить фото».
          title={copy.titleOne}
          note={keepEnd(dict.student.solutionFiles.noName)}
          cameraAccessibilityLabel={dict.student.photos.takePhotoAria}
        />
        {source.cropSheet}
        <FileViewerModal
          visible={shown?.group === 'open'}
          files={open.map((photo) =>
            'attached' in photo ? fileOf(photo.attached) : { id: photo.unsent.key, originalName: photo.unsent.file.name, mimeType: photo.unsent.file.mimeType, localUri: photo.unsent.file.uri },
          )}
          initialIndex={shown?.index ?? 0}
          title={title}
          onRemove={handingIn ? undefined : (_file, index) => (open[index] ? takeOff(open[index]) : undefined)}
          // Asked over the viewer: the photo in question is in sight, and iOS opens a window only from the one on top.
          overlay={shown === null ? null : question}
          onClose={() => setShown(null)}
          testID="homework-photo-viewer"
        />
        <FileViewerModal
          visible={shown?.group === 'sent'}
          files={sent.map(fileOf)}
          initialIndex={shown?.index ?? 0}
          // The words it will have in the fold when the check is over.
          title={sentAt === null ? title : format(copy.handedInAt, { date: handedInMoment(sentAt, locale, zone) })}
          note={sentNote}
          onClose={() => setShown(null)}
          testID="homework-running-viewer"
        />
        {shown === null ? question : null}
        {batch && checked ? (
          <FileViewerModal
            visible={checked.visible}
            // The whole batch, also when the fold shows a part of it.
            files={batch.photos.map((photo) => ({ id: photo.fileId, originalName: photo.originalName, mimeType: photoMime(photo.originalName) }))}
            initialIndex={checked.index}
            title={format(copy.handedInAt, { date: handedInMoment(batch.sentAt, locale, zone) })}
            note={sentNote}
            onClose={() => setChecked({ ...checked, visible: false })}
            testID="homework-sent-viewer"
          />
        ) : null}
      </>
    ),
  };
}
