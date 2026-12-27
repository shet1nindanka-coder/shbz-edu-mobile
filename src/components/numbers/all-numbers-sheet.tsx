import { View } from 'react-native';

import { groupByStatus, shortNumber, tilePrefixLength, type FocusNumber, type StatusKey } from '@/domain/number-focus';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, Icon, NumberTile, STATUS_ICONS, Text, markNoEnter } from '@/ui';

import { statusGroupTitle } from './status-labels';
import { useNumberTile } from './use-number-tile';

export type AllNumbersSheetProps = {
  visible: boolean;
  onClose: () => void;
  numbers: readonly FocusNumber[];
  /** The numbers whose last solution waits for the teacher: outlined. */
  waitingIds?: ReadonlySet<string>;
  /** The number whose card is shown now. */
  selectedId?: string | null;
  /** A tile was pressed: the owner selects that number and closes the sheet. */
  onSelect: (id: string) => void;
  /** The sheet's title; default «Все номера». The numbers of one topic are titled with the topic. */
  title?: string;
  /** One muted line over the groups: what these numbers are for the one who looks. */
  note?: string;
  /**
   * Unmarked numbers that are not «не отмечено» like the others (nobody has given them yet): a group of their own at the very end, headed
   * «{title} · {n}». A number with a mark stays with its mark. The unmarked ones left among the others are what he was given, and their
   * group says so: «Заданы · 2», not «Не отмечено». Without `apart` nobody has told them from the rest.
   */
  apart?: { title: string; ids: ReadonlySet<string> };
  testID?: string;
};

/**
 * «Все номера» (docs/design/glass-over-paper.md §7, principle 5): every number of a set in one sheet,
 * grouped by status — «не решено», the unmarked, «с ошибками», «решено». When more than twelve numbers share a
 * prefix the tiles show the last three digits and the line under the title says what they begin with (`tilePrefixLength`). Whole
 * numbers need no line: «204–211» was read as «everything from 204 to 211».
 */
export function AllNumbersSheet({ visible, onClose, numbers, waitingIds, selectedId, onSelect, title, note, apart, testID }: AllNumbersSheetProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();
  const statuses = m.common.statuses;
  const prefix = tilePrefixLength(numbers);
  const tileOf = useNumberTile(waitingIds);
  const isApart = (entry: FocusNumber) => entry.status === null && apart?.ids.has(entry.id) === true;
  const others = numbers.filter(isApart);
  const groups: { key: string; status: StatusKey; title: string; numbers: readonly FocusNumber[] }[] = groupByStatus(
    others.length > 0 ? numbers.filter((entry) => !isApart(entry)) : numbers,
  ).map((group) => ({
    ...group,
    key: group.status,
    title:
      apart && group.status === 'none'
        ? format(statuses.groupCount, { label: statuses.none.set, n: group.numbers.length })
        : statusGroupTitle(group.status, group.numbers.length, statuses),
  }));
  if (apart && others.length > 0) {
    groups.push({ key: 'apart', status: 'none', title: format(statuses.groupCount, { label: apart.title, n: others.length }), numbers: others });
  }
  const toneColor = (status: StatusKey) => (status === 'none' ? theme.colors.label : theme.status[status].text);

  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel={m.common.actions.close} title={title ?? m.common.numbers.all} testID={testID}>
      <View style={styles.body}>
        {note ? (
          <Text variant="small" color="textMuted" testID={testID ? `${testID}-note` : undefined}>
            {note}
          </Text>
        ) : null}
        {prefix > 0 ? (
          <Text variant="small" color="textMuted" tabular testID={testID ? `${testID}-prefix` : undefined}>
            {format(m.common.numbers.prefix, { prefix: numbers[0]?.number.slice(0, prefix) ?? '' })}
          </Text>
        ) : null}
        {groups.map((group) => (
          <View key={group.key} style={styles.group} testID={testID ? `${testID}-group-${group.key}` : undefined}>
            <View style={styles.groupHead}>
              {group.status === 'none' ? null : <Icon name={STATUS_ICONS[group.status]} size={theme.sizes.icon.sm} tint={toneColor(group.status)} />}
              <Text variant="smallBold" accessibilityRole="header" style={{ color: toneColor(group.status) }}>
                {group.title}
              </Text>
            </View>
            <View style={styles.grid}>
              {group.numbers.map((entry) => (
                <NumberTile
                  key={entry.id}
                  label={shortNumber(entry.number, prefix)}
                  {...tileOf(entry)}
                  current={entry.id === selectedId}
                  icon={false}
                  onPress={() => onSelect(entry.id)}
                  testID={testID ? `${testID}-${entry.number}` : undefined}
                  style={prefix > 0 ? styles.cellShort : styles.cellWide}
                />
              ))}
            </View>
          </View>
        ))}
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.lg, paddingBottom: t.space.sm },
  group: { gap: t.space.sm },
  groupHead: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  // Three-digit tails: 44-wide cells, seven to a phone row. Whole numbers need a wider cell.
  cellShort: { width: t.sizes.tile, paddingHorizontal: 0 },
  cellWide: { minWidth: 72 + t.space.sm },
}));

// A sheet lives in its own window: the page entrance leaves it alone.
markNoEnter(AllNumbersSheet);
