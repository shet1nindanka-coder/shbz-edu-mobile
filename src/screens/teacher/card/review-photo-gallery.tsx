import { useState } from 'react';
import { View } from 'react-native';

import type { TeacherHomeworkAssignment } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { PhotoGrid, PhotoThumb } from '@/components/files';
import { breakAtDot, keepTogether } from '@/domain/keep-together';
import { pastMomentInWords } from '@/domain/lesson-when';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Text, useWideTablet } from '@/ui';

import { attachedPhotos, orderedGallery, photoGalleryGroups, sentEarlierCount } from './review-logic';
import { noPhotosText } from './review-summary';
import { useCorrectedChecks } from './use-corrected-checks';

/** What a phone's line of the small caption holds: a longer one breaks where its last dot is. */
const LABEL_LINE = 48;
/** From this width of the panel on four pages in a row are still wide enough to find «№ 204» on them; an upright iPad has three. */
const FOUR_PAGES_WIDTH = 520;

export type ReviewPhotoGalleryProps = {
  studentId: string;
  /** Its photos, its deadline — a batch sent after it is marked «после срока» —, its checks and its marks. */
  assignment: TeacherHomeworkAssignment;
  /** The AI may look at his solutions: without it the attached ones are «Ждут проверки», and nobody has failed to check them. */
  aiConsent: boolean;
  /** «Сейчас»: «сегодня, 16:37», «вчера, 16:37», «22 дек., 13:01». */
  now: number;
  /** A thumb was pressed: its index in `galleryPhotos(orderedGallery(assignment))`. */
  onOpen: (index: number) => void;
  testID?: string;
};

/**
 * The solution photos of a homework for the teacher (the site's `HomeworkPhotoGallery`, variant teacher):
 * the photos attached now and every batch a check has already taken — all of them, at once, each batch under
 * the line that says when it was sent (and «после срока» when after the deadline, 93 §2.8.4). A homework
 * whose photos were all checked still has photos (the error of 02.12.2026 said «не прикрепил»). Attached photos a teacher has
 * marked the numbers after are «Проверены учителем · 16 дек., 17:30», not «Ждут проверки» (99 §7.4) — with «отмечено 1 из 2»
 * while a number is left. Of the attached ones the last hand-in comes first, and what came on an earlier day is folded under «Сдано раньше (25)»: the new
 * sheet was the last of twenty-six (round 10). When a check ended stands in «История проверок», not here a second time. A phone has small squares, which prove
 * that something is attached; a tablet has the room for whole pages: ten equal grey squares were opened one by one to find № 204.
 */
export function ReviewPhotoGallery({ studentId, assignment, aiConsent, now, onOpen, testID }: ReviewPhotoGalleryProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const mt = m.teacher.review;
  // The panel decides, not the device: until it is measured, by the window.
  const [width, setWidth] = useState(0);
  const [earlierOpen, setEarlierOpen] = useState(false);
  const wide = useWideTablet();
  const columns = (width === 0 ? wide : width >= FOUR_PAGES_WIDTH) ? 4 : 3;
  const corrected = useCorrectedChecks(studentId, assignment);
  const { deadlineAt, markedCount: done, totalNumbers } = assignment;
  const groups = photoGalleryGroups(
    orderedGallery(assignment),
    deadlineAt,
    {
      ...dict.student.photos.gallery,
      checkedByAi: mt.checkedByAi,
      checkedAndCorrected: mt.checkedAndCorrected,
      sentEarlier: mt.sentEarlier,
      aiCheckingSent: mt.aiCheckingSent,
      aiNotChecked: aiConsent ? mt.aiNotChecked : `${dict.student.photos.gallery.pending} · ${mt.photosAt}`,
    },
    (iso) => pastMomentInWords(iso, now, locale, dict.planner.common.days, zone),
    {
      marked: done < totalNumbers ? keepTogether(format(mt.markedOf, { done, total: totalNumbers })) : null,
      attached: attachedPhotos(assignment),
      corrected,
      earlier: sentEarlierCount(assignment, zone),
    },
  );
  const total = groups.reduce((sum, group) => sum + group.photos.length, 0);

  if (total === 0) {
    return (
      <Text variant="small" color="textMuted" testID={testID}>
        {noPhotosText(assignment, m)}
      </Text>
    );
  }
  return (
    <View onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))} style={styles.block} testID={testID}>
      {groups.map((group) => (
        <View key={group.key} style={styles.group} testID={`${testID ?? 'review-photos'}-group-${group.key}`}>
          {group.folded ? (
            <DisclosureRow label={group.label} expanded={earlierOpen} onToggle={() => setEarlierOpen((open) => !open)} testID={`${testID ?? 'review-photos'}-earlier`} />
          ) : (
            <Text variant="captionStrong" color="textMuted">
              {theme.tablet ? group.label : breakAtDot(group.label, LABEL_LINE)}
            </Text>
          )}
          {group.folded && !earlierOpen ? null : theme.tablet ? (
            <PhotoGrid
              photos={group.photos.map((photo, offset) => ({ key: `${photo.fileId}-${group.start + offset}`, fileId: photo.fileId, name: photo.originalName }))}
              size="reading"
              compact
              columns={columns}
              onOpen={(offset) => onOpen(group.start + offset)}
              testID={`${testID ?? 'review-photos'}-pages-${group.key}`}
            />
          ) : (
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
          )}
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
