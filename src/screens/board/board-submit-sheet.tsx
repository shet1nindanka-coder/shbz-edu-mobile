// «К какому номеру это решение?» (95-sync-whiteboard A1.4): the server was not sure which number the frame is, or the student chose to
// pick it himself. A tap sends the same frame with the number; closing the sheet keeps the frame on the board. [MOBILE] A bare number says
// nothing to who has solved it: under it stands its statement, the whole of it as in «Мои номера» — a system of equations cut after two lines
// was the tip of a brace (Даша, round 8) —, and what has come of it; those not handed in yet are first.
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, Text } from '@/ui';

import type { HandInRow } from './board-hand-in';
import { BoardNumberRow } from './board-number-row';

/** The finger that has pressed «Сдать» is still there: a row that slides under it must not be the answer. */
const SETTLE_MS = 400;

const useStyles = makeStyles((t) => ({ body: { gap: t.space.sm } }));

export type BoardSubmitSheetProps = {
  /** null — closed. */
  rows: readonly HandInRow[] | null;
  /** The AI has looked for the number: without it nobody tried, and «не получилось определить сам» would not be true. */
  tried: boolean;
  busy: boolean;
  onPick: (itemId: string) => void;
  onClose: () => void;
};

export function BoardSubmitSheet({ rows, tried, busy, onPick, onClose }: BoardSubmitSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.whiteboard.submit;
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
        {tried ? (
          <Hint>
            <Text variant="caption" color="textMuted" testID="board-submit-choose-hint">
              {t.chooseHint}
            </Text>
          </Hint>
        ) : null}
        <View>
          {shown.map((row, index) => {
            const { itemId } = row;
            return (
              <BoardNumberRow
                key={itemId ?? row.number}
                row={row}
                busy={busy && picked === itemId}
                disabled={busy || itemId === null}
                divider={index < shown.length - 1}
                onPress={
                  itemId === null
                    ? undefined
                    : () => {
                        if (Date.now() - openedAt.current < SETTLE_MS) return;
                        setPicked(itemId);
                        onPick(itemId);
                      }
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
