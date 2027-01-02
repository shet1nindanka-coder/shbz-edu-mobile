import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';

import type { HomeworkNumberStatus, StudentNumberDetailResponse } from '@/api/types';
import { MathContent, MathInlineText, findBrokenFormulas } from '@/components/math';
import { NumberStatusMark, statusLabel } from '@/components/numbers';
import { homeworkStatusLabel } from '@/domain/statuses';
import { format, useI18n, type Dictionary } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Icon, ListRow, Skeleton, Text, accessibilityLabelOf, type IconName } from '@/ui';

import { HomeworkStateCaption } from '../work/homework-state-caption';
import type { LessonOutcome } from '../work/logic';
import { NumberCheckLines, type NumberCheckLinesProps } from '../work/number-check-lines';
import { OutcomeLine } from '../work/outcome-line';
import { statementPlace, type MarksOrigin } from '../work/sync-model';
import { NoteField } from './note-field';
import type { NumberPlace } from './number-model';

/** A place where the number is set, a row that leads there. */
export type NumberPlaceRow = {
  text: string;
  /** Of a homework: its deadline. */
  caption?: string;
  tone?: 'attention' | 'warning' | 'muted';
  /** «сдано, ждёт проверки» of that homework, before the deadline or in its place: as its row in «дз» (100 §3.1). */
  waits?: string;
  onOpen: () => void;
};

/** Where the page of a number leads. */
export type NumberPlaces = {
  /** The homework it is set in, or was: where its solution is handed in. */
  homework?: NumberPlaceRow;
  /** The lesson that is on and has set it. */
  lesson?: NumberPlaceRow;
  /** The theory of its topic, when the library has it. */
  theory?: NumberPlaceRow;
  /** … and the library is on its way: the row has its place already. */
  theoryReading?: boolean;
  /** … and has it not: said in its place, or he goes to look for it in «Теория» (Саша). */
  hasNoTheory?: boolean;
};

export type NumberBodyProps = {
  detail: StudentNumberDetailResponse;
  /** The mark that is shown: of a number that is being checked — the one it had before. */
  status: HomeworkNumberStatus | null;
  /** The line under the statement says it (`outcomeSaysMark`): no mark and no word of it over the statement. */
  markIsSaid: boolean;
  /**
   * Neither a check of its homework nor a lesson has spoken of it: the mark is of earlier work — or, with photos on the page of the homework
   * that were never handed in, perhaps the teacher's, who sees them (`marksOrigin`). Null — nothing is known of that.
   */
  markOrigin: MarksOrigin;
  /**
   * He has never handed in anything, and a photo of this number is still to come: who sets the marks is said (102 · 9.12), unless there is more to say
   * of this one.
   */
  explains?: boolean;
  /** The note field got the focus. */
  onNoteFocus?: () => void;
  /** The field of the question stands open (`NoteField`): the page keeps it, a tablet that is split draws the card anew. */
  noteOpen: boolean;
  onOpenNote: () => void;
  /** «Условие — в PDF заданий темы» was pressed: open the topic's tasks file. */
  onOpenTasks?: () => void;
  /** What the checks have said about it, the words of its card in the homework. */
  check?: Omit<NumberCheckLinesProps, 'number'> | null;
  /** That is still being read, or the lesson is, and nothing else is known of the number. */
  checkReading?: boolean;
  /** What a lesson has said of it (`lessonWord`): newer than `check`, and in its place. */
  lessonWord?: LessonOutcome | null;
  /** Set nowhere now (`NumberPlace.nowhere`). */
  nowhere?: NumberPlace['nowhere'];
  /** The phone remembers it from a lesson (`useHasLessonSpoken`): then it does not guess where the mark has come from. */
  wasAtLesson?: boolean;
  /** The rows of its places (`NumberPlaceRows`), between what was said of it and the note; a tablet has them in a panel of their own. */
  places?: ReactNode;
  /** It is a number of the lesson that is on: there the teacher can be asked. */
  atLesson: boolean;
  /** The teacher reads the note of it: `NoteField`. */
  noteReaches: boolean | null;
};

/** «№ 010206, не отмечено»: spoken with the mark, and with the card itself when no mark is drawn in it. */
export function numberName(number: string, status: HomeworkNumberStatus | null, dict: Dictionary): string {
  return `${format(dict.topics.widgets.numberLabel, { number })}, ${homeworkStatusLabel(status, dict)}`;
}

