import { useState } from 'react';
import { View } from 'react-native';

import type { AttachedPhoto } from '@/api/types';
import { FileViewerModal, PhotoGrid, PhotoSourceSheet, type PhotoGridItem } from '@/components/files';
import { RetryWaitLine } from '@/components/retry-wait';
import { formatInZone } from '@/domain/dates';
import { keepTogether } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';
import { useIsOnline } from '@/services/network';
import type { UnsentPhoto } from '@/services/unsent-photos';
import { makeStyles } from '@/theme';
import { Dialog, Notice, Text, TextButton } from '@/ui';

import { photoCounterShown } from './check-model';
import { handedInMoment } from './handed-in-moment';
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
  /** The photos are being handed in and the server has not answered yet: nothing is added and nothing is taken off meanwhile. */
  handingIn: boolean;
  /** The pinned «Сдать фото» is locked by the same wait and says until when: once on a page is enough. */
  waitSaid: boolean;
  /** A button of the page says that a photo is being prepared; without one — a homework that is done, a check that runs — the plus does. */
  buttonSays: boolean;
};

/** A photo that is not handed in: attached already, or on the phone alone. */
type OpenPhoto = { attached: AttachedPhoto } | { unsent: UnsentPhoto };

/**
 * «Фото ко всему ДЗ» — the photo batch of a homework (docs/spec/03-student-homework-lesson.md §1 H2.a, H4;
 * 95-sync-student §2.2, S1): a grid of thumbnails with an "add" tile (camera first, then the gallery) and a question before a
 * photo is deleted. The title says what the photos are of: the card stands under the card of ONE number and was taken for its
 * own. The counter comes near the limit only. An upload is seen once by the spinner on its thumbnail and once, with the
 * percentage, on the button of the page: a third sign here made the card jump.
 *
 * A photo that has not been handed in opens over the page with a bin, all of them in one row, wherever they lie: whether it is the
 * right one to take off is seen there, not on a thumbnail. The question stands over it, and the photo is called by its place — nobody
 * knows it as «photo-4.jpg». A handed-in one opens the same way and says under it why there is no bin.
 *
 * While a check runs there are two groups: «Ещё не сдано» with the photos it does not have, if there are any, and «Сдано в 17:52» with
 * those it has taken (the server keeps its snapshot of them, so nothing would be deleted). In one row they differed by a ✕ alone (Вера).
 * The ones that wait for him come first: under them everything that is handed in stands together, the fold of the earlier batches too —
 * between the two they parted it into three heaps (Даша).
 *
 * A photo the server has not got yet stands dimmed with its own ✕ (no question: nothing on the server is deleted), and ONE quiet line
 * says how many there are. Not red: nothing is broken and nothing is lost, it goes with the next press — «Загрузить» here, or the big
 * button. Red is a refusal of the server, with its reason and «Повторить»; it cannot be dismissed while such photos are there.
 */
