import { useMemo, useState, type Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { LessonItemDto, StudentHomeworkNumberDto } from '@/api/types';
import { MathContent, MathInlineText, findBrokenFormulas } from '@/components/math';
import { NumberStatusMark, statusLabel } from '@/components/numbers';
import { RetryWaitLine } from '@/components/retry-wait';
import { keepEnd } from '@/domain/keep-together';
import { homeworkStatusLabel } from '@/domain/statuses';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Card, Icon, Notice, PressableScale, Text, TextArea, TextButton, useInsideSurface } from '@/ui';

import { AskTeacherRow } from '../study/ask-teacher-row';
import { NoteFooter } from '../study/note-footer';
import { isUntouchedNote } from '../study/note-model';
import { useNoteEditor } from '../study/use-note-editor';
import { isOlderMark, numberVerdict, type KeptVerdict, type MissingKind } from './check-model';
import { NumberCheckLines } from './number-check-lines';
import { OutcomeLine } from './outcome-line';
import { statementPlace, type ShownMark } from './sync-model';
import { useHearLessonWord, useHasLessonSpoken, useLessonWord } from './use-lesson-word';

export type HomeworkNumberCardProps = {
  /** A line of a result has just led here: the ring of a chosen card, for a moment. */
  lit?: boolean;
  /** With the mark the homework shows (`shownMarks`): an old red of other work is «не отмечено» here (102 · 2.9). */
  number: ShownMark<StudentHomeworkNumberDto>;
  /** false only when the server has no notes column. */
  notesEnabled: boolean;
  /** `limits.noteMaxLength` (240). */
  noteMaxLength: number;
  /** What the last check that found the number has said about it (`keepVerdicts`). */
  kept?: KeptVerdict;
  /** … and that was a check before the last one (`isEarlierVerdict`). */
  earlier?: boolean;
  /** The check had left it to the teacher, and he has marked it since (`isLookedAt`). */
  looked?: boolean;
  /** The photos of the last check had nothing about it: what is said of that (`missingKind`), and when they were handed in. */
  missing?: { kind: MissingKind; at: string } | null;
  /** New photos wait on the page, or are on their way: what the last ones had is not said over them. */
  newPhotos?: boolean;
  /** The homework is on its way, being checked, or with the teacher: the mark is not of what has just been handed in, nor is a verdict of before. */
  checking?: boolean;
  /** Every check of this homework was seen on this phone (`hasSeenChecks`) … */
  seenAll?: boolean;
  /** … and none of them, nor anybody since, has set its mark (`isMarkOfOtherWork`). */
  ofOtherWork?: boolean;
  /** The number on the lesson that is on (`liveItemOf`): the homework says what has come of it there. */
  lessonItem?: LessonItemDto | null;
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
  /** The field of the question stands open: he has pressed its row, or written in it, on this visit. */
  noteOpen: boolean;
  onOpenNote: () => void;
  /** The field with the line under it: the page brings it into sight when it has been opened by a press. */
  noteRef?: Ref<ViewInstance>;
  /** «Реши в тетради и сфотографируй»: `said` — always, `hint` — with the hints on. Null — there is nothing to do in this homework. */
  notebook: 'said' | 'hint' | null;
  /** The homework has other numbers: they need not come in one photo. */
  oneByOne: boolean;
};

