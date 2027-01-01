import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { LessonBoardItem } from '@/api/types';
import { PhotoGrid } from '@/components/files';
import { MarkFooter } from '@/components/mark-footer';
import { MathContent, MathInlineText } from '@/components/math';
import { quoteIn } from '@/domain/checker-note';
import { keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, Card, Chip, Divider, Notice, SheetSplit, Text, accessibilityLabelOf } from '@/ui';

export type SubmissionReviewSheetProps = {
  visible: boolean;
  /** The number whose latest submission is looked at. */
  item: LessonBoardItem;
  /** The student it belongs to: the sheet covers the one it was opened from, and says his name in its title. */
  studentName: string;
  /** «Не решил» in the student's gender: the mark that gives the number back. */
  redo: string;
  /** «Итог занятия» of this number (`ItemResultBar`): the teacher marks it here, with the solution before his eyes. */
  results?: ReactNode;
  /** The next number of this student that waits for a mark (`nextToMark`): the sheet goes on to it. */
  next?: string | null;
  onNext?: () => void;
  onOpenPhoto: (index: number) => void;
  /** The microphone of the call the sheet has covered (`useCallMic`), beside the title. */
  mic?: ReactNode;
  /** A window that opens over this one (the photo): iOS presents a modal only from the window on top. */
  overlay?: ReactNode;
  onClose: () => void;
  onClosed?: () => void;
};

/**
 * «Решение и ответ» (the site's `LessonSubmissionReview`, 95-sync-lessons §2.4.6): everything a number is checked by, in one
 * place and in the order it is needed (test people, 26.12.2026) — the statement with the answer of the bank under it, a note to the
 * checker found on the photo, the photos large enough to be read, then what the AI made of them: the verdict, the answer it has
 * read, its comment to the student, the note on the error. Under it the four marks and «Дальше», which stay in sight: a stack of
 * works is gone through without closing the sheet. On a tablet that lies on its side the photos stand beside the statement and the words
 * of the AI: in one narrow column the notebook was cut at the marks, and «ИИ: Ошибка» was under the edge. The teacher checks the automatic result here and marks by hand what the AI did
 * not see. Staff only: none of it reaches a student.
 */
export function SubmissionReviewSheet({ visible, item, studentName, redo, results, next, onNext, onOpenPhoto, mic, overlay, onClose, onClosed }: SubmissionReviewSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.lessonBoard.review;
  const own = m.planner.lessonBoard;
  const numberSign = format(dict.planner.common.numberSign, { n: item.number });
  const submission = item.submission;
  const note = submission?.injectionNote?.trim();
  const quote = note ? quoteIn(note) : null;
  const read = submission?.recognizedAnswer?.trim();
  // Before the lesson nothing is marked, and there is nowhere to go on to: the cross closes the sheet.
  const footer = results ? (
    <MarkFooter
      redo={redo}
      explained={item.result === 'PARTIAL'}
      next={next}
      onNext={onNext}
      onDone={onClose}
      testID="lesson-review"
    >
      {results}
    </MarkFooter>
  ) : undefined;

  const head = submission ? (
    <View style={styles.part}>
      <Card style={styles.statement} testID="lesson-review-condition">
        {item.conditionLatex ? (
          <MathContent value={item.conditionLatex} variant="bare" />
        ) : (
          <Text variant="small" color="textMuted" testID="lesson-review-no-condition">
            {m.common.math.noStatement}
          </Text>
        )}
        <Divider color="divider" />
        <Field label={own.answer}>
          <Answer value={item.answerLatex} empty={t.noReference} testID="lesson-review-reference" />
        </Field>
      </Card>

      {submission.injectionSuspected ? (
        <Notice
          tone="error"
          text={quote ? format(own.checkerNoteQuoted, { note: quote }) : [own.checkerNoteTitle, note].filter(Boolean).join(': ')}
          testID="lesson-review-note"
        />
      ) : null}
    </View>
  ) : null;

  const photos = !submission ? null : submission.photoFileIds.length > 0 ? (
    <PhotoGrid
      photos={submission.photoFileIds.map((fileId, index) => ({
        key: fileId,
        fileId,
        name: format(t.photoAlt, { number: item.number, n: index + 1 }),
      }))}
      size="reading"
      onOpen={onOpenPhoto}
      testID="lesson-review-photos"
    />
  ) : (
    <Text variant="small" color="textMuted">
      {t.noPhotos}
    </Text>
  );

  const words = submission ? (
    <View style={styles.part}>
      <Verdict submission={submission} marked={item.result !== null} />

      {read ? (
        // Nothing read, nothing written: «Не распознано» of the verdict has said it.
        <Field label={t.studentAnswer}>
          <MathInlineText value={read} testID="lesson-review-recognized" />
        </Field>
      ) : null}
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
  ) : null;

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      onClosed={onClosed}
      closeLabel={m.common.actions.close}
      // Beside the microphone the two do not fit one line of a small phone, and it would go under them with a row of its own.
      title={mic ? numberSign : `${numberSign} · ${studentName}`}
      subtitle={mic ? studentName : undefined}
      titleAction={mic}
      size="wide"
      footer={footer}
      scrollKey={item.id}
      testID="lesson-review-sheet"
    >
      {submission ? <SheetSplit head={head} aside={photos} tail={words} /> : null}
      {overlay}
    </BottomSheet>
  );
}

