import { ScrollView, View } from 'react-native';

import { useViewerArrowRoom } from '@/components/files';
import { MathContent } from '@/components/math';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

import { ReviewNumberFooter, type ReviewNumberFooterProps } from './review-number-footer';

/**
 * Under the photo of a solution: the answer it is compared with, the marks and «Дальше» — all of a number that is needed while its sheet is read. Of
 * twenty-five photos of a homework without the AI every number began at the first one, and the answer with the marks was on another page (Игорь, round
 * 9). «Дальше» changes the number and leaves the sheet where it is. Nothing here is for the staff alone: the phone may be turned to the student.
 */
export function ReviewPhotoFooter(props: Omit<ReviewNumberFooterProps, 'overPhoto' | 'silent'>) {
  const styles = useStyles();
  const arrows = useViewerArrowRoom();
  const { dict, m } = useI18n();
  const { number } = props;
  return (
    <View style={styles.footer}>
      <View style={[styles.answer, { paddingHorizontal: arrows }]} accessibilityLiveRegion="polite" testID="review-number-photo-answer">
        <Text variant="label" color="textMuted">
          {dict.topics.viewNumbers.answer}
        </Text>
        {number.answerLatex ? (
          <ScrollView style={styles.formula} showsVerticalScrollIndicator={false}>
            <MathContent key={number.homeworkNumberId} value={number.answerLatex} variant="bare" />
          </ScrollView>
        ) : (
          <Text variant="small" color="textMuted" style={styles.formula}>
            {m.teacher.review.noAnswer}
          </Text>
        )}
      </View>
      <ReviewNumberFooter key={number.homeworkNumberId} {...props} overPhoto />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  footer: { gap: t.space.xs },
  answer: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.sizes.iconCircle },
  // Two lines of a formula; a longer answer scrolls in its place.
  formula: { flex: 1, minWidth: 0, maxHeight: 2 * t.sizes.control.xs },
}));
