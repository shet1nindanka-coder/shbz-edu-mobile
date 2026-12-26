import { View } from 'react-native';

import type { StudentNumberDetailResponse } from '@/api/types';
import { MathContent } from '@/components/math';
import { NumberStatusMark, statusLabel } from '@/components/numbers';
import { homeworkStatusLabel } from '@/domain/statuses';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Card, Icon, ListRow, Text } from '@/ui';

import { NoteField } from './note-field';

export type NumberCardProps = {
  detail: StudentNumberDetailResponse;
  /** The note field got the focus. */
  onNoteFocus?: () => void;
  /** «Условие — в PDF заданий темы» was pressed: open the topic's tasks file. */
  onOpenTasks?: () => void;
  /** The unfinished homework an unsolved number waits in: where its solution is handed in. */
  homework?: { text: string; deadline: string; tone: 'attention' | 'warning' | 'muted'; onOpen: () => void };
};

/**
 * The card of one problem (site: `StudentSingleNumberCard`, 02 S3): the student's own traffic-light status
 * (read-only — it is set by the AI check or the teacher), the statement, and the personal note. The number is the title
 * of the page and is not said again (98 §3.1; the site's `showNumberHeading={false}`), so a mark has its word beside it
 * and an unmarked problem begins with its statement. No status picker, no answer, no deadline. Under «с ошибками» stands what
 * it means, with the hints off too: the check says «Верно», and the number is still yellow (99 R16, §7.8).
 * A number with no statement points to its topic's tasks PDF instead, when the topic has one (93 §2.6). Nothing is handed in
 * here, so an unsolved number that stands in a homework leads to it.
 */
export function NumberCard({ detail, onNoteFocus, onOpenTasks, homework }: NumberCardProps) {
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
            {status === 'YELLOW' ? (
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

        {homework ? (
          <ListRow
            inset={0}
            left={<Icon name="notebookPen" size={20} color="textMuted" />}
            title={homework.text}
            titleLines={3}
            subtitle={homework.deadline}
            subtitleTone={homework.tone}
            chevron
            divider={false}
            onPress={homework.onOpen}
            testID="number-homework"
          />
        ) : null}

        {detail.notesEnabled ? (
          <NoteField
            // The draft belongs to one problem: another number starts a fresh editor.
            key={number.id}
            homeworkNumberId={number.id}
            number={number.number}
            serverNote={number.note}
            onFocus={onNoteFocus}
          />
        ) : null}
      </View>
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  statusBlock: { gap: t.space.xs },
  status: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
}));