/**
 * What the page of one problem says of it (site: `StudentSingleNumberCard`, 02 S3): the student's own traffic-light status
 * (read-only — it is set by the AI check or the teacher), the statement, and the personal note. The number is the title
 * of the page and is not said again (98 §3.1; the site's `showNumberHeading={false}`), so a mark has its word beside it
 * and an unmarked problem begins with its statement. No status picker, no answer, no deadline. Under «с ошибками» stands what
 * it means, with the hints off too: the check says «Верно», and the number is still yellow (99 R16, §7.8) — but where the line under the
 * statement says it, the page begins with the statement as well: one yellow number said it three times.
 * A number with no statement points to its topic's tasks PDF instead, when the topic has one (93 §2.6), and says that there is none yet, when it has
 * not (102 · 1.7): «спроси учителя» goes with it only where somebody hears him. Under it stands what the
 * last check has said, or a lesson, whichever is newer: in the look they have on the card of the homework and of the lesson; of a number with
 * a mistake in its statement nobody says «перерешай», as there. Nothing is
 * handed in here: the rows of its places lead to where it is (`NumberPlaceRows`), and a number that is set nowhere is told so. One card on
 * a phone, the left panel on a tablet.
 */
export function NumberBody({
  detail,
  status,
  markIsSaid,
  markOrigin,
  explains = false,
  onNoteFocus,
  noteOpen,
  onOpenNote,
  onOpenTasks,
  check,
  checkReading = false,
  lessonWord = null,
  nowhere = null,
  wasAtLesson = false,
  places,
  atLesson,
  noteReaches,
}: NumberBodyProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.student.numberCard;
  const { number } = detail;
  const place = statementPlace({ conditionLatex: number.conditionLatex, topicTasksFile: detail.topic.tasksFile });
  const isBroken = useMemo(() => findBrokenFormulas(number.conditionLatex ?? '').length > 0, [number.conditionLatex]);
  const hasMark = status !== null && !markIsSaid;
  // «Спроси учителя» under a broken statement, or in the place of one that is not there: where something is left to ask about, and somebody hears
  // it — he reads the question of a number he has given, and on the lesson he is there (Саша, Илья, round 10).
  const canAsk = (status === null || status === 'RED') && (noteReaches !== false || atLesson);

  // A marked number that is set nowhere: where its mark has come from, one line, and at the mark. Under «Отметки ставит автопроверка» a second
  // one, «Отметка — с занятия или от учителя», asked which of the two was true, and stood elsewhere than the same line of another number
  // (Полина, Тимур, round 8).
  const copy = m.student.number;
  const nowhereText = nowhere === null || lessonWord ? null : nowhere === 'solved' ? (wasAtLesson ? copy.markedAtLesson : copy.neverSet) : nowhere === 'red' ? copy.nowhereMarked : copy.nowhere;
  const originText = nowhere === 'unset' ? null : nowhereText;
  // A mark older than the homework, by what its checks have said, is told at the mark and not under the statement as well: «Отметки ставит автопроверка»
  // stood over it, and «Отметка — с прошлой работы» under it (Илья, round 10). Who sets the marks is said to a newcomer alone, until his first hand-in
  // (102 · 9.12): after a year it stood at every number of his, also at the solved ones and at those nobody has set (Артём).
  const isOld = markOrigin === 'old' || check?.markIsOlder === true;
  const who = explains ? (detail.aiMode === 'off' ? t.statusHintTeacher : t.statusHint) : null;
  const hintText = originText ?? (isOld ? m.common.numbers.oldMark : markOrigin === 'unsent' ? copy.oldMarkUnsent : who);
  const hint =
    hintText === null ? null : (
      <Text variant="small" color="textMuted" testID={originText ? 'number-nowhere' : 'number-card-hint'}>
        {hintText}
      </Text>
    );

  return (
    <View style={styles.body}>
      {hasMark ? (
        <View style={styles.statusBlock}>
          <View accessible accessibilityLabel={numberName(number.number, status, dict)} style={styles.status} testID="number-card-status">
            <NumberStatusMark status={status} />
            {/* The mark of «не решено» is its word already; a dot alone says nothing without a number beside it. */}
            {status === 'RED' ? null : (
              <Text variant="small" color="label">
                {statusLabel(status, m.common.statuses)}
              </Text>
            )}
          </View>
          {status === 'YELLOW' ? (
            <Text variant="small" color="textMuted" testID="number-card-mistakes">
              {t.mistakesHint}
            </Text>
          ) : null}
          {hint}
        </View>
      ) : null}

      {place === 'text' ? (
        <MathContent value={number.conditionLatex ?? ''} brokenNote={canAsk ? true : 'calm'} testID="number-condition" />
      ) : place === 'none' ? (
        <Text variant="small" color="label" testID="number-no-condition">
          {canAsk ? m.common.math.noStatementStudent : m.common.math.noStatementCalm}
        </Text>
      ) : onOpenTasks ? (
        <ListRow
          inset={0}
          left={<Icon name="file" size={20} color="textMuted" />}
          title={format(t.conditionInPdf, { link: t.conditionPdfLink })}
          titleLines={2}
          // Without it the row was taken for a message: «Теория» under it has one (Тимур).
          chevron
          divider={false}
          onPress={onOpenTasks}
          testID="number-condition-pdf"
        />
      ) : null}
      {hasMark ? null : hint}

      {isBroken && lessonWord?.tone === 'RED' ? null : lessonWord ? (
        <View style={styles.word}>
          <OutcomeLine tone={lessonWord.tone} text={lessonWord.text} testID="number-lesson-word" />
          {lessonWord.remark ? (
            // The AI may write formulas into its comment.
            <MathInlineText value={lessonWord.remark} variant="small" color="label" testID="number-lesson-remark" />
          ) : null}
        </View>
      ) : check ? (
        <NumberCheckLines
          number={number.number}
          {...check}
          verdict={isBroken && (check.verdict === 'redo' || check.verdict === 'teacherRedo') ? null : check.verdict}
          // As on its card in the homework: «Ошибка в условии, не у тебя» is all there is to say.
          missing={isBroken ? null : check.missing}
          markIsOlder={false}
          wrong={isBroken ? undefined : check.wrong}
        />
      ) : checkReading ? (
        <CheckReading />
      ) : null}

      {nowhereText && !originText ? (
        <Text variant="small" color="textMuted" testID="number-nowhere">
          {nowhereText}
        </Text>
      ) : null}
      {places}

      {detail.notesEnabled ? (
        <NoteField
          // The draft belongs to one problem: another number starts a fresh editor.
          key={number.id}
          homeworkNumberId={number.id}
          number={number.number}
          serverNote={number.note}
          reaches={noteReaches}
          atLesson={atLesson}
          open={noteOpen}
          onOpen={onOpenNote}
          onFocus={onNoteFocus}
        />
      ) : null}
    </View>
  );
}

