// The list of sheets of a lesson with several students, in the place of «2 / 5» (docs/spec/101-sync-contract.md §4.2): whose sheet it is and who is there now.
// From below on a phone, under its button on a tablet. The list scrolls, what can be done with it never does: «Новый лист» and the two calls of a leader are in
// sight at a lesson of thirty.
import { View } from 'react-native';

import { SheetActionRow, SheetActionSeparator } from '@/components/action-sheet';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, PressableScale, Text } from '@/ui';

import { BoardRound } from './board-round';
import { BoardSheetName } from './board-sheet-name';
import type { BoardSheets } from './use-board-sheets';

/** As a row of every «⋯». */
const ROW_HEIGHT = 48;
/** Rounds in a row; the rest as a number. */
const MAX_ROUNDS = 3;
/** So many rows stand over the open one: it is in sight in the lowest window. */
const ROWS_ABOVE = 1;

const useStyles = makeStyles((t) => ({
  row: {
    minHeight: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.md,
    paddingHorizontal: t.space.md,
    marginHorizontal: -t.space.md,
    borderRadius: t.radii.md,
  },
  // Not `rowSelected`: on the glass of a sheet that one is not seen.
  open: { backgroundColor: t.colors.segBg },
  pressed: { backgroundColor: t.colors.softBg },
  // As wide as an icon: the names stand under each other with what can be done below.
  number: { minWidth: t.sizes.icon.md },
  name: { flex: 1, minWidth: 0, flexDirection: 'row' },
  rounds: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
}));

export type BoardSheetsSheetProps = {
  visible: boolean;
  onClose: () => void;
  sheets: BoardSheets;
  /** A leader may call the students, while the board is open. */
  calls: boolean;
};

export function BoardSheetsSheet({ visible, onClose, sheets, calls }: BoardSheetsSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.whiteboard;
  const { names, page, people } = sheets;
  const total = sheets.pageCount;
  const run = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <BottomSheet
      visible={visible && names !== null}
      onClose={onClose}
      closeLabel={m.common.actions.close}
      title={t.sheets.title}
      place="topRight"
      scrollStart={Math.max(0, page - ROWS_ABOVE) * ROW_HEIGHT}
      testID="board-sheet-list"
      footer={
        <View>
          <SheetActionRow
            label={t.actions.addPage}
            icon="plus"
            disabled={!sheets.canAdd}
            reason={total >= sheets.limit ? format(t.actions.pagesLimit, { n: sheets.limit }) : undefined}
            onPress={run(() => sheets.add('list'))}
            testID="board-add-page"
          />
          {calls ? (
            <>
              <SheetActionSeparator />
              <SheetActionRow label={t.sheets.callToMe} icon="eye" onPress={run(() => sheets.call('teacher'))} testID="board-call-me" />
              <SheetActionRow label={t.sheets.callToOwn} icon="pen" onPress={run(() => sheets.call('own'))} testID="board-call-own" />
            </>
          ) : null}
        </View>
      }
    >
      <View>
        {names?.map((name, index) => {
          const here = people.filter((person) => person.page === index);
          const label = format(t.sheets.pageLabel, { n: index + 1, total, name });
          return (
            <PressableScale
              key={index}
              accessibilityRole="button"
              // A name that is cut short ends in a dot of its own.
              accessibilityLabel={here.length > 0 ? `${label.replace(/\.$/, '')}. ${format(t.sheets.here, { names: here.map((person) => person.name).join(', ') })}` : label}
              accessibilityState={{ selected: index === page }}
              onPress={run(() => sheets.go(index))}
              scaleTo={1}
              style={[styles.row, index === page ? styles.open : null]}
              pressedStyle={styles.pressed}
              testID={`board-sheet-${index + 1}`}
            >
              <Text variant="caption" color="textMuted" tabular style={styles.number}>
                {index + 1}
              </Text>
              <View style={styles.name}>
                <BoardSheetName name={name} variant="bodyStrong" />
              </View>
              {here.length > 0 ? (
                <View style={styles.rounds}>
                  {here.slice(0, MAX_ROUNDS).map((person) => (
                    <BoardRound key={person.userId} userId={person.userId} name={person.name} />
                  ))}
                  {here.length > MAX_ROUNDS ? (
                    <Text variant="captionStrong" color="textMuted" tabular>
                      {`+${here.length - MAX_ROUNDS}`}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </PressableScale>
          );
        })}
      </View>
    </BottomSheet>
  );
}