/**
 * One problem of a homework (docs/spec/03-student-homework-lesson.md §1 H2.c): the number with its
 * read-only status, the mark and its word as on the page of the number; the statement; what the last check has said about it;
 * and the student's question to the teacher with autosave — the site's note, under a name that says what it is for. A number
 * without a statement whose topic has a tasks PDF offers «Условие — в PDF заданий темы», which opens it (93-sync-student §2.5
 * item 6); with no file either, one line says that there is none yet (102 · 1.7). Who sets the marks is said over the numbers, not on the card (item 4); what a yellow mark means is said here, by the
 * mark itself and with the hints off too (99 R16, §7.8). The reference answer is never
 * sent to a student. The note uses the same editor as the number screen (the site renders both with one
 * component): a refused save stays unsaved and is sent again on blur, on «Повторить» and when the card
 * goes away; saves are sent one at a time.
 *
 * What a lesson has said of a number stands here as on its own page, whichever of the two is newer, the check or the lesson — «На занятии:
 * перерешай» and why, «Сдано на занятии…» of a solution that waits: a bare red mark here sent the student to look for the reason
 * (Полина), and the homework knew nothing of a number handed in an hour ago (Софья). A number with a mistake in its statement
 * has «Спроси учителя» for all that is to be done: «перерешай» under it blamed him for it (Илья) — once the number is counted, only whose the mistake is.
 * What a line under the statement says is not said beside the number, whenever that line is from: one red number said it four times (Даша), and the moment
 * she handed in a new photo the line became «Прошлая проверка: перерешай» and «не решено» came up in red, as the answer to it (round 10). While the
 * homework is with them the label is not drawn at all; the tile keeps its sign, and a screen reader hears the status.
 *
 * The question is a row, «Спросить учителя», until it is pressed or there is something in the field: an empty box right under an equation,
 * the only one of the page, was taken for the place of the answer by every newcomer of round 8, whatever its placeholder said. Where the
 * answer goes stands in its place — «Реши в тетради и сфотографируй, можно по одному номеру».
 */
