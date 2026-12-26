import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import type { LessonBoardItem, LessonItemResult } from '@/api/types';
import { ClearedMark, useClearedMark } from '@/components/cleared-mark';
import { MarkMeaning } from '@/components/mark-footer';
import { RetryWaitLine } from '@/components/retry-wait';
import { LESSON_RESULT_ORDER, lessonResultMeta } from '@/domain/statuses';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { StatusOptionGroup } from '@/ui';

export type ItemResultBarProps = {
  /** The number picked in the grid. */
  item: LessonBoardItem;
  /** Another request of this participant, a save of this result, or the cool-down: no marking now. */
  disabled: boolean;
  /** Seconds until result marks may be saved again (`429` / `503` of the result bucket); 0 when free. */
  waitSeconds: number;
  onResult: (result: LessonItemResult | null) => void;
  /** Whose results these are: the id of the wait line. */
  participantId: string;
  /**
   * The bar stands on the bottom edge of a sheet or a panel and grows upwards; otherwise (right on the page) downwards. The
   * line «Отметка снята» comes on that side, so the buttons do not leave the finger.
   */
  pinned?: boolean;
  /** «Засчитан: … Чтобы переделать — «не решил»» under a yellow mark; off where the foot around the bar says it (`MarkFooter`). */
  meaning?: boolean;
  /** «Решение и ответ» of the number is open over the bar and speaks that line itself. */
  silent?: boolean;
};

/**
 * Width of the bar from which the four options stand in one row with every label on one line («с ошибками»,
 * «with mistakes»): the student's panel of a landscape tablet. The panel of a 1024-pt portrait window is
 * narrower and wraps «с ошибками» in a quarter of it.
 */
const ONE_ROW_MIN_WIDTH = 520;
/** Before the bar is measured: the window from which the student's panel is usually that wide. */
const ONE_ROW_MIN_WINDOW = 1180;

/**
 * «Итог занятия» of the picked number (docs/spec/05-teacher-lessons-plans.md §1.3 "Result toggle"; layout:
 * mockup `T-board`): the lesson-result options with the site's wording, pinned under the student's numbers
 * — the sheet's footer on a phone, the panel's footer on a tablet — so tapping a tile and then a result
 * never needs a scroll. Tapping the active option clears it — a line next to the buttons says so and puts it back. The four
 * options name themselves: the group's title is only its accessible name.
 */
export function ItemResultBar({ item, disabled, waitSeconds, onResult, participantId, pinned = true, meaning = true, silent = false }: ItemResultBarProps) {
  const styles = useStyles();
  const theme = useTheme();
  const window = useWindowDimensions();
  const { dict, m } = useI18n();
  const results = dict.students.lessonResult;
  const numberSign = format(dict.planner.common.numberSign, { n: item.number });
  const [oneRow, setOneRow] = useState(() => theme.tablet && window.width >= ONE_ROW_MIN_WINDOW);
  const { mark, restore } = useClearedMark(item.id, item.result, onResult);

  const cleared = <ClearedMark onRestore={restore} disabled={disabled} testID={`lesson-item-cleared-${item.id}`} />;

  return (
    <View
      style={styles.bar}
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width >= ONE_ROW_MIN_WIDTH;
        if (next !== oneRow) setOneRow(next);
      }}
    >
      {pinned ? cleared : null}
      <StatusOptionGroup
        // The same group serves every number: the number tells its options apart out of context.
        accessibilityLabel={format(m.planner.lessonBoard.resultGroupAria, { number: numberSign })}
        options={LESSON_RESULT_ORDER.map((value) => ({
          value,
          label: results[value],
          accessibilityLabel: format(m.planner.lessonBoard.resultOptionAria, { number: numberSign, result: results[value] }),
          tone: lessonResultMeta[value].tone,
        }))}
        value={item.result}
        onChange={mark}
        // One row where the four labels of the site («с ошибками») fit — the panel of a landscape tablet;
        // a 2 × 2 grid in a phone sheet and in a narrower panel.
        columns={oneRow ? 4 : 2}
        disabled={disabled}
        testID={`lesson-item-result-${item.id}`}
      />
      {pinned ? null : cleared}
      {/* In a foot the room for it is always there, or the marks would leave the finger; on the page it comes under them. */}
      {meaning && (pinned || item.result === 'PARTIAL') ? (
        <MarkMeaning shown={item.result === 'PARTIAL'} redo={results.NOT_SOLVED} silent={silent} testID={`lesson-item-meaning-${item.id}`} />
      ) : null}
      {/* The result bucket locks every mark of the board: the reason stays next to the locked buttons. */}
      <RetryWaitLine seconds={waitSeconds} testID={`lesson-result-wait-${participantId}`} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  bar: { gap: t.space.xs },
}));
