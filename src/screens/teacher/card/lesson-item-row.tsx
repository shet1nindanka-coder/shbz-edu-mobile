import { useWindowDimensions, View } from 'react-native';

import type { LessonItemResult } from '@/api/types';
import { ClearedMark, useClearedMark } from '@/components/cleared-mark';
import type { LessonResultNames } from '@/components/lessons';
import { LESSON_RESULT_ORDER, lessonResultMeta } from '@/domain/statuses';
import { format, useI18n } from '@/i18n';
import { WIDE_TABLET_MIN_WIDTH, makeStyles, useTheme } from '@/theme';
import { Badge, Icon, IconButton, PressableScale, StatusOptionGroup, Text, useStatusAnnouncement, widthForText } from '@/ui';

import type { LessonItem } from './lessons-logic';

/** The least window of a tablet whose detail panel holds the four marks in one row: «с ошибками» broke in an upright iPad. */
const MARKS_IN_ROW_MIN_WINDOW = WIDE_TABLET_MIN_WIDTH;

export type LessonItemRowProps = {
  item: LessonItem;
  /** The four marks in the gender of the student, as on the page of the lesson (`useResultNames`). */
  names: LessonResultNames;
  /** The lesson has a set save or a retry in flight, or set saves are cooling down: editing is paused. */
  busy: boolean;
  /** The result of this item is being saved: the marks take the next press all the same. */
  saving: boolean;
  /** The mark that was not saved (null — it was to be taken off); undefined — nothing is lost. */
  lost: string | null | undefined;
  /** Result marks are cooling down after a rate-limit refusal. */
  resultsBlocked: boolean;
  /** Hairline under the row. */
  divider: boolean;
  /** The result marks are shown: not for a lesson that has not started while the item has no result (93 §2.13.3). */
  showResult: boolean;
  /** The line of the number was pressed: his solution on the page of the lesson. */
  onOpen: () => void;
  onResult: (result: LessonItemResult | null) => void;
  onRemove: () => void;
};

/**
 * One problem of the student's set in a lesson (docs/spec/04-teacher-students.md S6 "row"): the number,
 * "remove from the set", and the "how did it go" marks under them — four worded options do not fit next
 * to a number on a phone; none before the lesson has started (the server would refuse them). The number's
 * topic is spoken with it, not shown: the row is its number, and an extra one says «дополнительный» itself (98 §3.7). A mark that was
 * not saved is said beside the number, as in the homework review: nothing moves. The line of the number opens the lesson on it.
 */
export function LessonItemRow({ item, names, busy, saving, lost, resultsBlocked, divider, showResult, onOpen, onResult, onRemove }: LessonItemRowProps) {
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
        {/* As a number of «ДЗ»: the chevron says that the line opens something — the statement and the solution its mark is set by. */}
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={[format(m.teacher.review.openNumberOf, { n: item.number }), notSaved, item.topicTitle, item.isExtra ? dict.planner.lessonBoard.extraChip : null].filter(Boolean).join('. ')}
          scaleTo={1}
          onPress={onOpen}
          pressedStyle={styles.pressed}
          testID={`lesson-item-open-${item.id}`}
          style={styles.titles}
        >
          <Text variant="bodyBold" tabular>
            {item.number}
          </Text>
          {item.isExtra ? <Badge label={dict.planner.lessonBoard.extraChip} /> : null}
          {notSaved ? (
            <Text variant="small" color="redText" style={styles.notSaved} testID={`lesson-item-lost-${item.id}`}>
              {notSaved}
            </Text>
          ) : null}
          <View style={styles.space} />
          <Icon name="chevronRight" size={theme.sizes.icon.sm} color="textMuted" />
        </PressableScale>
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
          disabled={busy || resultsBlocked}
          busy={saving}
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
  titles: { flex: 1, minWidth: 0, minHeight: t.sizes.minTouch, flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  space: { flex: 1 },
  pressed: { opacity: 0.6 },
  notSaved: { flexShrink: 1 },
}));
