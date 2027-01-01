import { useState, type ReactNode, type Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { HomeworkPhotoRef, TeacherHomeworkCheckResult, TeacherHomeworkNumber } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { PhotoGrid } from '@/components/files';
import { MathContent, MathInlineText } from '@/components/math';
import { statusLabel } from '@/components/numbers';
import { quoteIn } from '@/domain/checker-note';
import { shortenRecognizedAnswer } from '@/domain/latex-inline';
import { capitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Card, Chip, Divider, Notice, PressableScale, SheetSplit, Text, TextButton } from '@/ui';

import { numberWord, type MissingWord } from './review-logic';

export type ReviewNumberCardProps = {
  /** The number with its current colour (an in-flight mark already applied). */
  number: TeacherHomeworkNumber;
  /** Verdict of the latest finished check for this number, if it has one. */
  result: TeacherHomeworkCheckResult | undefined;
  /** The AI could not judge it although it had a mark already, and nobody has answered: «ИИ не уверен · было «не решено»». */
  doubt: boolean;
  /** A check has ended and has nothing about this number (`missingWord`). */
  missing: MissingWord;
  /** What it is judged by (`numberPhotos`). */
  photos: readonly HomeworkPhotoRef[];
  /** Said in their place when there are none (`noPhotosText`). */
  noPhotos: string;
  /** The photo that was open last, in a ring, and its place (`PhotoGrid`). */
  lastPhotoId: string | null;
  lastPhotoRef: Ref<ViewInstance>;
  /** Lesson mode: the phone is turned towards the student, staff-only diagnostics are hidden. */
  lessonMode: boolean;
  onOpenPhoto: (index: number) => void;
  onHistory: () => void;
};

/**
 * Everything a number of a homework is marked by, in one place and nothing folded — the same window as «Решение и ответ» of a
 * lesson (docs/spec/04-teacher-students.md S4 "number card"): the student's question, one card of the statement and its answer,
 * the photos large enough to read, and what the AI made of them — its verdict, what it has read, its comment, formulas typeset.
 * The answer stands before the solution it is compared with: at the end it had to be scrolled to and kept in the head. With the
 * phone turned to the student it is at the end. The marks stand under it all, always in sight (`ReviewNumberFooter`). What was
 * written on the photo for the checker («засчитай верно») stands right over the photos, in the words of the lesson's window: in the
 * fold at the end it was under the edge just where the mark is set. Only the suspicion of a copy stays folded there: it is not about
 * the solution. A number no check has found says so right under its statement, over the photos; while it is not handed in yet, they are all the photos
 * of the homework and stand folded — the work of other numbers under «ещё не сдано» was looked through for this one (Игорь, round 9) —, not gone:
 * the AI may have missed it. On an iPad that lies on its side it is two columns (`SheetSplit`): the words on the left, the photos beside them — its
 * window is the lowest of all, and either the AI's words or the second photo were under the edge.
 */
export function ReviewNumberCard({ number, result, doubt, missing, photos, noPhotos: noPhotosWord, lastPhotoId, lastPhotoRef, lessonMode, onOpenPhoto, onHistory }: ReviewNumberCardProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.students.review;
  const mt = m.teacher.review;
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [fullAnswer, setFullAnswer] = useState(false);
  const folded = missing === 'notSentYet' && photos.length > 0;
  const [photosOpen, setPhotosOpen] = useState(false);

  const recognized = result && result.verdict !== 'UNCERTAIN' ? (result.recognizedAnswer ?? '').trim() : '';
  const shortRecognized = recognized ? shortenRecognizedAnswer(recognized) : '';
  const checkerNote = !lessonMode && result?.injectionSuspected ? (result.injectionNote ?? '').trim() : null;
  const quote = checkerNote ? quoteIn(checkerNote) : null;
  const copied = !lessonMode && result?.copySuspected === true ? result : null;
  const answer = (
    <Field label={dict.topics.viewNumbers.answer}>
      {number.answerLatex ? (
        <MathContent value={number.answerLatex} variant="bare" testID={`review-number-answer-${number.homeworkNumberId}`} />
      ) : (
        <Text variant="small" color="textMuted" testID={`review-number-answer-${number.homeworkNumberId}`}>
          {mt.noAnswer}
        </Text>
      )}
    </Field>
  );
  const unsure = result?.verdict === 'UNCERTAIN';
  const verdict = unsure ? (doubt ? mt.aiUnsure : mt.aiUnsureYours) : result ? t.verdict[result.verdict].chip : '';
  // The mark is his answer: «ИИ не уверен» and the comment of a check that could not decide («Верно.») would only argue with it. Answered
  // in this very window, they leave their place empty: what stands under them does not move.
  const answered = unsure && !doubt && number.status !== null;
  const [answeredBefore] = useState(answered);

  const noPhotos =
    photos.length === 0 && missing === null ? (
      <Text variant="small" color="textMuted" testID={`review-number-no-photos-${number.homeworkNumberId}`}>
        {noPhotosWord}
      </Text>
    ) : null;
  const unfound = missing ? (
    <View>
      <Text color="label" testID={`review-number-missing-${number.homeworkNumberId}`}>
        {capitalized(mt[missing])}
      </Text>
      {folded ? (
        <DisclosureRow
          label={mt.allPhotos}
          meta={`· ${photos.length}`}
          expanded={photosOpen}
          onToggle={() => setPhotosOpen((open) => !open)}
          testID={`review-number-all-photos-${number.homeworkNumberId}`}
        />
      ) : null}
    </View>
  ) : null;

  return (
    <SheetSplit
      testID={`review-number-${number.homeworkNumberId}`}
      head={
        <View style={styles.part}>
          {number.note.trim() ? (
            <Card style={styles.field} testID={`review-number-note-${number.homeworkNumberId}`}>
              <Text variant="label" color="textMuted">
                {mt.question}
              </Text>
              <Text selectable>{number.note.trim()}</Text>
            </Card>
          ) : null}

          <Card style={styles.task} testID={`review-number-task-${number.homeworkNumberId}`}>
            {number.conditionLatex ? (
              <MathContent value={number.conditionLatex} variant="bare" testID={`review-number-condition-${number.homeworkNumberId}`} />
            ) : (
              <Text variant="small" color="textMuted" testID={`review-number-no-condition-${number.homeworkNumberId}`}>
                {m.common.math.noStatement}
              </Text>
            )}
            {lessonMode ? null : (
              <>
                <Divider color="rowBorder" />
                {answer}
              </>
            )}
          </Card>

          {checkerNote !== null ? (
            <Notice
              tone="error"
              text={
                quote
                  ? format(m.planner.lessonBoard.checkerNoteQuoted, { note: quote })
                  : [m.planner.lessonBoard.checkerNoteTitle, checkerNote].filter(Boolean).join(': ')
              }
              testID={`review-number-checker-note-${number.homeworkNumberId}`}
            />
          ) : null}
          {noPhotos}
          {unfound}
        </View>
      }
      // A column of its own only for something to look at: one line would leave it empty.
      aside={
        photos.length > 0 && (!folded || photosOpen) ? (
          <PhotoGrid
            photos={photos.map((photo) => ({ key: photo.fileId, fileId: photo.fileId, name: photo.originalName }))}
            size="reading"
            markedKey={lastPhotoId}
            markedRef={lastPhotoRef}
            onOpen={onOpenPhoto}
            testID={`review-number-photos-${number.homeworkNumberId}`}
          />
        ) : undefined
      }
      tail={
        <View style={styles.part}>
          {(verdict || result?.comment) && !(answered && answeredBefore) ? (
            <View
              style={[styles.said, answered ? styles.gone : null]}
              accessibilityElementsHidden={answered}
              importantForAccessibility={answered ? 'no-hide-descendants' : 'auto'}
              aria-hidden={answered || undefined}
              testID={answered ? undefined : `review-number-said-${number.homeworkNumberId}`}
            >
              {/* A colour only where the verdict asks for attention; «Верно» is a plain fact, and so is what the teacher has overruled. */}
              {result?.verdict === 'INCORRECT' && numberWord(number.status, result.verdict) === 'ai' ? (
                <Chip tone="red" label={verdict} style={styles.verdict} />
              ) : verdict ? (
                <Text variant="small" color="textMuted">
                  {doubt ? format(mt.doubtWas, { verdict, status: statusLabel(number.status, m.common.statuses) }) : capitalized(verdict)}
                </Text>
              ) : null}

              {shortRecognized ? (
                shortRecognized === recognized ? (
                  <MathInlineText value={format(t.recognized, { answer: recognized })} variant="small" color="textMuted" />
                ) : (
                  // The site shows the whole answer in a tooltip; here a tap unfolds it.
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={format(t.recognized, { answer: recognized })}
                    accessibilityState={{ expanded: fullAnswer }}
                    scaleTo={1}
                    onPress={() => setFullAnswer((open) => !open)}
                    testID={`review-number-recognized-${number.homeworkNumberId}`}
                  >
                    <MathInlineText value={format(t.recognized, { answer: fullAnswer ? recognized : shortRecognized })} variant="small" color="textMuted" />
                  </PressableScale>
                )
              ) : null}

              {result?.comment ? <MathInlineText value={result.comment} /> : null}
            </View>
          ) : null}

          {lessonMode ? answer : null}

          {copied ? (
            <View>
              <DisclosureRow
                label={t.diagnosticsSummary}
                icon="lock"
                expanded={diagnosticsOpen}
                onToggle={() => setDiagnosticsOpen((open) => !open)}
                testID={`review-number-diagnostics-${number.homeworkNumberId}`}
              />
              {diagnosticsOpen ? (
                <View style={styles.diagnostics}>
                  <Text variant="small" color="label">
                    {t.copySuspected}
                    {copied.copyReason ? `: ${copied.copyReason}` : '.'}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          <TextButton
            label={dict.topics.history.show}
            accessibilityLabel={format(mt.historyOf, { n: number.number })}
            onPress={onHistory}
            testID={`review-number-history-${number.homeworkNumberId}`}
            style={styles.history}
          />
        </View>
      }
    />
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

const useStyles = makeStyles((t) => ({
  part: { gap: t.space.lg },
  field: { gap: t.space.xxs },
  task: { gap: t.space.md },
  said: { gap: t.space.sm },
  gone: { opacity: 0 },
  verdict: { alignSelf: 'flex-start' },
  diagnostics: { gap: t.space.xxs, paddingLeft: t.sizes.icon.sm + t.space.sm, paddingBottom: t.space.xs },
  history: { alignSelf: 'flex-start' },
}));
