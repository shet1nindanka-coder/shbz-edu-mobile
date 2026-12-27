import type { TeacherSort } from '@/api/types';
import { isIdleTeacher, type TeacherStatsRow } from '@/domain/platform-statistics';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Chip, ListRow, Text } from '@/ui';

export type TeacherRowProps = {
  row: TeacherStatsRow;
  sort: TeacherSort;
  /** The value of the current sort's column (`teacherFigure`). */
  figure: string;
  /** He has led lessons in the period (`hours.rows`): the site's «ничего за период» looks at this block alone, and stood at a teacher of nine lessons. */
  led: boolean;
  divider: boolean;
  /** Horizontal padding of the row: 0 inside a padded tablet panel, the card padding otherwise. */
  inset?: number;
  onPress: (id: string) => void;
};

/**
 * A teacher of «Работа учителей»: the name and, on the right, the figure the list is sorted by. «ничего за период» needs
 * attention, so it is the one label a row may have. The row opens the sheet with all five figures.
 */
export function TeacherRow({ row, sort, figure, led, divider, inset, onPress }: TeacherRowProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.statistics.work;
  const idle = isIdleTeacher(row) && !led;
  return (
    <ListRow
      title={row.name}
      subtitleNode={idle ? <Chip label={t.idle} tone="yellow" /> : undefined}
      right={
        <Text variant="bodyStrong" tabular numberOfLines={1} style={styles.figure}>
          {figure}
        </Text>
      }
      onPress={() => onPress(row.id)}
      divider={divider}
      inset={inset}
      accessibilityLabel={[row.name, idle ? t.idle : null, format(m.stats.work.figure, { label: t.columns[sort], value: figure })].filter(Boolean).join('. ')}
      testID={`stats-teacher-${row.id}`}
    />
  );
}

const useStyles = makeStyles(() => ({
  figure: { textAlign: 'right' },
}));
