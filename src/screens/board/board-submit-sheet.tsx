// «К какому номеру это решение?» (95-sync-whiteboard A1.4): the server was not sure which number the frame is, or the student chose to
// pick it himself. A tap sends the same frame with the number; closing the sheet keeps the frame on the board. [MOBILE] A bare number says
// nothing to who has solved it: under it stands its statement and what has come of it, those not handed in yet are first.
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, ListRow, Spinner, Text } from '@/ui';

import type { HandInRow } from './board-hand-in';
import { BoardStatement } from './board-statement';

/** The finger that has pressed «Сдать» is still there: a row that slides under it must not be the answer. */
const SETTLE_MS = 400;
const STATEMENT_LINES = 2;

const useStyles = makeStyles((t) => ({ body: { gap: t.space.sm } }));

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

export type BoardSubmitSheetProps = {
  /** null — closed. */
  rows: readonly HandInRow[] | null;
  busy: boolean;
  onPick: (itemId: string) => void;
  onClose: () => void;
};

export function BoardSubmitSheet({ rows, busy, onPick, onClose }: BoardSubmitSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.whiteboard.submit;
  const { results, verdicts } = dict.student.lessonView;
  const [picked, setPicked] = useState<string | null>(null);
  // The rows stay while the sheet leaves the screen.
  const [shown, setShown] = useState<readonly HandInRow[]>([]);
  const visible = rows !== null;
  if (rows && !sameRows(rows, shown)) setShown(rows);
  const openedAt = useRef(0);
  useEffect(() => {
    if (visible) openedAt.current = Date.now();
  }, [visible]);

  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel={m.common.actions.close} title={t.chooseTitle} scroll>
      <View style={styles.body}>
        <Hint>
          <Text variant="caption" color="textMuted">
            {t.chooseHint}
          </Text>
        </Hint>
        <View>
          {shown.map((row, index) => {
            const { itemId, isExtra, condition, note, why } = row;
            const number = format(dict.common.numberSign, { n: row.number });
            const state = why ? m.board.submit.row[why] : note === 'teacher' ? lowerFirst(verdicts.UNCERTAIN) : note === 'redo' ? lowerFirst(results.NOT_SOLVED) : null;
            const statement = condition?.trim() ?? '';
            return (
              <ListRow
                key={itemId ?? row.number}
                title={number}
                accessibilityLabel={[number, isExtra ? t.extra : null, state, statement || null].filter(Boolean).join(', ')}
                meta={isExtra ? t.extra : undefined}
                right={busy && picked === itemId ? <Spinner size={20} /> : undefined}
                disabled={busy || itemId === null}
                divider={index < shown.length - 1}
                inset={0}
                onPress={
                  itemId === null
                    ? undefined
                    : () => {
                        if (Date.now() - openedAt.current < SETTLE_MS) return;
                        setPicked(itemId);
                        onPick(itemId);
                      }
                }
                subtitleNode={
                  statement || state ? (
                    <BoardStatement value={statement} lines={STATEMENT_LINES}>
                      {state ? (
                        <Text variant="small" color="textMuted">
                          {state}
                        </Text>
                      ) : null}
                    </BoardStatement>
                  ) : null
                }
                testID={`board-submit-number-${row.number}`}
              />
            );
          })}
        </View>
      </View>
    </BottomSheet>
  );
}

const sameRows = (a: readonly HandInRow[], b: readonly HandInRow[]) =>
  a.length === b.length && a.every((row, index) => row.itemId === b[index].itemId && row.number === b[index].number && row.note === b[index].note && row.why === b[index].why && row.condition === b[index].condition);
