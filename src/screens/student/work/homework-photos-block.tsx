import { View } from 'react-native';

import type { AttachedPhoto } from '@/api/types';
import { PhotoGrid, type PhotoGridItem } from '@/components/files';
import { RetryWaitLine } from '@/components/retry-wait';
import { formatInZone } from '@/domain/dates';
import { format, plural, useI18n } from '@/i18n';
import { useIsOnline } from '@/services/network';
import { makeStyles } from '@/theme';
import { Notice, Text, TextButton } from '@/ui';

import { photoCounterShown } from './check-model';
import { handedInMoment } from './handed-in-moment';
import { attachedPhotoKey, type HomeworkPhotoWindows } from './use-homework-photo-windows';
import type { HomeworkPhotos } from './use-homework-photos';
import { PickProblemNotice } from './use-photo-source';

export type HomeworkPhotosBlockProps = {
  state: HomeworkPhotos;
  /** The photos open over the page and are taken off through them. */
  windows: Pick<HomeworkPhotoWindows, 'open' | 'takeOff'>;
  /** `limits.maxPhotosPerAssignment`. */
  maxPhotos: number;
  /** An AI checks them: at the limit these go first, then more. Without it there are no more: the limit is of the whole homework. */
  aiChecks: boolean;
  /**
   * What is attached is with the teacher, by days, the newest first (`photosByDay`); null — it waits for the hand-in. The days before the newest one are in
   * the fold at the end of the card (`HomeworkSentPhotos`).
   */
  withTeacher: readonly { at: string; photos: readonly AttachedPhoto[] }[] | null;
  /** What stands over the photos of one day: «Сдано {date}», or «Фото {date}» of those he may never have handed in (`wereLeftUnsent`). */
  handedInAt: (photos: readonly AttachedPhoto[]) => string;
  /** … and he has not looked at them yet: a screen reader hears that he will, and how it is told (102 · 10.8). */
  awaited: boolean;
  /** Nothing is attached and nothing ever was: of a homework that is done that is said. */
  isNone: boolean;
  nowMs: number;
  /** «Фото ко всему ДЗ»; of a homework with one number — «Фото решения». */
  title: string;
  /** When the running check was sent; null — none runs. */
  sentAt: string | null;
  /** The photos are being handed in and the server has not answered yet: nothing is added and nothing is taken off meanwhile. */
  handingIn: boolean;
  /** The pinned «Сдать фото» is locked by the same wait and says until when: once on a page is enough. */
  waitSaid: boolean;
  /** A button of the page says that a photo is being prepared; without one — a homework that is done, a check that runs — the plus does. */
  buttonSays: boolean;
};

/**
 * «Фото ко всему ДЗ» — the photo batch of a homework (docs/spec/03-student-homework-lesson.md §1 H2.a, H4;
 * 95-sync-student §2.2, S1): a grid of thumbnails with an "add" tile (camera first, then the gallery) and a question before a
 * photo is deleted. The title says what the photos are of: the card stands under the card of ONE number and was taken for its
 * own. The counter comes from six photos on. An upload is seen once by the spinner on its thumbnail and once, with the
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
 * What the teacher has is another group still (round 9): «Сдано сегодня, 16:42», the newest first — among twenty-five photos he looked whether the last one
 * had come —, and no ✕ on a tile: it can be taken off, but from the open photo, where the question says what it means. That the teacher sees them and that
 * the bell will tell is spoken with that line. Over it, under «Ещё не сдано», what
 * waits for his press.
 *
 * A photo that was to go up and has not stands dimmed with its own ✕, which asks as well (round 10), and ONE quiet line
 * says how many there are. Not red: nothing is broken and nothing is lost, it goes with the next press — «Загрузить» here, or the big
 * button. Red is a refusal of the server, with its reason and «Повторить»; it cannot be dismissed while such photos are there. Without the AI a shot
 * is held for the press (`notUploaded` does not have it): it stands like any other, and nothing is said of it.
 */
