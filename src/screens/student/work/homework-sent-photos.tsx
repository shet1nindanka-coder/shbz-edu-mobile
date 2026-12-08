import { useState } from 'react';
import { View } from 'react-native';

import type { StudentHomeworkGalleryDto } from '@/api/types';
import { PhotoGrid } from '@/components/files';
import { formatInZone } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Text, TextButton } from '@/ui';

import { GALLERY_COLLAPSED_LIMIT, collapseGallery } from './logic';

/** Stored solution photos are PNG or JPEG only (91 §2.4). */
function photoMime(name: string): string {
  return /\.png$/i.test(name) ? 'image/png' : 'image/jpeg';
}

export type HomeworkSentPhotosProps = {
  gallery: StudentHomeworkGalleryDto;
};

/**
 * «Уже отправлены на проверку · N» under the photo batch (site `components/homework-photo-gallery.tsx`,
 * student variant): a finished check takes its photos off the homework, so they stay visible here, batch
 * by batch — «Проверены · отправлены 4 декабря в 18:00». The first 12 photos, then «Показать все». A tap
 * opens the photo over the whole gallery. Nothing is shown while no batch has been sent.
 */
export function HomeworkSentPhotos({ gallery }: HomeworkSentPhotosProps) {
  const styles = useStyles();
  const { dict, locale, zone } = useI18n();
  const navigation = useAppNavigation();
  const t = dict.student.photos.gallery;
  const [expanded, setExpanded] = useState(false);

  if (gallery.checked.length === 0) return null;

  const all = gallery.checked.flatMap((batch) => batch.photos);
  const batches = expanded ? gallery.checked : collapseGallery(gallery.checked, GALLERY_COLLAPSED_LIMIT);
  const open = (photoIndex: number) =>
    navigation.openFiles(
      all.map((photo) => ({ id: photo.fileId, originalName: photo.originalName, mimeType: photoMime(photo.originalName) })),
      { initialIndex: photoIndex, title: format(t.earlierTitle, { n: gallery.total }) },
    );

  // Where each batch starts among all the gallery's photos: the viewer opens over the whole gallery.
  const starts = new Map<string, number>();
  gallery.checked.reduce((start, batch) => {
    starts.set(batch.checkId, start);
    return start + batch.photos.length;
  }, 0);
  return (
    <View style={styles.wrap} testID="homework-sent-photos">
      <Text variant="captionStrong" color="textMuted" accessibilityRole="header">
        {format(t.earlierTitle, { n: gallery.total })}
      </Text>
      <Hint>
        <Text variant="small" color="textMuted">
          {t.earlierHint}
        </Text>
      </Hint>
      {batches.map((batch) => {
        const start = starts.get(batch.checkId) ?? 0;
        const date = formatInZone(batch.sentAt, 'dayMonthTime', locale, zone) ?? '';
        const caption = format(batch.status === 'DONE' ? t.checked : batch.status === 'FAILED' ? t.failed : t.running, { date });
        return (
          <View key={batch.checkId} style={styles.batch} testID={`homework-sent-batch-${batch.checkId}`}>
            <Text variant="small" color="textMuted">
              {caption}
            </Text>
            <PhotoGrid
              photos={batch.photos.map((photo, index) => ({ key: `${batch.checkId}-${index}`, fileId: photo.fileId, name: photo.originalName }))}
              onOpen={(index) => open(start + index)}
            />
          </View>
        );
      })}
      {all.length > GALLERY_COLLAPSED_LIMIT ? (
        <TextButton
          label={expanded ? t.showLess : format(t.showAll, { n: all.length })}
          expanded={expanded}
          onPress={() => setExpanded((value) => !value)}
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
