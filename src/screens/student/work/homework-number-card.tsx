import { useMemo, type Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { StudentCheckResultDto, StudentHomeworkNumberDto } from '@/api/types';
import { MathContent, MathInlineText, findBrokenFormulas } from '@/components/math';
import { NumberStatusMark, statusLabel } from '@/components/numbers';
import { RetryWaitLine } from '@/components/retry-wait';
import { homeworkStatusLabel } from '@/domain/statuses';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { makeStyles, useTheme } from '@/theme';
import { Card, Icon, Notice, PressableScale, Text, TextArea, TextButton, useInsideSurface } from '@/ui';

import { NoteFooter } from '../study/note-footer';
import { useNoteEditor } from '../study/use-note-editor';
import { numberVerdict } from './check-model';
import { NumberCheckLines } from './number-check-lines';
import { OutcomeLine } from './outcome-line';
import { conditionInPdf } from './sync-model';
import { useLessonWord } from './use-lesson-word';

export type HomeworkNumberCardProps = {
  number: StudentHomeworkNumberDto;
  /** false only when the server has no notes column. */
  notesEnabled: boolean;
  /** `limits.noteMaxLength` (240). */
  noteMaxLength: number;
  /** What the last check that found the number has said about it (`keepVerdicts`). */
  result?: StudentCheckResultDto;
  /** When that check was handed in; null — none has spoken of it. */
  saidAt?: string | null;
  /** … and that was a check before the last one (`isEarlierVerdict`). */
  earlier?: boolean;
  /** The check had left it to the teacher, and he has marked it since (`isLookedAt`). */
  looked?: boolean;
  /** The last check has not found it in the photos (`isMissingIn`). */
  notFound?: boolean;
  /** The number with its statement: whether they are in sight is measured by the page. */
  statementRef?: Ref<ViewInstance>;
  /** The statement has got its height, or a new one: a formula is drawn after the card. */
  onStatementLayout?: () => void;
  /** The number's topic, named under it when the homework has two or more topics (93-sync-student §2.5 item 5). */
  topicTitle?: string | null;
  /** Server-corrected now. */
  nowMs: number;
  /** He has begun to write a question under it. */
  onNoteFocus?: () => void;
};

/**
 * One problem of a homework (docs/spec/03-student-homework-lesson.md §1 H2.c): the number with its
 * read-only status, the mark and its word as on the page of the number; the statement; what the last check has said about it;
 * and the student's question to the teacher with autosave — the site's note, under a name that says what it is for. A number
 * without a statement whose topic has a tasks PDF offers «Условие — в PDF заданий темы», which opens it (93-sync-student §2.5
 * item 6). Who sets the marks is said over the numbers, not on the card (item 4); what a yellow mark means is said here, by the
 * mark itself and with the hints off too (99 R16, §7.8). The reference answer is never
 * sent to a student. The note uses the same editor as the number screen (the site renders both with one
 * component): a refused save stays unsaved and is sent again on blur, on «Повторить» and when the card
 * goes away; saves are sent one at a time.
 *
 * A number whose mark is of a lesson, and of which the checks of the homework know nothing, says what its own page does: «На занятии:
 * перерешай» and why — a bare red mark here sent the student to look for the reason (Полина). A number with a mistake in its statement
 * has «Спроси учителя» for all that is to be done: «перерешай» under it blamed him for it (Илья).
 */
export function HomeworkNumberCard({ number, notesEnabled, noteMaxLength, result, saidAt = null, earlier = false, looked = false, notFound = false, statementRef, onStatementLayout, topicTitle, nowMs, onNoteFocus }: HomeworkNumberCardProps) {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { dict, m } = useI18n();
  const t = dict.student.numberCard;
  // In a tablet panel this card is a soft panel itself: a statement on a second one would only be pushed off the edge.
  const nested = useInsideSurface();
  const note = useNoteEditor(number.homeworkNumberId, number.note, m.student.note.failed);
  // The server's wait is the editor's own gate (a duration: a clock set back does not lengthen it), so
  // «Повторить» appears exactly when it can send.
  const wait = note.error ? note.waitSeconds : 0;
  // No statement but the topic's tasks PDF holds it; with no file there is no phrase at all.
  const tasksFile = conditionInPdf(number) ? number.topicTasksFile : null;
  const conditionInPdfText = format(t.conditionInPdf, { link: t.conditionPdfLink });
  const verdict = numberVerdict(number.status, result, looked);
  const broken = useMemo(() => findBrokenFormulas(number.conditionLatex ?? '').length > 0, [number.conditionLatex]);
  const said = verdict === 'redo' && broken ? null : verdict;
  const unsolved = number.status === null || number.status === 'RED';
  const ofLesson = useLessonWord({ id: number.homeworkNumberId, status: number.status }, { item: null, checkedAt: saidAt, nowMs });
  const lessonSays = unsolved && verdict === null && !notFound && !(broken && ofLesson?.tone === 'RED') ? ofLesson : null;

  return (
    <Card style={styles.card} testID={`number-card-${number.number}`}>
      {note.error ? (
        // The notice holds the server's text only, so its live region speaks it once; the countdown is a
        // plain line under it (a live region around a countdown makes TalkBack read every tick).
        <Notice
          tone="error"
          text={note.error.message}
          action={
            // Never sent again by itself: the student decides, and only once a rate-limit wait is over.
            wait > 0 ? undefined : (
              <TextButton
                label={m.common.actions.retry}
                accessibilityLabel={format(m.studentWork.homework.noteRetryA11y, { number: number.number })}
                tone="danger"
                onPress={note.retry}
                testID={`number-note-retry-${number.number}`}
              />
            )
          }
          testID={`number-note-error-${number.number}`}
        />
      ) : null}
      {note.error ? <RetryWaitLine seconds={wait} testID={`number-note-wait-${number.number}`} /> : null}

      <View ref={statementRef} onLayout={onStatementLayout} collapsable={false} style={styles.statement}>
        <View style={styles.heading}>
          <View style={styles.head}>
            <View style={styles.title}>
              <Text
                variant="sectionTitle"
                tabular
                accessibilityRole="header"
                accessibilityLabel={[format(dict.common.numberSign, { n: number.number }), homeworkStatusLabel(number.status, dict), topicTitle]
                  .filter(Boolean)
                  .join(', ')}
              >
                {number.number}
              </Text>
              {topicTitle ? (
                <Text variant="small" color="textMuted" numberOfLines={1} importantForAccessibility="no" accessibilityElementsHidden testID={`number-topic-${number.number}`}>
                  {topicTitle}
                </Text>
              ) : null}
            </View>
            {/* The status is read-only for a student: it is set by the check or by the teacher. */}
            <View style={styles.status}>
              <NumberStatusMark status={number.status} />
              {/* The mark of «не решено» is its word already; a dot alone does not say what it means. As on the number's page. Over
                  «верно, но не с первого раза» the word «с ошибками» would argue with it. */}
              {number.status === null || number.status === 'RED' || verdict === 'correctLater' ? null : (
                <Text variant="small" color="label" importantForAccessibility="no" accessibilityElementsHidden testID={`number-status-${number.number}`}>
                  {statusLabel(number.status, m.common.statuses)}
                </Text>
              )}
            </View>
          </View>
          {/* The verdict under the statement says it better: «верно, но не с первого раза». */}
          {number.status === 'YELLOW' && verdict !== 'correctLater' ? (
            <Text variant="small" color="textMuted" testID={`number-mistakes-${number.number}`}>
              {t.mistakesHint}
            </Text>
          ) : null}
        </View>

        {number.conditionLatex?.trim() ? (
          // `MathContent` draws the soft panel of a statement itself.
          <MathContent value={number.conditionLatex} variant={nested ? 'bare' : 'card'} testID={`number-condition-${number.number}`} />
        ) : tasksFile ? (
          <PressableScale
            accessibilityRole="link"
            accessibilityLabel={conditionInPdfText}
            onPress={() => navigation.openFiles([tasksFile], { title: t.conditionPdfLink })}
            pressedStyle={styles.pressed}
            scaleTo={1}
            style={styles.pdf}
            testID={`number-condition-pdf-${number.number}`}
          >
            <Icon name="file" size={theme.sizes.icon.sm} color="accentSolid" />
            <Text variant="link" color="accentSolid" style={styles.pdfText}>
              {conditionInPdfText}
            </Text>
          </PressableScale>
        ) : null}
      </View>

      <NumberCheckLines number={number.number} verdict={said} result={result} earlier={earlier} notFound={notFound} />
      {lessonSays ? (
        <View style={styles.lesson}>
          <OutcomeLine tone={lessonSays.tone} text={lessonSays.text} testID={`number-lesson-word-${number.number}`} />
          {lessonSays.remark ? <MathInlineText value={lessonSays.remark} variant="small" color="label" /> : null}
        </View>
      ) : null}

      {notesEnabled && !note.disabledByServer ? (
        <View style={styles.note}>
          <TextArea
            variant="note"
            // The counter stands in the line under the field, with the save state.
            labelAside={false}
            placeholder={m.student.note.placeholder}
            value={note.text}
            onChangeText={note.onChangeText}
            onFocus={onNoteFocus}
            onBlur={note.flush}
            maxLength={noteMaxLength}
            accessibilityLabel={format(m.student.note.name, { number: number.number })}
            testID={`number-note-${number.number}`}
          />
          <NoteFooter text={note.text} maxLength={noteMaxLength} status={note.status} undo={note} testID={`number-note-status-${number.number}`} />
        </View>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  statement: { gap: t.space.md },
  heading: { gap: t.space.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  title: { flex: 1, minWidth: 0 },
  status: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  pdf: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, minHeight: t.sizes.minTouch, alignSelf: 'flex-start' },
  pdfText: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  lesson: { gap: t.space.xxs },
  note: { gap: t.space.xxs },
}));
