// A number of the lesson in the lists of a student's whiteboard — «К какому номеру это решение?», «Мои номера»: under «№ 010204» stand its
// statement and what has come of it.
import { format, useI18n } from '@/i18n';
import { ListRow, Spinner, Text } from '@/ui';

import type { HandInRow } from './board-hand-in';
import { BoardStatement } from './board-statement';

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export type BoardNumberRowProps = {
  row: HandInRow;
  /** Lines of the statement; the whole of it without. */
  lines?: number;
  busy?: boolean;
  disabled?: boolean;
  /** Left out — the row is there to be read. */
  onPress?: () => void;
  divider: boolean;
  testID: string;
};

export function BoardNumberRow({ row, lines, busy = false, disabled = false, onPress, divider, testID }: BoardNumberRowProps) {
  const { dict, m } = useI18n();
  const { results, verdicts } = dict.student.lessonView;
  const { extra } = dict.whiteboard.submit;
  const number = format(dict.common.numberSign, { n: row.number });
  const state = row.why ? m.board.submit.row[row.why] : row.note === 'teacher' ? lowerFirst(verdicts.UNCERTAIN) : row.note === 'redo' ? lowerFirst(results.NOT_SOLVED) : null;
  const statement = row.condition?.trim() ?? '';
  return (
    <ListRow
      title={number}
      accessibilityLabel={[number, row.isExtra ? extra : null, state, statement || null].filter(Boolean).join(', ')}
      meta={row.isExtra ? extra : undefined}
      right={busy ? <Spinner size={20} /> : undefined}
      disabled={disabled}
      divider={divider}
      inset={0}
      onPress={onPress}
      subtitleNode={
        statement || state ? (
          <BoardStatement value={statement} lines={lines}>
            {state ? (
              <Text variant="small" color="textMuted">
                {state}
              </Text>
            ) : null}
          </BoardStatement>
        ) : null
      }
      testID={testID}
    />
  );
}
