import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { errorText, hasErrorCode, qk, useApi } from '@/api';
import type { AttachedPhoto, GetHomeworkResponse } from '@/api/types';
import { PhotoGrid, PhotoSourceSheet, photoPlaceLabel, type PhotoGridItem } from '@/components/files';
import { RetryWaitLine, useRetryWait } from '@/components/retry-wait';
import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { makeStyles } from '@/theme';
import { Dialog, Notice, ProgressBar, Text, TextButton } from '@/ui';

import { applyDeletedPhoto, freePhotoSlots } from './logic';
import { mergeLocalWrite } from './merge-local-write';
import { usePhotoBatch } from './use-photo-batch';
import { PickProblemNotice, usePhotoSource } from './use-photo-source';

export type HomeworkPhotosBlockProps = {
  assignmentId: string;
  /** Current batch, oldest first. */
  photos: AttachedPhoto[];
  /** `limits.maxPhotosPerAssignment`. */
  maxPhotos: number;
  /** The homework is gone (`404 homeworkNotFound`): the screen leaves. */
  onGone: () => void;
};

/**
 * «Фото решений» — the photo batch of a homework (docs/spec/03-student-homework-lesson.md §1 H2.a, H4;
 * 95-sync-student §2.2, S1): a grid of thumbnails with an "add" tile (camera first, then the gallery), the counter
 * «3/10», the real upload percentage, and a confirmation before a photo is deleted. No instructions under the grid.
 *
 * A photo that was not sent stays in the grid with a red edge and its own ✕ (no question: nothing on the server is
 * deleted), and ONE notice says how many, why, and offers «Повторить». It cannot be dismissed while such photos are
 * there, or the only way to send them would go with it.
 */