/** The ways from a number: its homework — also one that is done —, the lesson that is on, the theory of its topic. */
export function NumberPlaceRows({ homework, lesson, theory, theoryReading = false, hasNoTheory = false, inset = 0 }: NumberPlaces & { /** Of a panel that is not padded: the rows bring their own. */ inset?: number }) {
  const styles = useStyles();
  const { m } = useI18n();
  return (
    <View>
      {homework ? <PlaceRow row={homework} icon="notebookPen" inset={inset} testID="number-homework" /> : null}
      {lesson ? <PlaceRow row={lesson} icon="presentation" inset={inset} testID="number-lesson" /> : null}
      {theory ? <PlaceRow row={theory} icon="bookOpen" inset={inset} testID="number-theory" /> : null}
      {theoryReading ? (
        <View style={[styles.theoryReading, { paddingHorizontal: inset }]} testID="number-theory-reading">
          <Skeleton width="55%" />
        </View>
      ) : null}
      {hasNoTheory ? (
        <Text variant="small" color="textMuted" style={homework || lesson ? [styles.noTheory, { paddingHorizontal: inset }] : null} testID="number-no-theory">
          {m.student.number.noTheory}
        </Text>
      ) : null}
    </View>
  );
}

/** The verdict and its remark are on their way: two lines of their height, or the rows under them go down in a second. */
function CheckReading() {
  const theme = useTheme();
  const styles = useStyles();
  const { m } = useI18n();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={m.student.number.checkReading}
      accessibilityState={{ busy: true }}
      style={styles.reading}
      testID="number-check-reading"
    >
      <Skeleton width="55%" height={theme.space.md} />
      <Skeleton width="85%" height={theme.space.md} index={1} />
    </View>
  );
}

function PlaceRow({ row, icon, inset = 0, testID }: { row: NumberPlaceRow; icon: IconName; inset?: number; testID: string }) {
  return (
    <ListRow
      inset={inset}
      left={<Icon name={icon} size={20} color="textMuted" />}
      title={row.text}
      // As its row in «дз» is called, whole: all the topics of it.
      titleLines={5}
      subtitle={row.waits ? undefined : row.caption}
      subtitleNode={row.waits ? <HomeworkStateCaption state={row.waits} calm deadline={row.caption} tone={row.tone ?? 'muted'} /> : undefined}
      accessibilityLabel={row.waits ? accessibilityLabelOf([row.text, accessibilityLabelOf([row.waits, row.caption])], '. ') : undefined}
      subtitleLines={2}
      subtitleTone={row.tone}
      chevron
      divider={false}
      onPress={row.onOpen}
      testID={testID}
    />
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  // As high as the two lines it stands for, with the gap between them.
  reading: { height: 2 * (t.typography.small.lineHeight ?? t.space.lg) + t.space.xxs, justifyContent: 'space-around' },
  word: { gap: t.space.xs },
  // As high as a row of one line.
  theoryReading: { minHeight: t.sizes.row, justifyContent: 'center' },
  // Under the rows, as high as a line of theirs would begin.
  noTheory: { paddingVertical: t.space.sm },
  statusBlock: { gap: t.space.xs },
  status: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
}));
