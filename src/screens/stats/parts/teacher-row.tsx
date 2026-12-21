import type { TeacherSort } from '@/api/types';
import type { TeacherStatsRow } from '@/domain/platform-statistics';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Chip, ListRow, Text } from '@/ui';

export type TeacherRowProps = {
  row: TeacherStatsRow;
  sort: TeacherSort;
  /** The value of the current sort's column (`teacherFigure`). */
  figure: string;
  badge: 'live' | 'idle' | null;
  divider: boolean;
  /** Horizontal padding of the row: 0 inside a padded tablet panel, the card padding otherwise. */
  inset?: number;
  onPress: (row: TeacherStatsRow) => void;
};

/**
 * A teacher of «Учителя» (93-sync-developer §3.5.1): the name, one caption and, on the right, the figure the
 * list is sorted by. «ничего за период» needs attention — a yellow label; «ведёт занятие сейчас» is a neutral
 * fact — plain grey text (docs/design/glass-over-paper.md §1 rule 3; 94 R25 sanctions no green label in the
 * statistics, only the «up» trend text). The row opens the sheet with all six figures.
 */
export function TeacherRow({ row, sort, figure, badge, divider, inset, onPress }: TeacherRowProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.statistics.teachers;
  const badgeText = badge === 'live' ? t.liveNow : badge === 'idle' ? t.idle : null;
  const spokenFigure = format(m.stats.teachers.figure, { label: t.columns[sort], value: figure });
  return (
    <ListRow
      title={row.name}
      subtitle={badge === 'live' ? t.liveNow : undefined}
      subtitleNode={badge === 'idle' ? <Chip label={t.idle} tone="yellow" style={styles.chip} /> : undefined}
      right={
        <Text variant="bodyStrong" tabular numberOfLines={1} style={styles.figure}>
          {figure}
        </Text>
      }
      onPress={() => onPress(row)}
      divider={divider}
      inset={inset}
      accessibilityLabel={[row.name, badgeText, spokenFigure].filter(Boolean).join('. ')}
      testID={`stats-teacher-${row.id}`}
    />
  );
}

const useStyles = makeStyles(() => ({
  chip: { alignSelf: 'flex-start' },
  figure: { flexShrink: 0, maxWidth: '45%', textAlign: 'right' },
}));
