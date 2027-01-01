import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { FileViewerModal, PhotoGrid } from '@/components/files';
import { format, plural, useI18n } from '@/i18n';
import type { UnsentPhoto } from '@/services/unsent-photos';
import { makeStyles } from '@/theme';
import { BottomSheet, Button, Dialog } from '@/ui';

import { PickProblemNotice, type PickProblem } from './use-photo-source';

export type LessonSubmitSheetProps = {
  visible: boolean;
  /** Label of the problem the photos are for. */
  number: string;
  photos: readonly UnsentPhoto[];
  /** `limits.maxPhotosPerSubmission` (3). */
  maxPhotos: number;
  /** A picker is open or photos are being re-encoded. */
  preparing: boolean;
  /** The number whose solution is on its way: «Сдать на проверку» waits for it. Null — none. */
  sendingNumber: string | null;
  problem: PickProblem | null;
  onDismissProblem: () => void;
  onAddFromCamera: () => void;
  onAddFromLibrary: () => void;
  onRemove: (key: string) => void;
  onSend: () => void;
  onClose: () => void;
  /**
   * A window opened while the sheet is up — the crop of the photos added from it. iOS presents a modal only
   * from the window on top, so it is rendered inside this sheet's own.
   */
  overlay?: ReactNode;
};

/**
 * "Look before you send" step of a lesson submission (docs/spec/03-student-homework-lesson.md §1 L2
 * "Mobile translation", §7 Q15): the taken photos, a way to retake or add up to the limit (the add buttons
 * go away at the limit — no line explains it), and one button that hands them in, in the words of the homework: «Отправить» here and
 * «Сдать на проверку» there were taken for two different things (Кирилл, round 7). A press on a photo shows it on the whole screen, over
 * this window: whether the shot is readable cannot be seen on a thumbnail, and one that is not goes into the bin right there — after
 * the question of the homework, like its ✕ here: nothing brings a shot back, and the next one comes under the finger (Артём, round 10). Closed, the window keeps the shots (`@/services/unsent-photos`). On the site
 * picking files submits at once; with a camera a blurred shot would burn one of the hourly checks.
 */
export function LessonSubmitSheet({
  visible,
  number,
  photos,
  maxPhotos,
  preparing,
  sendingNumber,
  problem,
  onDismissProblem,
  onAddFromCamera,
  onAddFromLibrary,
  onRemove,
  onSend,
  onClose,
  overlay,
}: LessonSubmitSheetProps) {
  const styles = useStyles();
  const { dict, m, locale } = useI18n();
  const ready = photos.length > 0 ? plural(locale, photos.length, m.studentWork.check.submitForms) : m.studentWork.lesson.submit;
  const canAdd = photos.length < maxPhotos;
  const title = format(dict.student.lessonView.camera.title, { number });
  const [shown, setShown] = useState<number | null>(null);
  /** The shot the question is about. */
  const [askedKey, setAskedKey] = useState<string | null>(null);
  const place = askedKey === null ? -1 : photos.findIndex((photo) => photo.key === askedKey);
  const copy = m.studentWork.photos;
  const question = (
    <Dialog
      visible={place >= 0}
      title={photos.length > 1 && place >= 0 ? format(copy.removeOf, { index: place + 1, total: photos.length }) : copy.removeOne}
      description={copy.removeNote}
      confirmLabel={copy.remove}
      cancelLabel={dict.topics.widgets.confirm.cancel}
      onConfirm={() => {
        // The viewer goes on to the neighbour; without one there is nothing to look at.
        if (photos.length === 1) setShown(null);
        setAskedKey(null);
        if (askedKey !== null) onRemove(askedKey);
      }}
      onCancel={() => setAskedKey(null)}
      testID="lesson-preview-delete"
    />
  );

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      closeLabel={m.common.actions.close}
      title={title}
      footer={
        <Button
          label={sendingNumber === null ? ready : format(m.studentWork.preview.sendingOther, { number: sendingNumber })}
          leftIcon="send"
          loading={sendingNumber !== null}
          disabled={photos.length === 0 || preparing}
          onPress={onSend}
          fullWidth
          testID="lesson-preview-send"
        />
      }
      testID="lesson-preview"
    >
      <View style={styles.content}>
        {problem ? <PickProblemNotice problem={problem} onDismiss={onDismissProblem} /> : null}
        <PhotoGrid
          photos={photos.map(({ key, file }) => ({ key, fileId: key, name: file.name, localUri: file.uri }))}
          onOpen={setShown}
          onRemove={(photo) => setAskedKey(photo.key)}
          testID="lesson-preview-grid"
        />
        {canAdd ? (
          <View style={styles.add}>
            <Button
              label={m.common.photos.takePhoto}
              variant="outline"
              leftIcon="camera"
              loading={preparing}
              onPress={onAddFromCamera}
              style={styles.action}
              testID="lesson-preview-camera"
            />
            <Button
              label={m.common.photos.chooseFromGallery}
              variant="outline"
              leftIcon="image"
              disabled={preparing}
              onPress={onAddFromLibrary}
              style={styles.action}
              testID="lesson-preview-library"
            />
          </View>
        ) : null}
      </View>
      <FileViewerModal
        visible={shown !== null}
        files={photos.map(({ key, file }) => ({ id: key, originalName: file.name, mimeType: file.mimeType, localUri: file.uri }))}
        initialIndex={shown ?? 0}
        title={title}
        onRemove={(file) => setAskedKey(file.id)}
        // Over the photo in question: iOS opens a window only from the one on top.
        overlay={shown === null ? null : question}
        onClose={() => setShown(null)}
        testID="lesson-preview-viewer"
      />
      {shown === null ? question : null}
      {overlay}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  content: { gap: t.space.md },
  add: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.md },
  // Wide enough for «Выбрать из галереи»: on a phone the two buttons stack, on a tablet they share a row.
  action: { flexGrow: 1, flexBasis: 220 },
}));
