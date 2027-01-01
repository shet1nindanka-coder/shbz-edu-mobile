import { useEffect, useRef } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { AttachedPhoto, StudentHomeworkGalleryDto } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { PhotoGrid } from '@/components/files';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Text, TextButton } from '@/ui';

import { handedInMoment } from './handed-in-moment';
import { GALLERY_COLLAPSED_LIMIT, collapseGallery, isCheckRunning } from './logic';

/** In a row of a tablet: the number on the sheet is to be told by the tile (Саша); the 52 points of a phone are for its room. */
const TABLET_COLUMNS = 4;

/** What is unfolded: kept by the owner, for a tablet that is turned or split draws the page anew. */
export type SentPhotosFold = { open: boolean; expanded: boolean };

type Heap = { id: string; at: string; caption: string; photos: { key: string; fileId: string; name: string; open: () => void }[] };

export type HomeworkSentPhotosProps = {
  gallery: StudentHomeworkGalleryDto;
  /** Files that are attached now: a check that broke off has left them there, and they stand above (the site's rule: a photo is shown once). */
  attached: ReadonlySet<string>;
  /** The homework is open, or newer photos stand right above: what lies in the fold was handed in before. */
  before: boolean;
  /** What stands over the photos of `earlier`, as in `HomeworkPhotosBlock`. */
  handedInAt: (photos: readonly AttachedPhoto[]) => string;
  /** The photos the teacher has of the days before the newest one (`photosByDay`): still attached, so they open with their bin. */
  earlier: readonly { at: string; photos: readonly AttachedPhoto[] }[];
  /** The key under which a photo of `earlier` opens. */
  keyOf: (photo: AttachedPhoto) => string;
  nowMs: number;
  fold: SentPhotosFold;
  onFold: (next: SentPhotosFold) => void;
  /** Opens a photo of a batch over the page. */
  onOpen: (checkId: string, index: number) => void;
  onOpenEarlier: (key: string) => void;
  /** Brings the opened fold in sight: it stands at the end of the page, under the pinned button (`useScrollTo`). */
  reveal: (target: ViewInstance | null) => void;
};

/**
 * «Сдано раньше (2)» — of a homework that is done «Сданные фото (2)» — at the end of the photo card (site `components/homework-photo-gallery.tsx`, student variant): a finished
 * check takes its photos off the homework, so they are kept here, batch by batch — «Сдано сегодня, 18:00 · проверено», the words that stood over them. The
 * batch of a running check is not one of them yet: it stands above, under «Сдано в 16:41». What is over is folded: open, the
 * old photos stood between the new one and the button and were taken for it. The first 12 photos, then «Показать все». A tap opens
 * the photo over its batch (`useHomeworkPhotoWindows`), and the viewer says when that was handed in and, where one looks for the bin,
 * that it stays. Nothing is shown while no batch has been checked.
 *
 * Without the AI nothing leaves the homework: what he sent before the day of his last photo lies here as well, «Сдано 24 декабря», in one fold with the
 * batches — two folds of old photos would be one riddle more.
 */
export function HomeworkSentPhotos({ gallery, attached, before, handedInAt, earlier, keyOf, nowMs, fold: { open, expanded }, onFold, onOpen, onOpenEarlier, reveal }: HomeworkSentPhotosProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.photos.gallery;
  const copy = m.studentWork.photos;

  const fold = useRef<ViewInstance>(null);
  const revealRef = useRef(reveal);
  useEffect(() => {
    revealRef.current = reveal;
  });
  // Open already as the page is drawn anew: nobody has just pressed it.
  const wasOpen = useRef(open);
  useEffect(() => {
    // Once the photos have been laid out under the row.
    if (open && !wasOpen.current) revealRef.current(fold.current);
    wasOpen.current = open;
  }, [open]);

  /** «сегодня, 16:31», as over the photos on the page: of the fold alone one had to count the days back (round 10). */
  const momentOf = (at: string) => handedInMoment(at, locale, zone, { now: nowMs, days: dict.planner.common.days });
  const checked = gallery.checked.flatMap((batch): Heap[] => {
    if (isCheckRunning(batch.status)) return [];
    // The viewer counts the photos of a batch by their places in it: they keep them.
    const photos = batch.photos.flatMap(({ fileId, originalName }, index) =>
      attached.has(fileId) ? [] : [{ key: `${batch.checkId}-${index}`, fileId, name: originalName, open: () => onOpen(batch.checkId, index) }],
    );
    const caption = format(batch.status === 'DONE' ? copy.batchChecked : copy.batchFailed, { date: momentOf(batch.sentAt) });
    return photos.length > 0 ? [{ id: batch.checkId, at: batch.sentAt, caption, photos }] : [];
  });
  const ofTeacher = earlier.map(({ at, photos }): Heap => ({
    id: at,
    at,
    caption: format(handedInAt(photos), { date: momentOf(at) }),
    photos: photos.map((photo) => ({ key: keyOf(photo), fileId: photo.fileId, name: photo.originalName, open: () => onOpenEarlier(keyOf(photo)) })),
  }));
  const heaps = [...checked, ...ofTeacher].sort((left, right) => Date.parse(right.at) - Date.parse(left.at));
  if (heaps.length === 0) return null;

  const total = heaps.reduce((sum, heap) => sum + heap.photos.length, 0);
  const shown = expanded ? heaps : collapseGallery(heaps, GALLERY_COLLAPSED_LIMIT);
  return (
    <View ref={fold} collapsable={false} style={styles.wrap} testID="homework-sent-photos">
      <DisclosureRow label={format(before ? copy.handedInBefore : copy.handedIn, { n: total })} expanded={open} onToggle={() => onFold({ open: !open, expanded })} testID="homework-sent-fold" />
      {open ? (
        <Hint>
          <Text variant="small" color="textMuted">
            {t.earlierHint}
          </Text>
        </Hint>
      ) : null}
      {(open ? shown : []).map((heap) => (
        <View key={heap.id} style={styles.batch} testID={`homework-sent-batch-${heap.id}`}>
          <Text variant="small" color="textMuted">
            {heap.caption}
          </Text>
          <PhotoGrid photos={heap.photos} columns={theme.tablet ? TABLET_COLUMNS : undefined} onOpen={(index) => heap.photos[index].open()} />
        </View>
      ))}
      {open && total > GALLERY_COLLAPSED_LIMIT ? (
        <TextButton
          label={expanded ? t.showLess : format(t.showAll, { n: total })}
          expanded={expanded}
          onPress={() => onFold({ open, expanded: !expanded })}
          testID="homework-sent-toggle"
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: t.space.xs },
  batch: { gap: t.space.xxs },
}));
