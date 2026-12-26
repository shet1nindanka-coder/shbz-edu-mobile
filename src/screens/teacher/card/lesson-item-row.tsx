import { useWindowDimensions, View } from 'react-native';

import type { LessonItemResult } from '@/api/types';
import { ClearedMark, useClearedMark } from '@/components/cleared-mark';
import type { LessonResultNames } from '@/components/lessons';
import { LESSON_RESULT_ORDER, lessonResultMeta } from '@/domain/statuses';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Badge, IconButton, StatusOptionGroup, Text, useStatusAnnouncement, widthForText } from '@/ui';

import type { LessonItem } from './lessons-logic';

/** The least window of a tablet whose detail panel holds the four marks in one row: «с ошибками» broke in an upright iPad. */
const MARKS_IN_ROW_MIN_WINDOW = 1000;

export type LessonItemRowProps = {
  item: LessonItem;
  /** The four marks in the gender of the student, as on the page of the lesson (`useResultNames`). */
  names: LessonResultNames;
  /** The lesson has a set save or a retry in flight, or set saves are cooling down: editing is paused. */
  busy: boolean;
  /** The result of this item is being saved. */
  saving: boolean;
  /** The mark that was not saved (null — it was to be taken off); undefined — nothing is lost. */
  lost: string | null | undefined;
  /** Result marks are cooling down after a rate-limit refusal. */
  resultsBlocked: boolean;
  /** Hairline under the row. */
  divider: boolean;
  /** The result marks are shown: not for a lesson that has not started while the item has no result (93 §2.13.3). */
  showResult: boolean;
  onResult: (result: LessonItemResult | null) => void;
  onRemove: () => void;
};

/**
 * One problem of the student's set in a lesson (docs/spec/04-teacher-students.md S6 "row"): the number,
 * "remove from the set", and the "how did it go" marks under them — four worded options do not fit next
 * to a number on a phone; none before the lesson has started (the server would refuse them). The number's
 * topic is spoken with it, not shown: the row is its number, and an extra one says «дополнительный» itself (98 §3.7). A mark that was
 * not saved is said beside the number, as in the homework review: nothing moves.
 */
export function LessonItemRow({ item, names, busy, saving, lost, resultsBlocked, divider, showResult, onResult, onRemove }: LessonItemRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const window = useWindowDimensions();
  const { dict, m } = useI18n();
  const t = dict.students.lessons;
  const numberSign = format(t.number, { n: item.number });
  const { mark, restore } = useClearedMark(item.id, item.result, onResult);
  const notSaved = lost === undefined ? null : lost === null ? m.teacher.review.markNotRemoved : m.teacher.review.markNotSaved;
  useStatusAnnouncement(notSaved ? `${numberSign}: ${notSaved}` : null);
  return (
    <View style={[styles.row, divider ? styles.divider : null]} testID={`lesson-item-${item.id}`}>
      <View style={styles.head}>
        <View style={styles.titles}>
          <Text variant="bodyBold" tabular accessibilityLabel={[numberSign, notSaved, item.topicTitle].filter(Boolean).join('. ')}>
            {item.number}
          </Text>
          {item.isExtra ? <Badge label={dict.planner.lessonBoard.extraChip} /> : null}
          {notSaved ? (
            <Text variant="small" color="redText" style={styles.notSaved} testID={`lesson-item-lost-${item.id}`}>
              {notSaved}
            </Text>
          ) : null}
        </View>
        <IconButton
          icon="trash"
          variant="ghost"
          tint={theme.colors.textMuted}
          iconSize={theme.sizes.icon.md}
          accessibilityLabel={format(t.removeAria, { n: item.number })}
          disabled={busy}
          onPress={onRemove}
          testID={`lesson-item-remove-${item.id}`}
        />
      </View>
      {showResult ? (
        <StatusOptionGroup
          // Every row has the same group and options: the number tells them apart out of context (as on the
          // lesson board).
          accessibilityLabel={format(m.planner.lessonBoard.resultGroupAria, { number: numberSign })}
          options={LESSON_RESULT_ORDER.map((value) => ({
            value,
            label: names[value],
            accessibilityLabel: format(m.planner.lessonBoard.resultOptionAria, { number: numberSign, result: names[value] }),
            tone: lessonResultMeta[value].tone,
          }))}
          value={item.result}
          onChange={mark}
          columns={theme.tablet && window.width >= widthForText(MARKS_IN_ROW_MIN_WINDOW, window.fontScale) ? 4 : 2}
          size="md"
          disabled={busy || saving || resultsBlocked}
          testID={`lesson-item-result-${item.id}`}
        />
      ) : null}
      {/* Under the buttons: a line over them would push them from under the finger. */}
      <ClearedMark onRestore={restore} pending={saving} disabled={busy || resultsBlocked} testID={`lesson-item-cleared-${item.id}`} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { gap: t.space.xs, paddingVertical: t.space.md },
  divider: { borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  titles: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  notSaved: { flexShrink: 1 },
}));
