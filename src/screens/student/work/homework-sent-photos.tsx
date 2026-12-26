import { useEffect, useRef, useState } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { StudentHomeworkGalleryDto } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { FileViewerModal, PhotoGrid } from '@/components/files';
import { formatInZone } from '@/domain/dates';
import { keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Text, TextButton } from '@/ui';

import { handedInMoment } from './handed-in-moment';
import { GALLERY_COLLAPSED_LIMIT, collapseGallery, isCheckRunning } from './logic';

/** Stored solution photos are PNG or JPEG only (91 §2.4). */
function photoMime(name: string): string {
  return /\.png$/i.test(name) ? 'image/png' : 'image/jpeg';
}

export type HomeworkSentPhotosProps = {
  gallery: StudentHomeworkGalleryDto;
  /** Photos of a running check stand right above: what lies in the fold was handed in before them. */
  running: boolean;
  /** Brings the opened fold in sight: it stands at the end of the page, under the pinned button (`useScrollTo`). */
  reveal: (target: ViewInstance | null) => void;
};

/**
 * «Сданные фото · N» at the end of the photo card (site `components/homework-photo-gallery.tsx`, student variant): a finished
 * check takes its photos off the homework, so they are kept here, batch by batch — «Проверены · сданы 4 декабря в 18:00». The
 * batch of a running check is not one of them yet: it stands above, under «Сдано в 16:41». What is over is folded: open, the
 * old photos stood between the new one and the button and were taken for it. The first 12 photos, then «Показать все». A tap opens
 * the photo over its batch, and the viewer says when that was handed in and, where one looks for the bin, that it stays. Nothing is
 * shown while no batch has been checked.
 */
export function HomeworkSentPhotos({ gallery, running, reveal }: HomeworkSentPhotosProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.photos.gallery;
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  /** The photo over the page, by its batch and its place in it; closed, it stays drawn while the window leaves. */
  const [viewer, setViewer] = useState<{ checkId: string; index: number; visible: boolean } | null>(null);

  const fold = useRef<ViewInstance>(null);
  const revealRef = useRef(reveal);
  useEffect(() => {
    revealRef.current = reveal;
  });
  useEffect(() => {
    // Once the photos have been laid out under the row.
    if (open) revealRef.current(fold.current);
  }, [open]);

  const checked = gallery.checked.filter((batch) => !isCheckRunning(batch.status));
  if (checked.length === 0) return null;

  const total = checked.reduce((sum, batch) => sum + batch.photos.length, 0);
  const batches = expanded ? checked : collapseGallery(checked, GALLERY_COLLAPSED_LIMIT);
  const seen = checked.find((batch) => batch.checkId === viewer?.checkId);
  return (
    <View ref={fold} collapsable={false} style={styles.wrap} testID="homework-sent-photos">
      <DisclosureRow label={format(running ? m.studentWork.photos.handedInBefore : m.studentWork.photos.handedIn, { n: total })} expanded={open} onToggle={() => setOpen((value) => !value)} testID="homework-sent-fold" />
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
              photos={batch.photos.map((photo, index) => ({ key: `${batch.checkId}-${index}`, fileId: photo.fileId, name: photo.originalName }))}
              onOpen={(index) => setViewer({ checkId: batch.checkId, index, visible: true })}
            />
          </View>
        );
      })}
      {open && total > GALLERY_COLLAPSED_LIMIT ? (
        <TextButton
          label={expanded ? t.showLess : format(t.showAll, { n: total })}
          expanded={expanded}
          onPress={() => setExpanded((value) => !value)}
          testID="homework-sent-toggle"
        />
      ) : null}
      {seen && viewer ? (
        <FileViewerModal
          visible={viewer.visible}
          // The whole batch, also when the fold shows a part of it.
          files={seen.photos.map((photo) => ({ id: photo.fileId, originalName: photo.originalName, mimeType: photoMime(photo.originalName) }))}
          initialIndex={viewer.index}
          title={format(m.studentWork.photos.handedInAt, { date: handedInMoment(seen.sentAt, locale, zone) })}
          note={format(m.studentWork.photos.sentNote, { next: keepTogether(m.studentWork.photos.sentNoteNext) })}
          onClose={() => setViewer({ ...viewer, visible: false })}
          testID="homework-sent-viewer"
        />
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: t.space.xs },
  batch: { gap: t.space.xxs },
}));
