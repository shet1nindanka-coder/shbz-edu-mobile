import { View } from 'react-native';

import { TEACHER_SORTS, type TeacherStatsRow } from '@/domain/platform-statistics';
import { useI18n } from '@/i18n';
import { StatBox } from '@/components/stat-box';
import { makeStyles } from '@/theme';
import { BottomSheet, TextButton } from '@/ui';

import type { TeacherFigureContext } from '../logic';
import { teacherFigure } from '../logic';

export type TeacherSheetProps = {
  row: TeacherStatsRow | null;
  context: TeacherFigureContext;
  onClose: () => void;
  /** «Действия учителя в журнале» — the journal of the same period filtered to him. */
  onJournal: (row: TeacherStatsRow) => void;
};

/**
 * A teacher's row of the site's table (93-sync-developer §3.5.1): the six figures under the site's column
 * names, and the way to his actions in the journal (the site's name link).
 */
export function TeacherSheet({ row, context, onClose, onJournal }: TeacherSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.statistics.teachers;
  return (
    <BottomSheet
      visible={row !== null}
      onClose={onClose}
      closeLabel={m.common.actions.close}
      title={row?.name}
      footer={
        row ? (
          <TextButton label={t.journalLink} onPress={() => onJournal(row)} style={styles.link} testID="stats-teacher-journal" />
        ) : undefined
      }
      testID="stats-teacher-sheet"
    >
      {row ? (
        <View style={styles.grid}>
          {TEACHER_SORTS.map((key) => (
            <StatBox
              key={key}
              caption={t.columns[key]}
              value={teacherFigure(row, key, context)}
              compact={key === 'active'}
              style={styles.box}
              testID={`stats-teacher-figure-${key}`}
            />
          ))}
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
  box: { flexGrow: 1, flexBasis: '40%', minWidth: 0 },
  link: { alignSelf: 'flex-start' },
}));
