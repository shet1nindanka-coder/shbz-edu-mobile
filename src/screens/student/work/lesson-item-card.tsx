import { View, type StyleProp, type ViewStyle } from 'react-native';

import type { LessonItemDto } from '@/api/types';
import { MathContent, MathInlineText } from '@/components/math';
import { RetryWaitLine, type RetryWaitLineProps } from '@/components/retry-wait';
import { keepEnd } from '@/domain/keep-together';
import { checkErrorText } from '@/domain/solution-check-error-text';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Card, Notice, ProgressBar, Spinner, Text, TextButton } from '@/ui';

import { joinFacts } from '../study/schedule-model';
import { isCheckRunning, lessonFailure, lessonOutcome, waitsForTeacher } from './logic';
import { OutcomeLine } from './outcome-line';
import { useLessonOutcomeTexts } from './use-lesson-outcome-texts';
import { PickProblemNotice, type PickProblem } from './use-photo-source';

export type LessonItemCardProps = {
  item: LessonItemDto;
  /** 1-based place among the numbers of the lesson: the extra part goes on after the main one. */
  index: number;
  /** The number's topic, named under it when the numbers on the screen are of several; null — the header says it. */
  topicTitle: string | null;
  /** `limits.maxPhotosPerSubmission` (3). */
  maxPhotos: number;
  /** This item's photos are being uploaded. */
  uploading: boolean;
  uploadPercent: number;
  /** Any upload is in flight, the lesson check is switched off, or a limit is cooling down. */
  submitDisabled: boolean;
  /** The cool-down that locks the button: said under it for as long as it lasts, whatever happens to the notice. */
  wait?: RetryWaitLineProps['wait'];
  submitError: string | null;
  /** The ✕ of that notice; left out while «Повторить» is offered. */
  onDismissSubmitError?: () => void;
  /** «Повторить»: sends the shots of the failed hand-in again; left out when a repeat cannot help. */
  onResend?: () => void;
  /** The camera / gallery could not give a photo for this item. */
  pickProblem: PickProblem | null;
  onDismissPickProblem: () => void;
  /** The photos for this item are being prepared. */
  preparing: boolean;
  /** The student has solved it in a homework (`solvedInHomeworks`). */
  solvedInHomework: boolean;
  /** Shots of this number that were taken and not sent: the button says so and opens them (`useLessonDrafts`). */
  kept: number;
  onSubmit: (item: LessonItemDto) => void;
  /** Layout of the card in its container (a tablet panel stretches it). */
  style?: StyleProp<ViewStyle>;
};

/**
 * The card of the current problem of a live lesson (docs/spec/03-student-homework-lesson.md §1 L2 "Lesson
 * item card"; layout: docs/design/glass-over-paper.md §8, §1a): the number; what it is — its topic when the
 * lesson is of several, «дополнительный» (nothing above the cards says that, 98 §3.7); the outcome in one line, glyph and words
 * in the colour of the tile, or the running check; the statement, the check's remark, and the one main action of the screen:
 * «Сдать фото». The number in the button is said to a screen reader only. The control is visible only while the item can be
 * submitted; once there is nothing the student has to do about the number it is an ordinary one, not the call of the screen.
 * The time left is of the lesson, not of the number, and stands in the line over the numbers.
 */
