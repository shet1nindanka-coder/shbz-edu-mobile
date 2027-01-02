// Two still pictures of the whiteboard for `/dev-ui?open=board-sheets` and `?open=board-notes` (docs/spec/101-sync-contract.md §13): thirty sheets and every
// state of the notes are not to be met in the demo school, and the board itself never stands still. Developer pages: their names are data, not texts of the app.
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { whiteboardPagesFor } from '@/domain/whiteboard';
import { sheetNames, type SheetOwner } from '@/domain/whiteboard-owners';
import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';

import { boardLayout, boardNotes } from './board-logic';
import { BoardNotes } from './board-notes';
import { BOARD_DESK } from './board-palette';
import { BoardSheetsSheet } from './board-sheets-sheet';
import type { BoardSheets } from './use-board-sheets';

const CLASS = [
  'Александра М.', 'Артём К.', 'Варвара С.', 'Вера Г.', 'Даша Б.', 'Егор Л.', 'Захар М.', 'Илья С.', 'Кирилл З.', 'Константин Р.', 'Лев Б.', 'Мария В.', 'Никита О.',
  'Полина За.', 'Полина Зу.', 'Роман П.', 'Савелий Н.', 'Саша К.', 'Софья О.', 'Тимур Н.', 'Ульяна Ф.', 'Фёдор Д.', 'Юлия Т.', 'Яна Е.', 'Ярослав Ч.',
];
const pupils: SheetOwner[] = CLASS.map((name, index) => ({ id: `pupil-${index}`, name }));
/** The shared sheet, one for each of them, two a pupil has added and two of the teacher's. */
const OWNERS = [null, ...pupils, pupils[13], pupils[0], null, null];
const person = (index: number, page: number | null) => ({ userId: pupils[index].id, name: pupils[index].name, role: 'student' as const, self: false, page });
const THERE = [...[1, 2, 3, 4, 5].map((index) => person(index, 0)), person(0, 1), person(9, 10), person(13, 14), person(14, 14), person(20, 27), person(21, null)];
const nothing = () => undefined;

function useSample(patch: Partial<BoardSheets>): BoardSheets {
  const { dict } = useI18n();
  return {
    names: sheetNames(OWNERS, OWNERS.length, dict.whiteboard.sheets.common),
    page: 14,
    pageCount: OWNERS.length,
    foreign: false,
    mine: null,
    onMine: false,
    teacher: null,
    follows: false,
    limit: whiteboardPagesFor('leader', OWNERS),
    canAdd: true,
    adding: false,
    people: THERE,
    go: nothing,
    goMine: nothing,
    toggleTeacher: nothing,
    add: nothing,
    call: nothing,
    ...patch,
  };
}

const useStyles = makeStyles((t) => ({
  desk: { flex: 1, backgroundColor: t.dark ? BOARD_DESK.dark : BOARD_DESK.light, alignItems: 'center', justifyContent: 'flex-end', gap: t.space.lg, paddingHorizontal: t.space.xs },
}));

/** `?open=board-sheets`: a lesson of twenty-five, as its teacher sees it. */
export function BoardSheetsGallery() {
  const styles = useStyles();
  const sheets = useSample({});
  const [visible, setVisible] = useState(true);
  return (
    <View style={styles.desk}>
      <BoardSheetsSheet visible={visible} onClose={() => setVisible(false)} sheets={sheets} calls />
    </View>
  );
}

/** What a student meets, from the rarest and the widest to the shortest. */
const STATES: readonly Partial<BoardSheets>[] = [
  { foreign: true, mine: 14, teacher: { page: 1, here: false } },
  { foreign: true, mine: 14, teacher: { page: 14, here: true } },
  { foreign: true },
  { mine: 14, teacher: { page: 28, here: false } },
  { mine: 14, teacher: { page: 0, here: true } },
  { names: null, teacher: { page: 2, here: false } },
  { names: null, teacher: { page: 0, here: true } },
];

function Sample({ patch }: { patch: Partial<BoardSheets> }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const available = width - 2 * theme.space.xs;
  const sheets = useSample(patch);
  const shown = boardNotes({ available, compact: boardLayout(width, theme.tablet).compact, sheets, teacher: sheets.teacher });
  return shown ? <BoardNotes shown={shown} sheets={sheets} maxWidth={available} /> : null;
}

/** `?open=board-notes`. */
export function BoardNotesGallery() {
  const styles = useStyles();
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.desk, { paddingBottom: bottom + 24 }]}>
      {STATES.map((patch, index) => (
        <Sample key={index} patch={patch} />
      ))}
    </View>
  );
}
