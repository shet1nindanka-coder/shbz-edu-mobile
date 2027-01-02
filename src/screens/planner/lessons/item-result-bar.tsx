import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import type { LessonBoardItem, LessonItemResult } from '@/api/types';
import { ClearedMark, useClearedMark } from '@/components/cleared-mark';
import type { LessonResultNames } from '@/components/lessons';
import { MarkMeaning } from '@/components/mark-footer';
import { RetryWaitLine } from '@/components/retry-wait';
import { LESSON_RESULT_ORDER, lessonResultMeta } from '@/domain/statuses';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { StatusOptionGroup, Text, TextButton, useStatusAnnouncement } from '@/ui';

export type ItemResultBarProps = {
  /** The number picked in the grid. */
  item: LessonBoardItem;
  /** The four marks in the student's gender (`useResultNames`). */
  names: LessonResultNames;
  /** Another request of this participant, or the cool-down: no marking now. */
  disabled: boolean;
  /** A mark of this number is on its way: the buttons take the next press all the same; «Снимаем…», not yet «Отметка снята». */
  saving: boolean;
  /** Seconds until result marks may be saved again (`429` / `503` of the result bucket); 0 when free. */
  waitSeconds: number;
  onResult: (result: LessonItemResult | null) => void;
  /** Whose results these are: the id of the wait line. */
  participantId: string;
  /**
   * The bar stands on the bottom edge of a sheet or a panel and grows upwards; otherwise (right on the page) downwards. The
   * lines that come and go — what «с ошибками» means, «Отметка снята», «Отметка не сохранилась» — are on that side, so the buttons do not leave the finger.
   */
  pinned?: boolean;
  /** «Засчитан: … Чтобы переделать — «не решил»» under a yellow mark; off where the foot around the bar says it (`MarkFooter`). */
  meaning?: boolean;
  /** «Решение и ответ» of the number is open over the bar and speaks its lines itself. */
  silent?: boolean;
  /**
   * The last mark of this number did not reach the server: it is not lit any more. Said over the marks, where the finger is, with the way
   * to send the same mark once more; at the end of the scrolled card above nobody saw it.
   */
  lost?: { text: string; onRetry: () => void } | null;
};

/**
 * Width of the bar from which the four options stand in one row with every label on one line («с ошибками»,
 * «with mistakes»): the student's panel of a landscape tablet, 508 wide in a window of 1180. The panel of a 1024-pt portrait window is
 * narrower and wraps «с ошибками» in a quarter of it.
 */
const ONE_ROW_MIN_WIDTH = 480;
/** Before the bar is measured: the window from which the student's panel is that wide. */
const ONE_ROW_MIN_WINDOW = 1124;

/**
 * «Итог занятия» of the picked number (docs/spec/05-teacher-lessons-plans.md §1.3 "Result toggle"; layout:
 * mockup `T-board`): the lesson-result options with the site's wording, pinned under the student's numbers
 * — the sheet's footer on a phone, the panel's footer on a tablet — so tapping a tile and then a result
 * never needs a scroll. Tapping the active option clears it — a line next to the buttons says so and puts it back. The four
 * options name themselves: the group's title is only its accessible name.
 */
export function ItemResultBar({ item, names, disabled, saving, waitSeconds, onResult, participantId, pinned = true, meaning = true, silent = false, lost = null }: ItemResultBarProps) {
  const styles = useStyles();
  const theme = useTheme();
  const window = useWindowDimensions();
  const { dict, m } = useI18n();
  const numberSign = format(dict.planner.common.numberSign, { n: item.number });
  const [oneRow, setOneRow] = useState(() => theme.tablet && window.width >= ONE_ROW_MIN_WINDOW);
  const { mark, restore } = useClearedMark(item.id, item.result, onResult);

  const cleared = <ClearedMark onRestore={restore} pending={saving} disabled={disabled} testID={`lesson-item-cleared-${item.id}`} />;
  // It appears without moving focus: spoken on both platforms (an Android `alert` role alone is silent), the web reads the alert.
  useStatusAnnouncement(lost?.text, !silent);
  const lostLine = lost ? (
    <View style={styles.lost}>
      <Text variant="smallStrong" color="redText" accessibilityRole="alert" style={styles.lostText} testID={`lesson-item-error-${item.id}`}>
        {lost.text}
      </Text>
      <TextButton
        label={m.common.actions.retry}
        accessibilityLabel={`${m.common.actions.retry}, ${numberSign}`}
        disabled={disabled}
        onPress={lost.onRetry}
        testID={`lesson-item-retry-${item.id}`}
      />
    </View>
  ) : null;
  // Drawn only while the number is «с ошибками»: the room that was kept for it cut the statement above off.
  const meaningLine = meaning ? (
    <MarkMeaning shown={item.result === 'PARTIAL'} redo={names.NOT_SOLVED} silent={silent} testID={`lesson-item-meaning-${item.id}`} />
  ) : null;

  return (
    <View
      style={styles.bar}
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width >= ONE_ROW_MIN_WIDTH;
        if (next !== oneRow) setOneRow(next);
      }}
    >
      {pinned ? meaningLine : null}
      {pinned ? cleared : null}
      {pinned ? lostLine : null}
      <StatusOptionGroup
        // The bar stays when another number is picked, its buttons do not: for 400 ms after a press one is deaf to the second tap of a double tap, and the same
        // mark for the next number was lost without a word.
        key={item.id}
        // The same group serves every number: the number tells its options apart out of context.
        accessibilityLabel={format(m.planner.lessonBoard.resultGroupAria, { number: numberSign })}
        options={LESSON_RESULT_ORDER.map((value) => ({
          value,
          label: names[value],
          accessibilityLabel: format(m.planner.lessonBoard.resultOptionAria, { number: numberSign, result: names[value] }),
          tone: lessonResultMeta[value].tone,
        }))}
        value={item.result}
        onChange={mark}
        // One row where the four labels of the site («с ошибками») fit — the panel of a landscape tablet;
        // a 2 × 2 grid in a phone sheet and in a narrower panel.
        columns={oneRow ? 4 : 2}
        disabled={disabled}
        busy={saving}
        testID={`lesson-item-result-${item.id}`}
      />
      {pinned ? null : lostLine}
      {pinned ? null : cleared}
      {pinned ? null : meaningLine}
      {/* The result bucket locks every mark of the board: the reason stays next to the locked buttons. */}
      <RetryWaitLine seconds={waitSeconds} testID={`lesson-result-wait-${participantId}`} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  bar: { gap: t.space.xs },
  // One line on a phone; the server's own words may take more, and the link stays beside them.
  lost: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.sizes.control.xs },
  lostText: { flexShrink: 1 },
}));
