import { useEffect, useRef } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { StudentHomeworkGalleryDto } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { PhotoGrid } from '@/components/files';
import { formatInZone } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Text, TextButton } from '@/ui';

import { GALLERY_COLLAPSED_LIMIT, collapseGallery, isCheckRunning } from './logic';

/** In a row of a tablet: the number on the sheet is to be told by the tile (Саша); the 52 points of a phone are for its room. */
const TABLET_COLUMNS = 4;

/** What is unfolded: kept by the owner, for a tablet that is turned or split draws the page anew. */
export type SentPhotosFold = { open: boolean; expanded: boolean };

export type HomeworkSentPhotosProps = {
  gallery: StudentHomeworkGalleryDto;
  /** Files that are attached now: a check that broke off has left them there, and they stand above (the site's rule: a photo is shown once). */
  attached: ReadonlySet<string>;
  /** Photos of a running check stand right above: what lies in the fold was handed in before them. */
  running: boolean;
  fold: SentPhotosFold;
  onFold: (next: SentPhotosFold) => void;
  /** Opens a photo over the page. */
  onOpen: (checkId: string, index: number) => void;
  /** Brings the opened fold in sight: it stands at the end of the page, under the pinned button (`useScrollTo`). */
  reveal: (target: ViewInstance | null) => void;
};

/**
 * «Сданные фото · N» at the end of the photo card (site `components/homework-photo-gallery.tsx`, student variant): a finished
 * check takes its photos off the homework, so they are kept here, batch by batch — «Проверены · сданы 4 декабря в 18:00». The
 * batch of a running check is not one of them yet: it stands above, under «Сдано в 16:41». What is over is folded: open, the
 * old photos stood between the new one and the button and were taken for it. The first 12 photos, then «Показать все». A tap opens
 * the photo over its batch (`useHomeworkPhotoWindows`), and the viewer says when that was handed in and, where one looks for the bin,
 * that it stays. Nothing is shown while no batch has been checked.
 */
export function HomeworkSentPhotos({ gallery, attached, running, fold: { open, expanded }, onFold, onOpen, reveal }: HomeworkSentPhotosProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.photos.gallery;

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

  const checked = gallery.checked.flatMap((batch) => {
    if (isCheckRunning(batch.status)) return [];
    // The viewer counts the photos of a batch by their places in it: they keep them.
    const photos = batch.photos.flatMap((photo, index) => (attached.has(photo.fileId) ? [] : [{ ...photo, index }]));
    return photos.length > 0 ? [{ ...batch, photos }] : [];
  });
  if (checked.length === 0) return null;

  const total = checked.reduce((sum, batch) => sum + batch.photos.length, 0);
  const batches = expanded ? checked : collapseGallery(checked, GALLERY_COLLAPSED_LIMIT);
  return (
    <View ref={fold} collapsable={false} style={styles.wrap} testID="homework-sent-photos">
      <DisclosureRow label={format(running ? m.studentWork.photos.handedInBefore : m.studentWork.photos.handedIn, { n: total })} expanded={open} onToggle={() => onFold({ open: !open, expanded })} testID="homework-sent-fold" />
      {open ? (
        <Hint>
          <Text variant="small" color="textMuted">
            {t.earlierHint}
          </Text>
        </Hint>
      ) : null}
      {(open ? batches : []).map((batch) => {
        const caption = format(batch.status === 'DONE' ? m.studentWork.photos.batchChecked : m.studentWork.photos.batchFailed, { date: formatInZone(batch.sentAt, 'dayMonthTime', locale, zone) ?? '' });
        return (
          <View key={batch.checkId} style={styles.batch} testID={`homework-sent-batch-${batch.checkId}`}>
            <Text variant="small" color="textMuted">
              {caption}
            </Text>
            <PhotoGrid
              photos={batch.photos.map((photo) => ({ key: `${batch.checkId}-${photo.index}`, fileId: photo.fileId, name: photo.originalName }))}
              columns={theme.tablet ? TABLET_COLUMNS : undefined}
              onOpen={(index) => onOpen(batch.checkId, batch.photos[index].index)}
            />
          </View>
        );
      })}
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
