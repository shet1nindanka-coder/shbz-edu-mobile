import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { HomeworkPhotoRef, TeacherHomeworkCheckResult, TeacherHomeworkNumber } from '@/api/types';
import { DisclosureRow } from '@/components/disclosure-row';
import { PhotoGrid } from '@/components/files';
import { MathContent, MathInlineText } from '@/components/math';
import { statusLabel } from '@/components/numbers';
import { shortenRecognizedAnswer } from '@/domain/latex-inline';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Card, Chip, Divider, PressableScale, Text, TextButton } from '@/ui';

import { hasResultDiagnostics, numberWord } from './review-logic';

export type ReviewNumberCardProps = {
  /** The number with its current colour (an in-flight mark already applied). */
  number: TeacherHomeworkNumber;
  /** Verdict of the latest finished check for this number, if it has one. */
  result: TeacherHomeworkCheckResult | undefined;
  /** The AI could not judge it although it had a mark already, and nobody has answered: «ИИ: на проверке · было «не решено»». */
  doubt: boolean;
  /** A check has ended and has nothing about this number. */
  missing: boolean;
  /** What it is judged by (`numberPhotos`). */
  photos: readonly HomeworkPhotoRef[];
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
 * phone turned to the student it is at the end. The marks stand under it all, always in sight (`ReviewNumberFooter`). Only the
 * staff's diagnostics are folded: they are not about the solution.
 */
export function ReviewNumberCard({ number, result, doubt, missing, photos, lessonMode, onOpenPhoto, onHistory }: ReviewNumberCardProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.students.review;
  const mt = m.teacher.review;
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [fullAnswer, setFullAnswer] = useState(false);

  const recognized = result && result.verdict !== 'UNCERTAIN' ? (result.recognizedAnswer ?? '').trim() : '';
  const shortRecognized = recognized ? shortenRecognizedAnswer(recognized) : '';
  const showDiagnostics = !lessonMode && result !== undefined && hasResultDiagnostics(result);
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
  const verdict = result ? t.verdict[result.verdict].chip : missing ? mt.notOnPhoto : '';

  return (
    <View style={styles.card} testID={`review-number-${number.homeworkNumberId}`}>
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

      {photos.length > 0 ? (
        <PhotoGrid
          photos={photos.map((photo) => ({ key: photo.fileId, fileId: photo.fileId, name: photo.originalName }))}
          size="reading"
          onOpen={onOpenPhoto}
          testID={`review-number-photos-${number.homeworkNumberId}`}
        />
      ) : (
        <Text variant="small" color="textMuted" testID={`review-number-no-photos-${number.homeworkNumberId}`}>
          {mt.noPhotosYet}
        </Text>
      )}

      {verdict || result?.comment ? (
        <View style={styles.said}>
          {/* A colour only where the verdict asks for attention; «Верно» is a plain fact, and so is what the teacher has overruled. */}
          {result?.verdict === 'INCORRECT' && numberWord(number.status, result.verdict) === 'ai' ? (
            <Chip tone="red" label={verdict} style={styles.verdict} />
          ) : verdict ? (
            <Text variant="small" color="textMuted">
              {doubt ? format(mt.doubtWas, { verdict, status: statusLabel(number.status, m.common.statuses) }) : verdict.charAt(0).toUpperCase() + verdict.slice(1)}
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

      {showDiagnostics && result ? (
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
              {result.copySuspected ? (
                <Text variant="small" color="label">
                  {t.copySuspected}
                  {result.copyReason ? `: ${result.copyReason}` : '.'}
                </Text>
              ) : null}
              {result.injectionSuspected ? (
                <Text variant="small" color="label">
                  {t.injectionNote}
                  {result.injectionNote ? `: ${result.injectionNote}` : '.'}
                </Text>
              ) : null}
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
  card: { gap: t.space.lg },
  field: { gap: t.space.xxs },
  task: { gap: t.space.md },
  said: { gap: t.space.sm },
  verdict: { alignSelf: 'flex-start' },
  diagnostics: { gap: t.space.xxs, paddingLeft: t.sizes.icon.sm + t.space.sm, paddingBottom: t.space.xs },
  history: { alignSelf: 'flex-start' },
}));
