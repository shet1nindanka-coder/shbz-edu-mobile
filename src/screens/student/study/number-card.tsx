import { View } from 'react-native';

import type { StudentNumberDetailResponse } from '@/api/types';
import { MathContent, MathInlineText } from '@/components/math';
import { NumberStatusMark, statusLabel } from '@/components/numbers';
import { homeworkStatusLabel } from '@/domain/statuses';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Card, Icon, ListRow, Skeleton, Text, type IconName } from '@/ui';

import type { LessonOutcome } from '../work/logic';
import { NumberCheckLines, type NumberCheckLinesProps } from '../work/number-check-lines';
import { OutcomeLine } from '../work/outcome-line';
import { NoteField } from './note-field';
import type { NumberPlace } from './number-model';

/** A place where the number is set, a row that leads there. */
export type NumberPlaceRow = { text: string; caption?: string; tone?: 'attention' | 'warning' | 'muted'; onOpen: () => void };

export type NumberCardProps = {
  detail: StudentNumberDetailResponse;
  /** The note field got the focus. */
  onNoteFocus?: () => void;
  /** «Условие — в PDF заданий темы» was pressed: open the topic's tasks file. */
  onOpenTasks?: () => void;
  /** What the checks have said about it, the words of its card in the homework. */
  check?: Omit<NumberCheckLinesProps, 'number'> | null;
  /** That is still being read. */
  checkReading?: boolean;
  /** What a lesson has said of it (`lessonWord`): newer than `check`, and in its place. */
  lessonWord?: LessonOutcome | null;
  /** The homework it is set in, or was: where its solution is handed in. */
  homework?: NumberPlaceRow;
  /** The lesson that is on and has set it. */
  lesson?: NumberPlaceRow;
  /** Set nowhere now (`NumberPlace.nowhere`). */
  nowhere?: NumberPlace['nowhere'];
  /** The teacher reads the note of it: `NoteField`. */
  noteReaches: boolean | null;
};

/**
 * The card of one problem (site: `StudentSingleNumberCard`, 02 S3): the student's own traffic-light status
 * (read-only — it is set by the AI check or the teacher), the statement, and the personal note. The number is the title
 * of the page and is not said again (98 §3.1; the site's `showNumberHeading={false}`), so a mark has its word beside it
 * and an unmarked problem begins with its statement. No status picker, no answer, no deadline. Under «с ошибками» stands what
 * it means, with the hints off too: the check says «Верно», and the number is still yellow (99 R16, §7.8).
 * A number with no statement points to its topic's tasks PDF instead, when the topic has one (93 §2.6). Under it stands what the
 * last check has said, or a lesson, whichever is newer: in the look they have on the card of the homework and of the lesson. Nothing is handed in here, so the card says where the number is set and leads there: its homework — also
 * one that is done — and the lesson that is on; a number that is set nowhere is told so.
 */
export function NumberCard({ detail, onNoteFocus, onOpenTasks, check, checkReading = false, lessonWord = null, homework, lesson, nowhere = null, noteReaches }: NumberCardProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.student.numberCard;
  const { number } = detail;
  const { status } = number;
  const name = `${format(dict.topics.widgets.numberLabel, { number: number.number })}, ${homeworkStatusLabel(status, dict)}`;
  const hasCondition = Boolean(number.conditionLatex && number.conditionLatex.trim());

  // Who sets the marks: always seen, as over the numbers of a homework (owner 09.12.2026).
  const hint = (
    <Text variant="small" color="textMuted" testID="number-card-hint">
      {t.statusHint}
    </Text>
  );

  return (
    <Card accessibilityLabel={status === null ? name : undefined} testID="number-card">
      <View style={styles.body}>
        {status === null ? null : (
          <View style={styles.statusBlock}>
            <View accessible accessibilityLabel={name} style={styles.status} testID="number-card-status">
              <NumberStatusMark status={status} />
              {/* The mark of «не решено» is its word already; a dot alone says nothing without a number beside it. */}
              {status === 'RED' ? null : (
                <Text variant="small" color="label">
                  {statusLabel(status, m.common.statuses)}
                </Text>
              )}
            </View>
            {/* The verdict under the statement says it better: «верно, но не с первого раза». */}
            {status === 'YELLOW' && check?.verdict !== 'correctLater' ? (
              <Text variant="small" color="textMuted" testID="number-card-mistakes">
                {t.mistakesHint}
              </Text>
            ) : null}
            {hint}
          </View>
        )}

        {hasCondition && number.conditionLatex ? (
          <MathContent value={number.conditionLatex} testID="number-condition" />
        ) : detail.topic.tasksFile && onOpenTasks ? (
          <ListRow
            inset={0}
            left={<Icon name="file" size={20} color="textMuted" />}
            title={format(t.conditionInPdf, { link: t.conditionPdfLink })}
            titleLines={2}
            divider={false}
            onPress={onOpenTasks}
            testID="number-condition-pdf"
          />
        ) : null}
        {status === null ? hint : null}

        {lessonWord ? (
          <View style={styles.word}>
            <OutcomeLine tone={lessonWord.tone} text={lessonWord.text} testID="number-lesson-word" />
            {lessonWord.remark ? (
              // The AI may write formulas into its comment.
              <MathInlineText value={lessonWord.remark} variant="small" color="label" testID="number-lesson-remark" />
            ) : null}
          </View>
        ) : check ? (
          <NumberCheckLines number={number.number} {...check} />
        ) : checkReading ? (
          <CheckReading />
        ) : null}

        {homework || lesson ? (
          <View>
            {homework ? <PlaceRow row={homework} icon="notebookPen" testID="number-homework" /> : null}
            {lesson ? <PlaceRow row={lesson} icon="presentation" testID="number-lesson" /> : null}
          </View>
        ) : nowhere && !lessonWord ? (
          <Text variant="small" color="textMuted" testID="number-nowhere">
            {nowhere === 'solved' ? m.student.number.neverSet : m.student.number.nowhere}
          </Text>
        ) : null}

        {detail.notesEnabled ? (
          <NoteField
            // The draft belongs to one problem: another number starts a fresh editor.
            key={number.id}
            homeworkNumberId={number.id}
            number={number.number}
            serverNote={number.note}
            reaches={noteReaches}
            atLesson={lesson !== undefined}
            onFocus={onNoteFocus}
          />
        ) : null}
      </View>
    </Card>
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

function PlaceRow({ row, icon, testID }: { row: NumberPlaceRow; icon: IconName; testID: string }) {
  return (
    <ListRow
      inset={0}
      left={<Icon name={icon} size={20} color="textMuted" />}
      title={row.text}
      titleLines={3}
      subtitle={row.caption}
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
  statusBlock: { gap: t.space.xs },
  status: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
}));
