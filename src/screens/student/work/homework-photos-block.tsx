import { View } from 'react-native';

import type { AttachedPhoto } from '@/api/types';
import { PhotoGrid, PhotoSourceSheet, photoPlaceLabel, type PhotoGridItem } from '@/components/files';
import { RetryWaitLine } from '@/components/retry-wait';
import { formatInZone } from '@/domain/dates';
import { format, plural, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { makeStyles } from '@/theme';
import { Dialog, Notice, ProgressBar, Text, TextButton } from '@/ui';

import { photoCounterShown } from './check-model';
import type { HomeworkPhotos } from './use-homework-photos';
import { PickProblemNotice } from './use-photo-source';

export type HomeworkPhotosBlockProps = {
  state: HomeworkPhotos;
  /** `limits.maxPhotosPerAssignment`. */
  maxPhotos: number;
  /** The homework has several numbers: the title says that the photos are of all of them. */
  manyNumbers: boolean;
  /** When the running check was sent; null — none runs. */
  sentAt: string | null;
  /** The pinned «Сдать фото» is locked by the same wait and says until when: once on a page is enough. */
  waitSaid: boolean;
};

/**
 * «Фото ко всему ДЗ» — the photo batch of a homework (docs/spec/03-student-homework-lesson.md §1 H2.a, H4;
 * 95-sync-student §2.2, S1): a grid of thumbnails with an "add" tile (camera first, then the gallery), the real upload
 * percentage, and a confirmation before a photo is deleted. The title says what the photos are of: the card stands under the
 * card of ONE number and was taken for its own. The counter comes near the limit only.
 *
 * While a check runs, the photos it has taken stand under «Отправлены в 16:36» without a ✕ (the server keeps its snapshot of
 * them, so nothing would be deleted); the ones added since stand after them with theirs.
 *
 * A photo that was not sent stays in the grid with a red edge and its own ✕ (no question: nothing on the server is
 * deleted), and ONE notice says how many, why, and offers «Повторить». It cannot be dismissed while such photos are
 * there, or the only way to send them would go with it.
 */
export function HomeworkPhotosBlock({ state, maxPhotos, manyNumbers, sentAt, waitSaid }: HomeworkPhotosBlockProps) {
  const styles = useStyles();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.photos;
  const copy = m.studentWork.photos;
  const confirm = dict.topics.widgets.confirm;
  const { photos, sent, batch, source, free, limit, deleting } = state;

  const { uploading, progress, added } = batch;
  const unsent = batch.photos.filter((photo) => photo.status === 'failed');
  const atLimit = photos.length >= maxPhotos;
  // Files that can never be sent are named in the same notice: «Повторить» will not bring them.
  const leftOut = source.problem?.tone === 'warning' ? source.problem.text : null;
  const unsentReason = [batch.failure ?? t.uploadFailed, ...batch.rejected, leftOut].filter(Boolean).join(' ');

  const items: PhotoGridItem[] = [
    ...photos.map((photo, index) => ({ key: photo.id, fileId: photo.fileId, name: photo.originalName, locked: index < sent.length })),
    ...batch.photos.map(({ key, file, status }) => ({
      key,
      fileId: key,
      name: file.name,
      localUri: file.uri,
      uploading: status === 'sending',
      failed: status === 'failed',
    })),
  ];

  const title = manyNumbers ? copy.titleAll : copy.titleOne;
  const openPhoto = (index: number) => {
    if (index >= photos.length) return;
    navigation.openFiles(
      photos.map((photo) => ({ id: photo.fileId, originalName: photo.originalName, mimeType: photo.mimeType })),
      { initialIndex: index, title },
    );
  };

  // The dialog names the photo («Фото 2 из 3, IMG_2.jpg»): its place is looked up by id in the current
  // batch, so a batch that changed while the dialog is open still names the right one.
  const placeOf = (photo: AttachedPhoto) => photos.findIndex((candidate) => candidate.id === photo.id);
  const deleteDescription =
    deleting && placeOf(deleting) >= 0
      ? `${t.deleteDescription} ${photoPlaceLabel(m.common.photos.photoOf, placeOf(deleting), photos.length, deleting.originalName)}`
      : t.deleteDescription;

  return (
    <View style={styles.block} testID="homework-photos">
      <View style={styles.head}>
        <Text
          variant="bodyBold"
          accessibilityRole="header"
          // How many are attached is seen by the thumbnails; a screen reader hears it with the title.
          accessibilityLabel={photos.length > 0 ? `${title}. ${format(copy.counterA11y, { count: photos.length, max: maxPhotos })}` : title}
          style={styles.titles}
        >
          {title}
        </Text>
        {photoCounterShown(photos.length, maxPhotos) ? (
          // A neutral fact: plain grey text, not a chip.
          <Text variant="small" color="textMuted" tabular accessibilityElementsHidden importantForAccessibility="no" testID="homework-photos-counter">
            {format(copy.counter, { count: photos.length, max: maxPhotos })}
          </Text>
        ) : null}
      </View>

      {state.error ? (
        <Notice tone="error" text={state.error} onDismiss={state.dismissError} dismissLabel={m.common.actions.close} testID="homework-photos-error" />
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

      {sentAt && sent.length > 0 ? (
        <Text variant="small" color="textMuted" testID="homework-photos-sent-at">
          {format(copy.sentAt, { time: formatInZone(sentAt, 'time', locale, zone) ?? '' })}
        </Text>
      ) : null}
      <PhotoGrid
        photos={items}
        onOpen={openPhoto}
        onRemove={(item) => {
          if (item.failed) return batch.removeFailed(item.key);
          const photo = photos.find((candidate) => candidate.id === item.key);
          if (photo) state.askDelete(photo);
        }}
        removingKey={state.removing ? (deleting?.id ?? null) : null}
        onAdd={source.openSheet}
        // The tile carries the state, like the site's dropzone title: uploading → "added" for a moment → idle.
        addLabel={uploading ? t.uploading : source.preparing ? m.common.photos.preparing : added ? copy.added : undefined}
        addDisabled={free === 0 || limit.waiting}
        addBusy={uploading || source.preparing}
        testID="homework-photos-grid"
      />
      {/* Why the add tile is off, for as long as it is — not inside the dismissible notice (90-addendum-1 A.3). */}
      {waitSaid ? null : <RetryWaitLine wait={limit} testID="homework-photos-wait" />}

      {progress !== null ? (
        <ProgressBar value={progress} transition="linear" accessibilityLabel={format(copy.uploadProgressA11y, { percent: progress })} />
      ) : null}

      {atLimit ? (
        // The limit is said when it is reached: it is why the add tile is switched off.
        <Text variant="small" color="textMuted" testID="homework-photos-limit">
          {format(copy.limit, { max: maxPhotos })}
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
        title={t.deleteTitle}
        description={deleteDescription}
        confirmLabel={confirm.confirm}
        pendingLabel={confirm.pending}
        cancelLabel={confirm.cancel}
        pending={state.removing}
        onConfirm={state.confirmDelete}
        onCancel={() => state.askDelete(null)}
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
