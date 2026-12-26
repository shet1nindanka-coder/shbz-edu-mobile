import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { LessonBoardItem } from '@/api/types';
import { PhotoGrid } from '@/components/files';
import { MarkFooter } from '@/components/mark-footer';
import { MathContent, MathInlineText } from '@/components/math';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, Card, Chip, Text, accessibilityLabelOf, useStatusAnnouncement } from '@/ui';

export type SubmissionReviewSheetProps = {
  visible: boolean;
  /** The number whose latest submission is looked at. */
  item: LessonBoardItem;
  /** The student it belongs to: the sheet covers the one it was opened from. */
  studentName: string;
  /** «Итог занятия» of this number (`ItemResultBar`): the teacher marks it here, with the solution before his eyes. */
  results?: ReactNode;
  /** The next number of this student that waits for a mark (`nextToMark`): the sheet goes on to it. */
  next?: string | null;
  onNext?: () => void;
  /** Why the last mark of this number was not saved: next to the buttons, the card that says it is under this sheet. */
  error?: string;
  /** Speak that error here: the number's own card is not on the page behind the sheet (it would speak it a second time). */
  announceError?: boolean;
  onOpenPhoto: (index: number) => void;
  /** A window that opens over this one (the photo): iOS presents a modal only from the window on top. */
  overlay?: ReactNode;
  onClose: () => void;
  onClosed?: () => void;
};

/**
 * «Решение и ответ» (the site's `LessonSubmissionReview`, 95-sync-lessons §2.4.6): everything a number is checked by, in one
 * place — the statement, the photos and what the AI made of them (the verdict, the answer it has read, its comment to the
 * student, the note on the error), the reference answer — over the four marks and «Дальше», which stay in sight: a stack of
 * works is gone through without closing the sheet. The teacher checks the automatic result here and marks by hand what the AI did not see. Staff only: none of it reaches a
 * student. A solution accepted without a check has no verdict and no read answer: «не распознано» would not be true.
 */
export function SubmissionReviewSheet({ visible, item, studentName, results, next, onNext, error, announceError = true, onOpenPhoto, overlay, onClose, onClosed }: SubmissionReviewSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonBoard.review;
  const numberSign = format(dict.planner.common.numberSign, { n: item.number });
  const submission = item.submission;
  // It appears without moving focus: spoken on both platforms, as on the card of the number.
  useStatusAnnouncement(error, announceError);
  // Before the lesson nothing is marked, and there is nowhere to go on to: the cross closes the sheet.
  const footer = results ? (
    <MarkFooter
      redo={dict.students.lessonResult.NOT_SOLVED}
      explained={item.result === 'PARTIAL'}
      next={next}
      onNext={onNext}
      onDone={onClose}
      error={error}
      testID="lesson-review"
    >
      {results}
    </MarkFooter>
  ) : undefined;

  return (
    <BottomSheet visible={visible} onClose={onClose} onClosed={onClosed} closeLabel={m.common.actions.close} title={numberSign} footer={footer} scrollKey={item.id} testID="lesson-review-sheet">
      {submission ? (
        <View style={styles.body}>
          <Text variant="small" color="textMuted">
            {studentName}
          </Text>

          {item.conditionLatex ? (
            <Card testID="lesson-review-condition">
              <MathContent value={item.conditionLatex} variant="bare" />
            </Card>
          ) : (
            <Text variant="small" color="textMuted" testID="lesson-review-no-condition">
              {m.common.math.noStatement}
            </Text>
          )}

          {submission.photoFileIds.length > 0 ? (
            <PhotoGrid
              photos={submission.photoFileIds.map((fileId, index) => ({
                key: fileId,
                fileId,
                name: format(t.photoAlt, { number: item.number, n: index + 1 }),
              }))}
              columns={PHOTO_COLUMNS}
              onOpen={onOpenPhoto}
              testID="lesson-review-photos"
            />
          ) : (
            <Text variant="small" color="textMuted">
              {t.noPhotos}
            </Text>
          )}

          <Verdict submission={submission} />

          {submission.checkSkipped ? null : (
            <Field label={t.studentAnswer}>
              <Answer value={submission.recognizedAnswer} empty={t.notRecognized} written testID="lesson-review-recognized" />
            </Field>
          )}
          <Field label={t.referenceAnswer}>
            <Answer value={item.answerLatex} empty={t.noReference} testID="lesson-review-reference" />
          </Field>
          {submission.aiComment?.trim() ? (
            <Field label={t.aiComment}>
              <MathInlineText value={submission.aiComment.trim()} testID="lesson-review-comment" />
            </Field>
          ) : null}
          {submission.errorNote?.trim() ? (
            <Field label={t.errorNote}>
              <MathInlineText value={submission.errorNote.trim()} testID="lesson-review-error-note" />
            </Field>
          ) : null}

          <Hint>
            <Text variant="small" color="textMuted">
              {item.result ? t.overrideHintMarked : t.overrideHint}
            </Text>
          </Hint>
        </View>
      ) : null}
      {overlay}
    </BottomSheet>
  );
}

/** Three photos are the most a submission holds: they share the width of the sheet. */
const PHOTO_COLUMNS = 3;

/** «Автопроверка»: the verdict with its confidence, or why there is none. */
function Verdict({ submission }: { submission: NonNullable<LessonBoardItem['submission']> }) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.planner.lessonBoard.review;
  const verdict = submission.status === 'DONE' && !submission.checkSkipped ? submission.verdict : null;
  const confidence =
    verdict && submission.confidence !== null && Number.isFinite(submission.confidence)
      ? format(t.confidence, { n: Math.round(Math.min(1, Math.max(0, submission.confidence)) * 100) })
      : null;
  const word = submission.checkSkipped ? t.skipped : submission.status === 'FAILED' ? t.failed : verdict ? t.verdicts[verdict] : null;
  if (!word) return null;
  return (
    <View accessible accessibilityLabel={accessibilityLabelOf([t.aiVerdict, word, confidence])} style={styles.field} testID="lesson-review-verdict">
      <Text variant="label" color="textMuted">
        {t.aiVerdict}
      </Text>
      <View style={styles.verdict}>
        {/* The colour belongs to the verdict that asks for attention; «Верно» is a plain fact. */}
        {verdict === 'INCORRECT' ? <Chip tone="red" label={word} /> : <Text color={submission.status === 'FAILED' ? 'redText' : 'textStrong'}>{word}</Text>}
        {confidence ? (
          <Text variant="small" color="textMuted" tabular>
            {confidence}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.field}>
      <Text variant="label" color="textMuted">
        {label}
      </Text>
      {children}
    </View>
  );
}

/** An answer, or that there is none. `written` — as the AI wrote it (its own text with formulas), else a bank answer. */
function Answer({ value, empty, written = false, testID }: { value: string | null; empty: string; written?: boolean; testID?: string }) {
  const text = value?.trim();
  if (!text) {
    return (
      <Text color="textMuted" testID={testID}>
        {empty}
      </Text>
    );
  }
  return written ? <MathInlineText value={text} testID={testID} /> : <MathContent value={text} variant="bare" testID={testID} />;
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg },
  field: { gap: t.space.xxs },
  verdict: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.space.sm, rowGap: t.space.xxs },
}));
