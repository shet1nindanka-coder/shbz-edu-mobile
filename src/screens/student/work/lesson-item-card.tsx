import { useMemo, type Ref } from 'react';
import { View, type StyleProp, type ViewInstance, type ViewStyle } from 'react-native';

import type { LessonItemDto } from '@/api/types';
import { MathInlineText, findBrokenFormulas } from '@/components/math';
import { RetryWaitLine, type RetryWaitLineProps } from '@/components/retry-wait';
import { formatInZone } from '@/domain/dates';
import { keepEnd } from '@/domain/keep-together';
import { format, plural, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Card, Notice, ProgressBar, Spinner, Text, TextButton } from '@/ui';

import { joinFacts } from '../study/schedule-model';
import { lessonCheckErrorText } from './lesson-check-error';
import { LessonStatement, useLessonStatement } from './lesson-statement';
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
  /** A limit is cooling down, or a photo is being prepared. A solution of another number on its way locks nothing here. */
  submitDisabled: boolean;
  /** The cool-down that locks the button: said under it for as long as it lasts, whatever happens to the notice. */
  wait?: RetryWaitLineProps['wait'];
  /** The last solution has not arrived; `reason` — the server's words, when it had any. Null — nothing to say. */
  notArrived: { reason: string | null } | null;
  /** The ✕ of that notice; left out while its shots are to be sent once more: only their own ✕ erases them. */
  onDismissNotArrived?: () => void;
  /** «Открыть фото» of that notice: to look at the shots, take one off, add one. Left out when there are none. */
  onOpenPhotos?: () => void;
  /** The shots go again with one press of the button, as they are. */
  again: boolean;
  /** The camera / gallery could not give a photo for this item. */
  pickProblem: PickProblem | null;
  onDismissPickProblem: () => void;
  /** The photos for this item are being prepared. */
  preparing: boolean;
  /** The student has solved it in a homework (`solvedInHomeworks`). */
  solvedInHomework: boolean;
  /** He has never handed anything in: over the button stands how it is done. */
  showNotebook: boolean;
  /** Shots of this number on the phone: the button says how many, and opens them or, with `again`, sends them. */
  kept: number;
  onSubmit: (item: LessonItemDto) => void;
  /** The main button: the page looks whether it is in sight. */
  submitRef?: Ref<ViewInstance>;
  onSubmitLayout?: () => void;
  /** Layout of the card in its container (a tablet panel stretches it). */
  style?: StyleProp<ViewStyle>;
};

