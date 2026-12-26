import { View } from 'react-native';

import type { HomeworkPhotoGallery, HomeworkPhotoRef } from '@/api/types';
import { PhotoThumb } from '@/components/files';
import { shortDateTime } from '@/domain/dates';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui';

import { photoGalleryGroups } from './review-logic';

/** Every photo of a homework in the order the gallery shows them: attached now, then the checked batches (newest first). */
export function galleryPhotos(gallery: HomeworkPhotoGallery): HomeworkPhotoRef[] {
  return [...gallery.pending, ...gallery.checked.flatMap((batch) => batch.photos)];
}

export type ReviewPhotoGalleryProps = {
  gallery: HomeworkPhotoGallery;
  /** The homework's deadline: a batch sent after it is marked «после срока». */
  deadlineAt: string | null;
  /** «Последняя автопроверка — …», or null before the first finished check. */
  lastChecked: string | null;
  /** «Сейчас»: the year is written only at a far date (`yearMatters`). */
  now: number;
  /** A thumb was pressed: its index in `galleryPhotos(gallery)`. */
  onOpen: (index: number) => void;
  testID?: string;
};

/**
 * The solution photos of a homework for the teacher (the site's `HomeworkPhotoGallery`, variant teacher):
 * the photos attached now and every batch a check has already taken — all of them, at once, each batch under
 * the line that says when it was sent (and «после срока» when after the deadline, 93 §2.8.4). A homework
 * whose photos were all checked still has photos (the error of 02.12.2026 said «не прикрепил»). Attached photos a teacher has
 * marked the numbers after are «Проверены учителем · 16 дек., 17:30», not «Ждут проверки» (99 §7.4).
 */
export function ReviewPhotoGallery({ gallery, deadlineAt, lastChecked, now, onOpen, testID }: ReviewPhotoGalleryProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, locale, zone } = useI18n();
  const t = dict.students.review;
  const groups = photoGalleryGroups(gallery, deadlineAt, dict.student.photos.gallery, (iso) => shortDateTime(iso, locale, zone, now));
  const total = groups.reduce((sum, group) => sum + group.photos.length, 0);

  if (total === 0) {
    return (
      <Text variant="small" color="textMuted" testID={testID}>
        {t.noPhotos}
      </Text>
    );
  }
  return (
    <View style={styles.block} testID={testID}>
      {groups.map((group) => (
        <View key={group.key} style={styles.group} testID={`${testID ?? 'review-photos'}-group-${group.key}`}>
          <Text variant="captionStrong" color="textMuted">
            {group.label}
          </Text>
          <View style={styles.photos}>
            {group.photos.map((photo, offset) => {
              const index = group.start + offset;
              return (
                <PhotoThumb
                  key={`${photo.fileId}-${index}`}
                  fileId={photo.fileId}
                  name={photo.originalName}
                  position={{ index, total }}
                  size={theme.sizes.control.lg}
                  onPress={() => onOpen(index)}
                  testID={`${testID ?? 'review-photos'}-${index}`}
                />
              );
            })}
          </View>
        </View>
      ))}
      {lastChecked ? (
        <Text variant="small" color="textMuted">
          {lastChecked}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.md },
  group: { gap: t.space.sm },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
}));
