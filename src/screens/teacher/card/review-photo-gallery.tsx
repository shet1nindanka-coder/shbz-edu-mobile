import { View } from 'react-native';

import type { HomeworkPhotoGallery, HomeworkPhotoRef } from '@/api/types';
import { PhotoThumb } from '@/components/files';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui';

/** Every photo of a homework in the order the gallery shows them: attached now, then the checked batches (newest first). */
export function galleryPhotos(gallery: HomeworkPhotoGallery): HomeworkPhotoRef[] {
  return [...gallery.pending, ...gallery.checked.flatMap((batch) => batch.photos)];
}

export type ReviewPhotoGalleryProps = {
  gallery: HomeworkPhotoGallery;
  /** «Последняя автопроверка — …», or null before the first finished check. */
  lastChecked: string | null;
  /** A thumb was pressed: its index in `galleryPhotos(gallery)`. */
  onOpen: (index: number) => void;
  testID?: string;
};

/**
 * The solution photos of a homework for the teacher (the site's `HomeworkPhotoGallery`, variant teacher):
 * the photos attached now and every batch a check has already taken — all of them, at once. A homework whose
 * photos were all checked still has photos (the error of 02.12.2026 said «не прикрепил»).
 */
export function ReviewPhotoGallery({ gallery, lastChecked, onOpen, testID }: ReviewPhotoGalleryProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict } = useI18n();
  const t = dict.students.review;
  const photos = galleryPhotos(gallery);

  if (photos.length === 0) {
    return (
      <Text variant="small" color="textMuted" testID={testID}>
        {t.noPhotos}
      </Text>
    );
  }
  return (
    <View style={styles.block} testID={testID}>
      <View style={styles.photos}>
        {photos.map((photo, index) => (
          <PhotoThumb
            key={`${photo.fileId}-${index}`}
            fileId={photo.fileId}
            name={photo.originalName}
            position={{ index, total: photos.length }}
            size={theme.sizes.control.lg}
            onPress={() => onOpen(index)}
            testID={`${testID ?? 'review-photos'}-${index}`}
          />
        ))}
      </View>
      {lastChecked ? (
        <Text variant="small" color="textMuted">
          {lastChecked}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.sm },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
}));