/**
 * The card of the current problem of a live lesson (docs/spec/03-student-homework-lesson.md §1 L2 "Lesson
 * item card"; layout: docs/design/glass-over-paper.md §8, §1a): the number; what it is — its topic when the
 * lesson is of several, «дополнительный» (nothing above the cards says that, 98 §3.7); the outcome in one line, glyph and words
 * in the colour of the tile, or the running check; the statement, the check's remark, and the one main action of the screen:
 * «Сдать фото». The number in the button is said to a screen reader only. The control is visible only while the item can be
 * submitted; once there is nothing the student has to do about the number it is an ordinary one, not the call of the screen. A solution
 * that has not arrived waits here: the button sends it once more, it used to throw it away for a new shot.
 * The time left is of the lesson, not of the number, and stands in the line over the numbers.
 *
 * On a tablet the statement is set large: the card is mostly empty, and the tablet stands behind the notebook (Артём). A number with a
 * mistake in its statement says «Спроси учителя» there, and no «Перерешай» under it: it is not his to redo. One without a statement says that there
 * is none yet, and is not told how to hand it in; the button stays, the teacher may have given the problem on paper (102 · 1.7).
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
  notArrived,
  onDismissNotArrived,
  onOpenPhotos,
  again,
  pickProblem,
  onDismissPickProblem,
  preparing,
  solvedInHomework,
  showNotebook,
  kept,
  onSubmit,
  submitRef,
  onSubmitLayout,
  style,
}: LessonItemCardProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.student.lessonView;

  const submission = item.submission;
  const checking = isCheckRunning(submission?.status);
  const showSubmit = item.canSubmit || uploading;

  const outcome = lessonOutcome(item, useLessonOutcomeTexts());
  const broken = useMemo(() => findBrokenFormulas(item.conditionLatex ?? '').length > 0, [item.conditionLatex]);
  const shown = broken && outcome?.tone === 'RED' ? null : outcome;
  const failure = lessonFailure(item);
  // His move: not handed in, «перерешай», or a check that broke off.
  const todo = outcome === null || outcome.tone === 'RED';
  const statement = useLessonStatement(item);
  const about = joinFacts([topicTitle, item.isExtra ? t.extraChip : null]);
  // With the teacher nothing is asked of him: «Пересдать» under «проверит учитель» called to do it again.
  const waits = waitsForTeacher(item);
  const other = waits ? m.studentWork.lesson.resubmitOther : null;
  // The number is his move here although the homework has counted it: said before the button asks for it again. One that waits for the
  // teacher says it too: «проверит учитель» and a button stood there without a word of the homework (Софья, round 7).
  const counted = !solvedInHomework ? null : waits ? m.studentWork.lesson.countedInHomework : todo ? m.studentWork.lesson.solvedInHomework : null;
  // Which hand-in it is of: the outcome alone does not change when a second one could not be read either (Софья, round 8).
  const sentAt = waits && submission ? format(t.submittedAt, { time: formatInZone(submission.submittedAt, 'time', locale, zone) ?? '' }) : null;
  const sendAgain = again ? plural(locale, kept, m.studentWork.lesson.sendAgainForms) : null;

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
      ) : shown ? (
        <View style={[styles.meta, styles.outcome]} accessible={sentAt !== null} accessibilityLabel={sentAt === null ? undefined : `${shown.text}, ${sentAt}`}>
          <OutcomeLine tone={shown.tone} text={shown.text} testID={`lesson-outcome-${item.number}`} />
          {sentAt === null ? null : (
            <Text variant="small" color="textMuted" style={styles.sentAt} testID={`lesson-sent-at-${item.number}`}>
              {sentAt}
            </Text>
          )}
        </View>
      ) : null}

      <LessonStatement item={item} statement={statement} asks={todo} />

      {shown?.remark && !checking ? (
        // The AI may write formulas into its comment.
        <MathInlineText value={shown.remark} variant="small" color="label" testID={`lesson-comment-${item.number}`} />
      ) : null}

      {failure ? (
        <Text variant="smallMedium" color="dangerText" accessibilityRole="alert" testID={`lesson-check-error-${item.number}`}>
          {lessonCheckErrorText(failure.errorCode, dict, m)}
        </Text>
      ) : null}

      {/* The server's text only: the cool-down is told under the button it locks, and that there is no internet by the strip on top. */}
      {notArrived ? (
        <Notice
          tone="error"
          title={m.studentWork.lesson.notArrived}
          text={notArrived.reason ?? undefined}
          action={onOpenPhotos ? <TextButton label={m.studentWork.lesson.openPhotos} tone="danger" onPress={onOpenPhotos} testID={`lesson-photos-${item.number}`} /> : undefined}
          onDismiss={onDismissNotArrived}
          dismissLabel={m.common.actions.close}
          testID={`lesson-submit-error-${item.number}`}
        />
      ) : null}
      {pickProblem ? <PickProblemNotice problem={pickProblem} onDismiss={onDismissPickProblem} /> : null}

      {showSubmit ? (
        <View style={styles.submit}>
          {counted ? (
            <Text variant="small" color="textMuted" testID={`lesson-solved-in-homework-${item.number}`}>
              {keepEnd(counted)}
            </Text>
          ) : null}
          {showNotebook && submission === null && counted === null && kept === 0 && statement.place !== 'none' && statement.place !== 'reading' ? (
            <Text variant="small" color="label" testID={`lesson-notebook-${item.number}`}>
              {keepEnd(m.studentWork.homework.notebook)}
            </Text>
          ) : null}
          <View ref={submitRef} collapsable={false} onLayout={onSubmitLayout}>
            <Button
              label={
                uploading
                  ? t.uploading
                  : preparing
                    ? m.common.photos.preparing
                    : (sendAgain ??
                      (kept > 0 ? format(m.studentWork.lesson.submitKept, { n: kept }) : submission ? (other ?? m.studentWork.lesson.resubmit) : m.studentWork.lesson.submit))
              }
              // The card is of one number, so the button does not repeat it; a screen reader hears it.
              accessibilityLabel={
                uploading || preparing
                  ? undefined
                  : sendAgain || kept > 0 || other
                    ? `${sendAgain ?? (kept > 0 ? format(m.studentWork.lesson.submitKept, { n: kept }) : other)}, ${format(dict.common.numberSign, { n: item.number })}`
                    : format(submission ? t.resubmit : t.submit, { number: item.number })
              }
              size="lg"
              variant={todo || kept > 0 || uploading ? 'primary' : 'outline'}
              leftIcon={again ? 'send' : 'camera'}
              loading={uploading || preparing}
              disabled={submitDisabled}
              onPress={() => onSubmit(item)}
              fullWidth
              testID={`lesson-submit-${item.number}`}
            />
          </View>
          <RetryWaitLine wait={wait} style={styles.wait} testID="lesson-submit-wait" />
          {uploading ? (
            <ProgressBar
              value={uploadPercent}
              transition="linear"
              accessibilityLabel={format(m.studentWork.photos.uploadProgressA11y, { percent: uploadPercent })}
            />
          ) : (
            <Hint>
              <Text variant="hint">{format(m.studentWork.lesson.upTo, { max: maxPhotos })}</Text>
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
  outcome: { gap: t.space.xxxs },
  // Under the words of the outcome, not under its glyph.
  sentAt: { marginLeft: t.sizes.icon.sm + t.space.xxs },
  submit: { gap: t.space.sm },
  wait: { textAlign: 'center' },
}));
