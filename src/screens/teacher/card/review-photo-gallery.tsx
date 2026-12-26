import { View } from 'react-native';

import type { TeacherHomeworkAssignment } from '@/api/types';
import { PhotoThumb } from '@/components/files';
import { shortDateTime } from '@/domain/dates';
import { breakAtDot, keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui';

import { photoGalleryGroups } from './review-logic';

/** What a phone's line of the small caption holds: a longer one breaks where its last dot is. */
const LABEL_LINE = 48;

export type ReviewPhotoGalleryProps = {
  /** Its photos, its deadline — a batch sent after it is marked «после срока» — and how many of its numbers are marked. */
  assignment: Pick<TeacherHomeworkAssignment, 'photoGallery' | 'deadlineAt' | 'markedCount' | 'totalNumbers'>;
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
 * marked the numbers after are «Проверены учителем · 16 дек., 17:30», not «Ждут проверки» (99 §7.4) — with «отмечено 1 из 2»
 * while a number is left. When a check ended stands in «История проверок», not here a second time.
 */
export function ReviewPhotoGallery({ assignment, now, onOpen, testID }: ReviewPhotoGalleryProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const mt = m.teacher.review;
  const { photoGallery, deadlineAt, markedCount: done, totalNumbers } = assignment;
  const groups = photoGalleryGroups(
    photoGallery,
    deadlineAt,
    { ...dict.student.photos.gallery, checkedByAi: mt.checkedByAi },
    (iso) => shortDateTime(iso, locale, zone, now),
    done < totalNumbers ? keepTogether(format(mt.markedOf, { done, total: totalNumbers })) : null,
  );
  const total = groups.reduce((sum, group) => sum + group.photos.length, 0);

  if (total === 0) {
    return (
      <Text variant="small" color="textMuted" testID={testID}>
        {mt.noPhotosYet}
      </Text>
    );
  }
  return (
    <View style={styles.block} testID={testID}>
      {groups.map((group) => (
        <View key={group.key} style={styles.group} testID={`${testID ?? 'review-photos'}-group-${group.key}`}>
          <Text variant="captionStrong" color="textMuted">
            {theme.tablet ? group.label : breakAtDot(group.label, LABEL_LINE)}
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
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.md },
  group: { gap: t.space.sm },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
}));