export function HomeworkPhotosBlock({ state, maxPhotos, manyNumbers, sentAt, handingIn, waitSaid, buttonSays }: HomeworkPhotosBlockProps) {
  const styles = useStyles();
  const online = useIsOnline();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.photos;
  const copy = m.studentWork.photos;
  const { sent, waiting, unsent, shots, source, free, limit, deleting } = state;

  const attached = sent.length + waiting.length;
  const notUploaded = unsent.filter((photo) => photo.status === 'waiting' || photo.status === 'failed');
  const refused = unsent.some((photo) => photo.status === 'failed');
  const atLimit = attached + unsent.length >= maxPhotos;
  // Files that can never be sent are named in the same notice: «Повторить» will not bring them.
  const leftOut = source.problem?.tone === 'warning' ? source.problem.text : null;
  const refusal = [state.refusal ?? t.uploadFailed, ...state.rejected, leftOut].filter(Boolean).join(' ');

  // A photo of this visit is the shot that has been standing here since it was taken: the same tile, the same picture.
  const keyOf = (photo: AttachedPhoto) => shots[photo.fileId]?.key ?? photo.id;
  const tileOf = (photo: AttachedPhoto): PhotoGridItem => ({ key: keyOf(photo), fileId: photo.fileId, name: photo.originalName, localUri: shots[photo.fileId]?.uri });
  const taken = sent.map((photo): PhotoGridItem => ({ ...tileOf(photo), locked: true }));
  const others: PhotoGridItem[] = [
    ...waiting.map((photo): PhotoGridItem => ({ ...tileOf(photo), locked: handingIn })),
    ...unsent.map(({ key, file, status }): PhotoGridItem => ({
      key,
      fileId: key,
      name: file.name,
      localUri: file.uri,
      locked: handingIn,
      uploading: status === 'sending',
      waiting: status === 'waiting',
      failed: status === 'failed',
    })),
  ];
  const running = sentAt !== null && sent.length > 0;
  const twoGroups = running && others.length > 0;

  // ── over the page

  // In the order of their tiles, but one that is on its way: it cannot be taken off, and a moment later it is one of them.
  const open: OpenPhoto[] = [...waiting.map((photo) => ({ attached: photo })), ...unsent.flatMap((photo) => (photo.status === 'sending' ? [] : [{ unsent: photo }]))];
  const openKeys = open.map((photo) => ('attached' in photo ? keyOf(photo.attached) : photo.unsent.key));
  const fileOf = (photo: AttachedPhoto) => ({ id: photo.fileId, originalName: photo.originalName, mimeType: photo.mimeType, localUri: shots[photo.fileId]?.uri });
  const title = manyNumbers ? copy.titleAll : copy.titleOne;
  /** The photo the viewer opens on, by its place among those of its group. */
  const [shown, setShown] = useState<{ group: 'sent' | 'open'; index: number } | null>(null);
  // The last one has been taken off, or a refusal has something to say under the viewer.
  if (shown !== null && ((shown.group === 'open' ? open : sent).length === 0 || state.removeFailure)) setShown(null);
  const openTile = (item: PhotoGridItem) => {
    const mine = openKeys.indexOf(item.key);
    const index = mine >= 0 ? mine : sent.findIndex((photo) => keyOf(photo) === item.key);
    if (index < 0) return;
    // An old refusal would close the viewer at once.
    state.dismissRemoveFailure();
    setShown({ group: mine >= 0 ? 'open' : 'sent', index });
  };
  const takeOff = (photo: OpenPhoto) => {
    if ('attached' in photo) return state.askDelete(photo.attached);
    // The viewer goes on to the neighbour; without one there is nothing to look at.
    if (open.length === 1) setShown(null);
    state.removeUnsent(photo.unsent.key);
  };

  // «Убрать фото 2 из 3?»: the place is looked up by id in the current batch, so a batch that changed while the question is open
  // still names the right one.
  const place = deleting ? open.findIndex((photo) => 'attached' in photo && photo.attached.id === deleting.id) : -1;
  const question = (
    <Dialog
      visible={deleting !== null}
      title={open.length > 1 && place >= 0 ? format(copy.removeOf, { index: place + 1, total: open.length }) : copy.removeOne}
      description={copy.removeNote}
      confirmLabel={copy.remove}
      pendingLabel={copy.removing}
      cancelLabel={dict.topics.widgets.confirm.cancel}
      pending={state.removing}
      onConfirm={state.confirmDelete}
      onCancel={() => state.askDelete(null)}
      testID="homework-photo-delete"
    />
  );

  const grid = (photos: PhotoGridItem[], withAdd: boolean, testID: string) => (
    <PhotoGrid
      photos={photos}
      onOpen={(index) => openTile(photos[index])}
      onRemove={(item) => {
        const photo = open[openKeys.indexOf(item.key)];
        if (photo) takeOff(photo);
      }}
      removingKey={state.removing && deleting ? keyOf(deleting) : null}
      onAdd={withAdd ? source.openSheet : undefined}
      addDisabled={free === 0 || limit.waiting || handingIn}
      addBusy={source.preparing && !buttonSays}
      testID={testID}
    />
  );

  const sentGroup = running ? (
    <>
      <Text variant="small" color="textMuted" style={twoGroups ? styles.second : undefined} testID="homework-photos-sent-at">
        {format(copy.sentAt, { time: formatInZone(sentAt, 'time', locale, zone) ?? '' })}
      </Text>
      {grid(taken, !twoGroups, twoGroups ? 'homework-photos-sent' : 'homework-photos-grid')}
    </>
  ) : null;

  return (
    <View style={styles.block} testID="homework-photos">
      <View style={styles.head}>
        <Text
          variant="bodyBold"
          accessibilityRole="header"
          // How many are attached is seen by the thumbnails; a screen reader hears it with the title.
          accessibilityLabel={attached > 0 ? `${title}. ${format(copy.counterA11y, { count: attached, max: maxPhotos })}` : title}
          style={styles.titles}
        >
          {title}
        </Text>
        {photoCounterShown(attached + unsent.length, maxPhotos) ? (
          // A neutral fact: plain grey text, not a chip.
          <Text variant="small" color="textMuted" tabular accessibilityElementsHidden importantForAccessibility="no" testID="homework-photos-counter">
            {format(copy.counter, { count: attached + unsent.length, max: maxPhotos })}
          </Text>
        ) : null}
      </View>

      {state.removeFailure ? (
        <Notice
          tone="error"
          title={copy.notRemoved}
          text={state.removeFailure.reason ?? undefined}
          onDismiss={state.dismissRemoveFailure}
          dismissLabel={m.common.actions.close}
          testID="homework-photos-error"
        />
      ) : null}
      {!refused && state.rejected.length > 0 ? (
        <Notice tone="warning" text={state.rejected.join(' ')} onDismiss={state.dismissRejected} dismissLabel={m.common.actions.close} testID="homework-photos-rejected" />
      ) : null}
      {source.problem && !(refused && leftOut) ? (
        <PickProblemNotice problem={source.problem} onDismiss={source.clearProblem} testID="homework-photos-pick-problem" />
      ) : null}

      {twoGroups ? (
        <Text variant="small" color="label" testID="homework-photos-not-sent">
          {copy.notHandedIn}
        </Text>
      ) : null}

      {refused ? (
        <Notice
          tone="error"
          title={plural(locale, notUploaded.length, copy.notUploadedForms)}
          text={refusal}
          // Spoken once by the batch itself, when a request fails.
          announcement={null}
          action={<TextButton label={t.retryUpload} tone="danger" disabled={state.uploading || limit.waiting || handingIn} onPress={state.upload} testID="homework-photos-retry" />}
          testID="homework-photos-unsent"
        />
      ) : notUploaded.length > 0 ? (
        <View style={styles.waiting} testID="homework-photos-waiting">
          <Text variant="small" color="textMuted">
            {plural(locale, notUploaded.length, copy.notUploadedForms)}
          </Text>
          {/* Without the internet there is nothing to press: the strip on top says so. */}
          {online && !handingIn ? <TextButton label={copy.upload} disabled={state.uploading || limit.waiting} onPress={state.upload} testID="homework-photos-upload" /> : null}
        </View>
      ) : null}
      {running && !twoGroups ? null : grid(running ? others : [...taken, ...others], true, 'homework-photos-grid')}
      {sentGroup}
      {/* Why the add tile is off, for as long as it is — not inside the dismissible notice (90-addendum-1 A.3). */}
      {waitSaid ? null : <RetryWaitLine wait={limit} testID="homework-photos-wait" />}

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
        note={format(copy.sentNote, { next: keepTogether(copy.sentNoteNext) })}
        onClose={() => setShown(null)}
        testID="homework-running-viewer"
      />
      {shown === null ? question : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  titles: { flex: 1, minWidth: 0 },
  // The caption of the second group is of what stands under it, not over it.
  second: { marginTop: t.space.xs },
  waiting: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.space.sm, rowGap: t.space.xxs },
}));
