import { NumberStatusMark } from '@/components/numbers';
import { View } from 'react-native';

import type { StudentNumberDetailResponse } from '@/api/types';
import { MathContent } from '@/components/math';
import { homeworkStatusLabel } from '@/domain/statuses';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Card, Icon, ListRow, Text } from '@/ui';

import { NoteField } from './note-field';

export type NumberCardProps = {
  detail: StudentNumberDetailResponse;
  /** The note field got the focus. */
  onNoteFocus?: () => void;
  /** «Условие — в PDF заданий темы» was pressed: open the topic's tasks file. */
  onOpenTasks?: () => void;
};

/**
 * The card of one problem (site: `StudentSingleNumberCard`, 02 S3): the number with the mark of the
 * student's own traffic-light status (read-only — it is set by the AI check or the teacher; a label only
 * for «не решено»), the statement, and the personal note. No status picker, no answer, no deadline.
 * A number with no statement points to its topic's tasks PDF instead, when the topic has one (93 §2.6).
 */
export function NumberCard({ detail, onNoteFocus, onOpenTasks }: NumberCardProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const t = dict.student.numberCard;
  const { number } = detail;
  const hasCondition = Boolean(number.conditionLatex && number.conditionLatex.trim());

  return (
    <Card testID="number-card">
      <View style={styles.body}>
        <View style={styles.statusBlock}>
          <View style={styles.titleRow}>
            <Text
              variant="sectionTitle"
              tabular
              accessibilityRole="header"
              accessibilityLabel={`${format(dict.topics.widgets.numberLabel, { number: number.number })}, ${homeworkStatusLabel(number.status, dict)}`}
              style={styles.title}
              testID="number-card-title"
            >
              {number.number}
            </Text>
            <NumberStatusMark status={number.status} />
          </View>
          <Hint>
            <Text variant="hint">{t.statusHint}</Text>
          </Hint>
        </View>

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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  title: { flex: 1, minWidth: 0 },
}));