export function LessonItemCard({
  item,
  index,
  topicTitle,
  maxPhotos,
  uploading,
  uploadPercent,
  submitDisabled,
  wait,
  submitError,
  onDismissSubmitError,
  onResend,
  pickProblem,
  onDismissPickProblem,
  preparing,
  solvedInHomework,
  kept,
  onSubmit,
  style,
}: LessonItemCardProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.student.lessonView;

  const submission = item.submission;
  const checking = isCheckRunning(submission?.status);
  const showSubmit = item.canSubmit || uploading;

  const outcome = lessonOutcome(item, useLessonOutcomeTexts());
  const failure = lessonFailure(item);
  // His move: not handed in, «перерешай», or a check that broke off.
  const todo = outcome === null || outcome.tone === 'RED';
  const about = joinFacts([topicTitle, item.isExtra ? t.extraChip : null]);
  // With the teacher nothing is asked of him: «Пересдать» under «проверит учитель» called to do it again.
  const again = waitsForTeacher(item) ? m.studentWork.lesson.resubmitOther : null;

  return (
    <Card style={[styles.card, style]} testID={`lesson-item-${item.number}`}>
      <Text
        variant="sectionTitle"
        tabular
        accessibilityRole="header"
        accessibilityLabel={[format(m.studentWork.lesson.itemA11y, { index, number: item.number }), item.topicTitle, item.isExtra ? t.extraChip : null]
          .filter(Boolean)
          .join(', ')}
      >
        {item.number}
      </Text>

      {about ? (
        <Text
          variant="small"
          color="textMuted"
          numberOfLines={2}
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={styles.meta}
          testID={`lesson-about-${item.number}`}
        >
          {about}
        </Text>
      ) : null}

      {checking ? (
        <View style={[styles.meta, styles.checking]} accessible accessibilityLiveRegion="polite" accessibilityLabel={t.checking}>
          <Spinner size={14} />
          <Text variant="small" color="textMuted">
            {t.checking}
          </Text>
        </View>
      ) : outcome ? (
        <View style={styles.meta}>
          <OutcomeLine tone={outcome.tone} text={outcome.text} testID={`lesson-outcome-${item.number}`} />
        </View>
      ) : null}

      {item.conditionLatex ? <MathContent value={item.conditionLatex} testID={`lesson-condition-${item.number}`} /> : null}

      {outcome?.remark && !checking ? (
        // The AI may write formulas into its comment.
        <MathInlineText value={outcome.remark} variant="small" color="label" testID={`lesson-comment-${item.number}`} />
      ) : null}

      {failure ? (
        <Text variant="smallMedium" color="dangerText" accessibilityRole="alert" testID={`lesson-check-error-${item.number}`}>
          {checkErrorText(failure.errorCode, dict.student.checkErrors)}
        </Text>
      ) : null}

      {/* The server's text only: the cool-down is told under the button it locks. */}
      {submitError ? (
        <Notice
          tone="error"
          text={submitError}
          action={
            onResend ? (
              <TextButton
                label={dict.student.photos.retryUpload}
                tone="danger"
                disabled={submitDisabled}
                onPress={onResend}
                testID={`lesson-resend-${item.number}`}
              />
            ) : undefined
          }
          onDismiss={onDismissSubmitError}
          dismissLabel={m.common.actions.close}
          testID={`lesson-submit-error-${item.number}`}
        />
      ) : null}
      {pickProblem ? <PickProblemNotice problem={pickProblem} onDismiss={onDismissPickProblem} /> : null}

      {showSubmit ? (
        <View style={styles.submit}>
          {/* The number is his move here although the homework has counted it: said before the button asks for it again. */}
          {solvedInHomework && todo ? (
            <Text variant="small" color="textMuted" testID={`lesson-solved-in-homework-${item.number}`}>
              {keepEnd(m.studentWork.lesson.solvedInHomework)}
            </Text>
          ) : null}
          <Button
            label={
              uploading
                ? t.uploading
                : preparing
                  ? m.common.photos.preparing
                  : kept > 0
                    ? format(m.studentWork.lesson.submitKept, { n: kept })
                    : submission
                    ? (again ?? m.studentWork.lesson.resubmit)
                    : m.studentWork.lesson.submit
            }
            // The card is of one number, so the button does not repeat it; a screen reader hears it.
            accessibilityLabel={uploading || preparing ? undefined : again && kept === 0 ? `${again}, ${format(dict.common.numberSign, { n: item.number })}` : format(submission ? t.resubmit : t.submit, { number: item.number })}
            size="lg"
            variant={todo || kept > 0 || uploading ? 'primary' : 'outline'}
            leftIcon="camera"
            loading={uploading || preparing}
            disabled={submitDisabled}
            onPress={() => onSubmit(item)}
            fullWidth
            testID={`lesson-submit-${item.number}`}
          />
          <RetryWaitLine wait={wait} style={styles.wait} testID="lesson-submit-wait" />
          {uploading ? (
            <ProgressBar
              value={uploadPercent}
              transition="linear"
              accessibilityLabel={format(m.studentWork.photos.uploadProgressA11y, { percent: uploadPercent })}
            />
          ) : (
            <Hint>
              <Text variant="hint">{format(t.upTo, { max: maxPhotos })}</Text>
            </Hint>
          )}
        </View>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  // A caption sits right under the number, the next one right under it.
  meta: { marginTop: -t.space.sm },
  checking: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  submit: { gap: t.space.sm },
  wait: { textAlign: 'center' },
}));
