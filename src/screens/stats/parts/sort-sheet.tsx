import { TEACHER_SORTS, type TeacherSort } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { BottomSheet, Icon, ListCard, ListRow } from '@/ui';

export type SortSheetProps = {
  visible: boolean;
  sort: TeacherSort;
  onPick: (sort: TeacherSort) => void;
  onClose: () => void;
};

/** The order of «Работа учителей» (the site's sortable column heads): five columns, the current one ticked, most first. */
export function SortSheet({ visible, sort, onPick, onClose }: SortSheetProps) {
  const { dict, m } = useI18n();
  const t = dict.planner.statistics.work;
  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel={m.common.actions.close} title={m.stats.work.sortAria} testID="stats-sort-sheet">
      <ListCard>
        {TEACHER_SORTS.map((key, index) => (
          <ListRow
            key={key}
            title={t.columns[key]}
            right={key === sort ? <Icon name="check" size={20} color="textStrong" /> : undefined}
            onPress={() => onPick(key)}
            divider={index < TEACHER_SORTS.length - 1}
            inset={0}
            accessibilityLabel={key === sort ? format(t.sortedBy, { column: t.columns[key] }) : t.columns[key]}
            testID={`stats-sort-${key}`}
          />
        ))}
      </ListCard>
    </BottomSheet>
  );
}