export function HomeworkNumberCard({ lit = false, number, notesEnabled, noteMaxLength, kept, earlier = false, looked = false, missing = null, newPhotos = false, checking = false, seenAll = false, ofOtherWork = false, lessonItem = null, statementRef, onStatementLayout, topicTitle, nowMs, onNoteFocus, noteOpen, onOpenNote, noteRef, notebook, oneByOne }: HomeworkNumberCardProps) {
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
  const place = statementPlace(number);
  const tasksFile = place === 'pdf' ? number.topicTasksFile : null;
  const conditionInPdfText = format(t.conditionInPdf, { link: t.conditionPdfLink });
  const broken = useMemo(() => findBrokenFormulas(number.conditionLatex ?? '').length > 0, [number.conditionLatex]);
  const unsolved = number.status === null || number.status === 'RED';
  const { homeworkNumberId } = number;
  const ofLesson = useLessonWord({ id: homeworkNumberId, status: number.status }, { item: lessonItem, checkedAt: missing?.at ?? kept?.at ?? null, nowMs });
  useHearLessonWord(ofLesson, lessonItem);
  const spoken = useHasLessonSpoken(homeworkNumberId, lessonItem);
  // The mark of a solved number says it all: «Принято» of the lesson under «Автопроверка: верно» would be one word too many. And what is of
  // the lesson alone — a check that broke off there, «Не успел» — is said on the lesson: «Сдай фото ещё раз» here would be of this homework.
  const newer = unsolved && ofLesson?.tone !== 'muted' && ofLesson?.tone !== 'failed' ? ofLesson : null;
  const lessonSays = broken && newer?.tone === 'RED' ? null : newer;
  const verdict = newer ? null : numberVerdict(number.status, kept?.result, looked);
  const said = broken && (verdict === 'redo' || verdict === 'teacherRedo') ? null : verdict;
  // What the line under the statement says is not said beside the number as well: neither the red word, nor the yellow one — nor its dot
  // alone, which was taken for something not read yet (Мария).
  const saidBelow = (said !== null && said !== 'teacher') || lessonSays?.tone === 'RED' || lessonSays?.tone === 'waiting';
  const markSaid = saidBelow || (checking && number.status === 'RED');
  // Solved, with the teacher, with a mistake in its statement or without one — there is nothing to take a photo of.
  const toSolve = notebook !== null && unsolved && !broken && place !== 'none' && said !== 'teacher' && lessonSays?.tone !== 'waiting';
  const how = toSolve ? (
    <Text variant="small" color={notebook === 'said' ? 'label' : 'textMuted'} testID={`number-notebook-${number.number}`}>
      {keepEnd(oneByOne ? m.studentWork.homework.notebookOneByOne : m.studentWork.homework.notebook)}
    </Text>
  ) : null;
  const [pressed, setPressed] = useState(false);
  const writes = noteOpen || !isUntouchedNote(note);

  return (
    <Card selected={lit} style={styles.card} testID={`number-card-${number.number}`}>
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
            <Text
              variant="sectionTitle"
              tabular
              accessibilityRole="header"
              accessibilityLabel={[format(dict.common.numberSign, { n: number.number }), homeworkStatusLabel(number.status, dict), topicTitle]
                .filter(Boolean)
                .join(', ')}
              style={styles.title}
            >
              {number.number}
            </Text>
            {/* The status is read-only for a student: it is set by the check or by the teacher. */}
            <View style={styles.status}>
              {markSaid ? null : <NumberStatusMark status={number.status} />}
              {/* The mark of «не решено» is its word already; a dot alone does not say what it means. As on the number's page. */}
              {number.status === null || number.status === 'RED' || markSaid ? null : (
                <Text variant="small" color="label" importantForAccessibility="no" accessibilityElementsHidden testID={`number-status-${number.number}`}>
                  {statusLabel(number.status, m.common.statuses)}
                </Text>
              )}
            </View>
          </View>
          {/* On the whole width of the card: beside the mark «Производная и исследова…» was all there was of it (Полина, round 9). */}
          {topicTitle ? (
            <Text variant="small" color="textMuted" numberOfLines={2} importantForAccessibility="no" accessibilityElementsHidden style={styles.topic} testID={`number-topic-${number.number}`}>
              {topicTitle}
            </Text>
          ) : null}
          {/* The verdict under the statement says it better: «верно, но не с первого раза». */}
          {number.status === 'YELLOW' && verdict !== 'correctLater' ? (
            <Text variant="small" color="textMuted" testID={`number-mistakes-${number.number}`}>
              {t.mistakesHint}
            </Text>
          ) : null}
        </View>

        {place === 'text' ? (
          // `MathContent` draws the soft panel of a statement itself.
          <MathContent value={number.conditionLatex ?? ''} variant={nested ? 'bare' : 'card'} brokenNote={unsolved ? true : 'calm'} testID={`number-condition-${number.number}`} />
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
        ) : (
          // In the very place of the statement (102 · 1.7). The row «Спросить учителя» under it is the way to do it; of a counted number there is nothing to ask.
          <Text variant="small" color="label" testID={`number-no-condition-${number.number}`}>
            {unsolved ? m.common.math.noStatementStudent : m.common.math.noStatementCalm}
          </Text>
        )}
      </View>

      {newer ? null : (
        <NumberCheckLines
          number={number.number}
          verdict={said}
          result={kept?.result}
          earlier={earlier}
          checking={checking}
          // «Ошибка в условии, не у тебя. Спроси учителя» is all that is to be said of a broken one.
          missing={newPhotos || broken ? null : (missing?.kind ?? null)}
          markIsOlder={isOlderMark({ ofOtherWork, notFound: missing !== null, kept, spoken, seenAll })}
          wrong={broken ? undefined : kept?.wrong}
        />
      )}
      {lessonSays ? (
        <View style={styles.lesson}>
          <OutcomeLine tone={lessonSays.tone} text={lessonSays.text} testID={`number-lesson-word-${number.number}`} />
          {lessonSays.remark ? <MathInlineText value={lessonSays.remark} variant="small" color="label" /> : null}
        </View>
      ) : null}

      {notebook === 'said' ? how : <Hint>{how}</Hint>}

      {!notesEnabled || note.disabledByServer ? null : !writes ? (
        <AskTeacherRow
          number={number.number}
          onPress={() => {
            setPressed(true);
            onOpenNote();
          }}
        />
      ) : (
        <View ref={noteRef} collapsable={false} style={styles.note}>
          <TextArea
            variant="note"
            // The cursor goes where he has pressed. A field that stood open does not take it.
            autoFocus={pressed}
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
      )}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  statement: { gap: t.space.md },
  heading: { gap: t.space.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  title: { flex: 1, minWidth: 0 },
  // Of the number over it, not of the remark under it.
  topic: { marginTop: -t.space.xs },
  status: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  pdf: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, minHeight: t.sizes.minTouch, alignSelf: 'flex-start' },
  pdfText: { flexShrink: 1 },
  pressed: { opacity: 0.6 },
  lesson: { gap: t.space.xxs },
  note: { gap: t.space.xxs },
}));
