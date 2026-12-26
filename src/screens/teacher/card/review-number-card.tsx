import { useState } from 'react';
import { View } from 'react-native';

import type { HomeworkNumberStatus, TeacherHomeworkCheckResult, TeacherHomeworkNumber } from '@/api/types';
import { ClearedMark, useClearedMark } from '@/components/cleared-mark';
import { DisclosureRow } from '@/components/disclosure-row';
import { MathContent, MathInlineText } from '@/components/math';
import { shortenRecognizedAnswer } from '@/domain/latex-inline';
import { HOMEWORK_STATUS_ORDER } from '@/domain/statuses';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Card, Chip, PressableScale, StatusOptionGroup, Text, TextButton, useStatusAnnouncement } from '@/ui';

import { hasResultDiagnostics, numberWord } from './review-logic';

export type ReviewNumberCardProps = {
  /** The number with its current colour (an in-flight mark already applied). */
  number: TeacherHomeworkNumber;
  /** Verdict of the latest finished check for this number, if it has one. */
  result: TeacherHomeworkCheckResult | undefined;
  /** Lesson mode: the phone is turned towards the student, staff-only diagnostics are hidden. */
  lessonMode: boolean;
  /** This number's status request is in flight. */
  saving: boolean;
  /** Status writes are cooling down after a refusal that named a wait (the homework card says for how long). */
  blocked: boolean;
  /** Why the last status save failed. */
  error?: string;
  onStatus: (status: HomeworkNumberStatus | null) => void;
  onHistory: () => void;
};

/** Shown in place of a statement or an answer that was not added; the reason is spoken. */
const NONE = '—';

/**
 * Everything about one number of a homework in the review (docs/spec/04-teacher-students.md S4 "number
 * card"), shown in the sheet a number row opens: the AI verdict of the latest finished check, what the
 * model recognised and said — with its formulas typeset, the screen reader gets the source — the student's note, the three
 * statuses in words (a turned-back arrow read as «cancel»; there is room for the words here, unlike in a row of the list) — the
 * filled one IS the current status, so there is no status label next to them (docs/design/glass-over-paper.md §1a) — the staff-only
 * diagnostics, the statement with the reference answer on demand and the way to the status history.
 */
export function ReviewNumberCard({ number, result, lessonMode, saving, blocked, error, onStatus, onHistory }: ReviewNumberCardProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  // A refused mark appears under the marks without moving the focus: VoiceOver and TalkBack have to be told
  // (on Android role="alert" alone says nothing).
  useStatusAnnouncement(error);
  const t = dict.students.review;
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [conditionOpen, setConditionOpen] = useState(false);
  const [fullAnswer, setFullAnswer] = useState(false);

  const recognized = result && result.verdict !== 'UNCERTAIN' ? (result.recognizedAnswer ?? '').trim() : '';
  const shortRecognized = recognized ? shortenRecognizedAnswer(recognized) : '';
  const statuses = m.common.statuses;
  const { mark, restore } = useClearedMark(number.homeworkNumberId, number.status, onStatus);
  const showDiagnostics = !lessonMode && result !== undefined && hasResultDiagnostics(result);

  return (
    <View style={styles.card} testID={`review-number-${number.homeworkNumberId}`}>
      {/* A colour only where the verdict asks for attention; «Верно» is a plain fact, and so is what the teacher has overruled. */}
      {result ? (
        result.verdict === 'INCORRECT' && numberWord(number.status, result.verdict) === 'ai' ? (
          <Chip tone="red" label={t.verdict.INCORRECT.chip} style={styles.verdict} />
        ) : (
          <Text variant="small" color="textMuted">
            {t.verdict[result.verdict].chip}
          </Text>
        )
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

      {number.note ? (
        <Card style={styles.note}>
          <Text variant="kicker" color="textMuted">
            {dict.student.numberCard.note}
          </Text>
          <Text variant="small" selectable>
            {number.note}
          </Text>
        </Card>
      ) : null}

      <View style={styles.marks}>
        <ClearedMark onRestore={restore} disabled={saving || blocked} testID={`review-number-sheet-cleared-${number.homeworkNumberId}`} />
        <StatusOptionGroup
          accessibilityLabel={format(m.teacher.review.statusAria, { n: number.number })}
          options={HOMEWORK_STATUS_ORDER.map((status) => ({ value: status, label: statuses[status].label, tone: status, accessibilityLabel: statuses[status].group }))}
          value={number.status}
          onChange={mark}
          columns={3}
          disabled={saving || blocked}
          testID={`review-number-sheet-status-${number.homeworkNumberId}`}
        />
      </View>

      {error ? (
        <Text variant="captionStrong" color="dangerText" accessibilityRole="alert" testID={`review-number-error-${number.homeworkNumberId}`}>
          {error}
        </Text>
      ) : null}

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

      {/* PROPOSAL of the spec (04 S4, §7 item 15): the statement and the reference answer on demand. */}
      <View>
        <DisclosureRow
          // The chevron says whether it is open; the label stays.
          label={dict.topics.singleNumber.sectionTitle}
          accessibilityLabel={format(conditionOpen ? m.teacher.review.hideConditionOf : m.teacher.review.showConditionOf, { n: number.number })}
          expanded={conditionOpen}
          onToggle={() => setConditionOpen((open) => !open)}
          testID={`review-number-condition-${number.homeworkNumberId}`}
        />
        {conditionOpen ? (
          <Card style={styles.condition}>
            {number.conditionLatex ? (
              <MathContent value={number.conditionLatex} variant="bare" />
            ) : (
              <Text variant="small" color="textMuted" accessibilityLabel={m.teacher.review.noCondition}>
                {NONE}
              </Text>
            )}
            <Text variant="kicker" color="textMuted">
              {dict.topics.viewNumbers.answer}
            </Text>
            {number.answerLatex ? (
              <MathContent value={number.answerLatex} variant="bare" />
            ) : (
              <Text variant="small" color="textMuted" accessibilityLabel={m.teacher.review.noAnswer}>
                {NONE}
              </Text>
            )}
          </Card>
        ) : null}
      </View>

      <TextButton
        label={dict.topics.history.show}
        accessibilityLabel={format(m.teacher.review.historyOf, { n: number.number })}
        onPress={onHistory}
        testID={`review-number-history-${number.homeworkNumberId}`}
        style={styles.history}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md, paddingBottom: t.space.sm },
  verdict: { alignSelf: 'flex-start' },
  marks: { gap: t.space.xs },
  diagnostics: { gap: t.space.xxs, paddingLeft: t.sizes.icon.sm + t.space.sm, paddingBottom: t.space.xs },
  note: { gap: t.space.xxs },
  condition: { gap: t.space.xs },
  history: { alignSelf: 'flex-start' },
}));
