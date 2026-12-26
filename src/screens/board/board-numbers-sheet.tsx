// «Мои номера» [MOBILE]: the numbers of the lesson with their statements, from «⋯» of a student. To be read while he writes the solution
// on the sheet, where only the statements the teacher has put stand; those he still has to solve come first (`ownNumberRows`).
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { BottomSheet } from '@/ui';

import type { HandInRow } from './board-hand-in';
import { BoardNumberRow } from './board-number-row';

export function BoardNumbersSheet({ visible, rows, onClose }: { visible: boolean; rows: readonly HandInRow[]; onClose: () => void }) {
  const { m } = useI18n();
  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel={m.common.actions.close} title={m.board.menu.myNumbers} testID="board-numbers">
      <View>
        {rows.map((row, index) => (
          <BoardNumberRow key={row.number} row={row} divider={index < rows.length - 1} testID={`board-number-${row.number}`} />
        ))}
      </View>
    </BottomSheet>
  );
}
