import { TEACHER_SORTS } from '@/api/types';
import type { TeacherStatsRow } from '@/domain/platform-statistics';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { BottomSheet, TextButton } from '@/ui';

import { teacherFigure, type TeacherFigureContext } from '../logic';
import { FigureRows } from './figure-rows';
import { useHeld } from './use-held';

export type TeacherSheetProps = {
  row: TeacherStatsRow | null;
  context: TeacherFigureContext;
  onClose: () => void;
  /** «Действия учителя в журнале» — the journal of the same period filtered to him. */
  onJournal: (id: string) => void;
};

/** A teacher's row of the site's table: the five figures under the names of its columns and the way to his actions. */
export function TeacherSheet({ row, context, onClose, onJournal }: TeacherSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.statistics.work;
  const shown = useHeld(row);
  return (
    <BottomSheet
      visible={row !== null}
      onClose={onClose}
      closeLabel={m.common.actions.close}
      title={shown?.name}
      footer={shown ? <TextButton label={t.journalLink} onPress={() => onJournal(shown.id)} style={styles.link} testID="stats-teacher-journal" /> : undefined}
      testID="stats-teacher-sheet"
    >
      {shown ? (
        <FigureRows
          rows={TEACHER_SORTS.map((key) => ({ key, label: t.columns[key], value: teacherFigure(shown, key, context) }))}
          testID="stats-teacher-figure"
        />
      ) : null}
    </BottomSheet>
  );
}

const useStyles = makeStyles(() => ({
  link: { alignSelf: 'flex-start' },
}));