/**
 * «Автопроверка: Не распознано, уверенность 41%» in one line, or why there is no verdict — until the number is marked: «не запускалась,
 * отметьте сами» stood on under the mark.
 */
function Verdict({ submission, marked }: { submission: NonNullable<LessonBoardItem['submission']>; marked: boolean }) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.planner.lessonBoard.review;
  const verdict = submission.status === 'DONE' && !submission.checkSkipped ? submission.verdict : null;
  const confidence =
    verdict && submission.confidence !== null && Number.isFinite(submission.confidence)
      ? format(t.confidence, { n: Math.round(Math.min(1, Math.max(0, submission.confidence)) * 100) })
      : null;
  const missing = submission.checkSkipped ? t.skipped : submission.status === 'FAILED' ? t.failed : null;
  const word = missing ? (marked ? null : missing) : verdict ? t.verdicts[verdict] : null;
  if (!word) return null;
  return (
    <View accessible accessibilityLabel={accessibilityLabelOf([t.aiVerdict, word, confidence])} style={styles.verdict} testID="lesson-review-verdict">
      <Text variant="small" color="textMuted">
        {`${t.aiVerdict}:`}
      </Text>
      {/* The colour belongs to the verdict that asks for attention; «Верно» is a plain fact. */}
      {verdict === 'INCORRECT' ? (
        <Chip tone="red" label={word} />
      ) : (
        <Text variant="smallStrong" color={submission.status === 'FAILED' ? 'redText' : 'textStrong'} tabular style={styles.word}>
          {confidence ? `${word},` : word}
        </Text>
      )}
      {confidence ? (
        <Text variant="small" color="textMuted" tabular>
          {keepTogether(confidence)}
        </Text>
      ) : null}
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

/** The answer of the bank, or that there is none. */
function Answer({ value, empty, testID }: { value: string | null; empty: string; testID?: string }) {
  const text = value?.trim();
  if (!text) {
    return (
      <Text color="textMuted" testID={testID}>
        {empty}
      </Text>
    );
  }
  return <MathContent value={text} variant="bare" testID={testID} />;
}

const useStyles = makeStyles((t) => ({
  part: { gap: t.space.lg },
  statement: { gap: t.space.md },
  field: { gap: t.space.xxs },
  verdict: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.space.xxs, rowGap: t.space.xxs },
  word: { flexShrink: 1 },
}));