export function HomeworkPhotosBlock({ assignmentId, photos, maxPhotos, onGone }: HomeworkPhotosBlockProps) {
  const styles = useStyles();
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const { dict, m, locale } = useI18n();
  const t = dict.student.photos;
  const confirm = dict.topics.widgets.confirm;
  const detailKey = qk('studentWork', 'getHomework', assignmentId);

  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AttachedPhoto | null>(null);
  // Upload and delete share one per-user bucket (60 / 60 s).
  const limit = useRetryWait();
  const batch = usePhotoBatch({ assignmentId, limit, onGone });

  const remove = useMutation({
    mutationFn: (photo: AttachedPhoto) => api.studentWork.deleteHomeworkPhoto(assignmentId, photo.id),
    onMutate: () => setError(null),
    onSuccess: (result, photo) => {
      mergeLocalWrite<GetHomeworkResponse>(queryClient, detailKey, (detail) =>
        applyDeletedPhoto(detail, photo.id, result.photosCount),
      );
      void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'listHomeworks') });
    },
    onError: (failure) => {
      setError(errorText(failure, t.deleteFailed));
      limit.note(failure);
      // The photo is already gone (deleted on another device, consumed by a finished check).
      if (hasErrorCode(failure, 'photoNotFound')) void queryClient.invalidateQueries({ queryKey: detailKey });
    },
    // On an error the dialog closes too and the notice of the block carries the message (03 §1 H4).
    onSettled: () => setDeleting(null),
  });

  const { uploading, progress, added } = batch;
  const unsent = batch.photos.filter((photo) => photo.status === 'failed');
  // Photos on their way and photos that were not sent take places too: sent again, they must still fit.
  const free = freePhotoSlots(maxPhotos, photos.length, batch.photos.length);
  const atLimit = photos.length >= maxPhotos;
  const source = usePhotoSource(free, (files) => {
    setError(null);
    batch.add(files);
  });
  // Files that can never be sent are named in the same notice: «Повторить» will not bring them.
  const leftOut = source.problem?.tone === 'warning' ? source.problem.text : null;
  const unsentReason = [batch.failure ?? t.uploadFailed, ...batch.rejected, leftOut].filter(Boolean).join(' ');

  const items: PhotoGridItem[] = [
    ...photos.map((photo) => ({ key: photo.id, fileId: photo.fileId, name: photo.originalName })),
    ...batch.photos.map(({ key, file, status }) => ({
      key,
      fileId: key,
      name: file.name,
      localUri: file.uri,
      uploading: status === 'sending',
      failed: status === 'failed',
    })),
  ];

  const openPhoto = (index: number) => {
    if (index >= photos.length) return;
    navigation.openFiles(
      photos.map((photo) => ({ id: photo.fileId, originalName: photo.originalName, mimeType: photo.mimeType })),
      { initialIndex: index, title: dict.student.photos.title },
    );
  };

  const counter = format(m.common.numbers.doneOf, { done: photos.length, total: maxPhotos });

  // The dialog names the photo («Фото 2 из 3, IMG_2.jpg»): its place is looked up by id in the current
  // batch, so a batch that changed while the dialog is open still names the right one.
  const deletingIndex = deleting ? photos.findIndex((photo) => photo.id === deleting.id) : -1;
  const deleteDescription =
    deleting && deletingIndex >= 0
      ? `${t.deleteDescription} ${photoPlaceLabel(m.common.photos.photoOf, deletingIndex, photos.length, deleting.originalName)}`
      : t.deleteDescription;

  return (
    <View style={styles.block} testID="homework-photos">
      <View style={styles.head}>
        <Text variant="bodyBold" accessibilityRole="header" style={styles.titles}>
          {t.title}
        </Text>
        {/* A neutral fact: plain grey text, not a chip. */}
        <Text
          variant="small"
          color="textMuted"
          tabular
          accessibilityLabel={format(m.studentWork.photos.counterA11y, { count: photos.length, max: maxPhotos })}
        >
          {counter}
        </Text>
      </View>

      {error ? (
        <Notice tone="error" text={error} onDismiss={() => setError(null)} dismissLabel={m.common.actions.close} testID="homework-photos-error" />
      ) : null}
      {unsent.length > 0 ? (
        <Notice
          tone="error"
          title={plural(locale, unsent.length, t.notSentForms)}
          text={unsentReason}
          // Spoken once by the batch itself, when a request fails.
          announcement={null}
          action={
            <TextButton
              label={t.retryUpload}
              tone="danger"
              disabled={uploading || limit.waiting}
              onPress={batch.retry}
              testID="homework-photos-retry"
            />
          }
          testID="homework-photos-unsent"
        />
      ) : batch.rejected.length > 0 ? (
        <Notice
          tone="warning"
          text={batch.rejected.join(' ')}
          onDismiss={batch.dismissRejected}
          dismissLabel={m.common.actions.close}
          testID="homework-photos-rejected"
        />
      ) : null}
      {source.problem && !(unsent.length > 0 && leftOut) ? (
        <PickProblemNotice problem={source.problem} onDismiss={source.clearProblem} testID="homework-photos-pick-problem" />
      ) : null}

      <PhotoGrid
        photos={items}
        onOpen={openPhoto}
        onRemove={(item) => {
          if (item.failed) return batch.removeFailed(item.key);
          const photo = photos.find((candidate) => candidate.id === item.key);
          if (photo) setDeleting(photo);
        }}
        removingKey={remove.isPending ? (deleting?.id ?? null) : null}
        onAdd={source.openSheet}
        // The tile carries the state, like the site's dropzone title: uploading → "added" for a moment → idle.
        addLabel={
          uploading ? t.uploading : source.preparing ? m.common.photos.preparing : added ? m.studentWork.photos.added : undefined
        }
        addDisabled={free === 0 || limit.waiting}
        addBusy={uploading || source.preparing}
        testID="homework-photos-grid"
      />
      {/* Why the add tile is off, for as long as it is — not inside the dismissible notice (90-addendum-1 A.3). */}
      <RetryWaitLine wait={limit} testID="homework-photos-wait" />

      {progress !== null ? (
        <ProgressBar
          value={progress}
          transition="linear"
          accessibilityLabel={format(m.studentWork.photos.uploadProgressA11y, { percent: progress })}
        />
      ) : null}

      {atLimit ? (
        // The limit is said when it is reached: it is why the add tile is switched off.
        <Text variant="small" color="textMuted" testID="homework-photos-limit">
          {format(t.limitReached, { max: maxPhotos })}
        </Text>
      ) : null}

      <PhotoSourceSheet
        visible={source.sheetOpen}
        onClose={source.closeSheet}
        onSelect={source.select}
        title={m.common.photos.add}
        cameraAccessibilityLabel={dict.student.photos.takePhotoAria}
      />
      {source.cropSheet}

      <Dialog
        visible={deleting !== null}
        kicker={confirm.kicker}
        title={t.deleteTitle}
        description={deleteDescription}
        confirmLabel={confirm.confirm}
        pendingLabel={confirm.pending}
        cancelLabel={confirm.cancel}
        pending={remove.isPending}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting);
        }}
        onCancel={() => setDeleting(null)}
        testID="homework-photo-delete"
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  titles: { flex: 1, minWidth: 0 },
}));
