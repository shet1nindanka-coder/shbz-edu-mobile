import type { TeacherSort } from '@/api/types';
import { TEACHER_SORTS } from '@/domain/platform-statistics';
import { format, useI18n } from '@/i18n';
import { BottomSheet, Icon, ListCard, ListRow } from '@/ui';

export type SortSheetProps = {
  visible: boolean;
  sort: TeacherSort;
  onPick: (sort: TeacherSort) => void;
  onClose: () => void;
};

/**
 * The order of «Учителя» (the site's sortable column heads, 93-sync-developer §3.5.1): the six columns,
 * the current one ticked. Every column sorts from the most to the least.
 */
export function SortSheet({ visible, sort, onPick, onClose }: SortSheetProps) {
  const { dict, m } = useI18n();
  const t = dict.planner.statistics.teachers;
  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel={m.common.actions.close} title={m.stats.teachers.sortAria} testID="stats-sort-sheet">
      <ListCard>
        {TEACHER_SORTS.map((key, index) => (
          <ListRow
            key={key}
            title={t.columns[key]}
            right={key === sort ? <Icon name="check" size={20} color="textStrong" /> : undefined}
            selected={key === sort}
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