export function HomeworkPhotosBlock({ state, windows, maxPhotos, aiChecks, withTeacher, handedInAt, awaited, isNone, nowMs, title, sentAt, handingIn, waitSaid, buttonSays }: HomeworkPhotosBlockProps) {
  const styles = useStyles();
  const online = useIsOnline();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.photos;
  const copy = m.studentWork.photos;
  const { sent, waiting, unsent, notUploaded, shots, source, free, limit, deleting } = state;

  const attached = sent.length + waiting.length;
  const refused = unsent.some((photo) => photo.status === 'failed');
  const atLimit = attached + unsent.length >= maxPhotos;
  // Files that can never be sent are named in the same notice: «Повторить» will not bring them.
  const leftOut = source.problem?.tone === 'warning' ? source.problem.text : null;
  const refusal = [state.refusal ?? t.uploadFailed, ...state.rejected, leftOut].filter(Boolean).join(' ');

  const keyOf = (photo: AttachedPhoto) => attachedPhotoKey(state, photo);
  const tileOf = (photo: AttachedPhoto): PhotoGridItem => ({ key: keyOf(photo), fileId: photo.fileId, name: photo.originalName, localUri: shots[photo.fileId]?.uri });
  const taken = sent.map((photo): PhotoGridItem => ({ ...tileOf(photo), locked: true }));
  const newest = withTeacher?.[0];
  const others: PhotoGridItem[] = [
    ...(withTeacher ? [] : waiting).map((photo): PhotoGridItem => ({ ...tileOf(photo), locked: handingIn })),
    ...unsent.map(({ key, file, status }): PhotoGridItem => ({
      key,
      fileId: key,
      name: file.name,
      localUri: file.uri,
      locked: handingIn,
      uploading: status === 'sending',
      waiting: status === 'waiting' && notUploaded.some((photo) => photo.key === key),
      failed: status === 'failed',
    })),
  ];
  const running = sentAt !== null && sent.length > 0;
  /** Something is handed in, and something is not. */
  const twoGroups = (running || newest !== undefined) && others.length > 0;

  const grid = (photos: PhotoGridItem[], withAdd: boolean, testID: string) => (
    <PhotoGrid
      photos={photos}
      onOpen={(index) => windows.open(photos[index].key)}
      onRemove={(item) => windows.takeOff(item.key)}
      removingKey={state.removing && deleting ? keyOf(deleting) : null}
      // Ten of them are with the check: nothing can be added, and nothing is to be handed in.
      onAdd={withAdd && !(running && atLimit) ? source.openSheet : undefined}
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
  const withTeacherAt = newest && format(handedInAt(newest.photos), { date: handedInMoment(newest.at, locale, zone, { now: nowMs, days: dict.planner.common.days }) });
  const teacherGroup = newest ? (
    <>
      <Text
        variant="small"
        color="textMuted"
        accessibilityLabel={awaited ? `${withTeacherAt}. ${dict.student.check.byTeacherSent}` : undefined}
        style={twoGroups || running ? styles.second : undefined}
        testID="homework-photos-with-teacher-at"
      >
        {withTeacherAt}
      </Text>
      {grid(
        newest.photos.map((photo): PhotoGridItem => ({ ...tileOf(photo), locked: true })),
        !twoGroups && !running,
        twoGroups || running ? 'homework-photos-with-teacher' : 'homework-photos-grid',
      )}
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
      {isNone && others.length === 0 ? (
        <Text variant="small" color="textMuted" testID="homework-photos-none">
          {m.common.photos.noneHere}
        </Text>
      ) : null}
      {(running || newest) && !twoGroups ? null : grid(running ? others : [...taken, ...others], true, 'homework-photos-grid')}
      {sentGroup}
      {teacherGroup}
      {/* Why the add tile is off, for as long as it is — not inside the dismissible notice (90-addendum-1 A.3). */}
      {waitSaid ? null : <RetryWaitLine wait={limit} testID="homework-photos-wait" />}

      {atLimit && !running ? (
        // The limit is said when it is reached: it is why the add tile is switched off. «Сдай эти» under photos that had just been handed
        // in argued with «Сдано в 16:32» over them (Полина, round 6).
        <Text variant="small" color="textMuted" testID="homework-photos-limit">
          {format(aiChecks ? copy.limit : t.limitReachedTeacher, { max: maxPhotos })}
        </Text>
      ) : null}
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
