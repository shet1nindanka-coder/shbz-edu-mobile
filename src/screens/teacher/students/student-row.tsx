import type { TeacherStudentRow } from '@/api/types';
import { studentRowDetails } from '@/domain/student-row-details';
import { format, useI18n } from '@/i18n';
import { useTheme } from '@/theme';
import { Avatar, IconButton, ListRow } from '@/ui';

import { usePanelRow } from './use-panel-row';

export type StudentRowProps = {
  student: TeacherStudentRow;
  /** «Сейчас» of the details line («занимался вчера»), in ms. */
  now: number;
  /** Tap on the row: open the student's card (a phone), or show the summary in the next panel (a tablet). */
  onPress: (student: TeacherStudentRow) => void;
  /** The star: add to / remove from the viewer's favorites. */
  onToggleFavorite: (student: TeacherStudentRow) => void;
  /** The row whose summary the panel next to the list shows (tablet). */
  selected?: boolean;
  /** The row sits in a tablet list panel (see `usePanelRow`). */
  panel?: boolean;
  /** Hairline under the row; a `ListCard` switches it off on its last row. */
  divider?: boolean;
};

/**
 * One student of the list (the site's `/teacher/students` row, 30.11.2026): the avatar, the name, under it
 * the muted details line «ДЗ до 7 дек. · занимался вчера» (device zone), and on the right the star of the
 * viewer's favorites. The whole row opens the card; the star toggles at once. A screen reader also hears the
 * login.
 */
export function StudentRow({ student, now, onPress, onToggleFavorite, selected = false, panel = false, divider }: StudentRowProps) {
  const theme = useTheme();
  const { dict, locale, zone } = useI18n();
  const panelRow = usePanelRow();
  const t = dict.students.list;
  const details = studentRowDetails(student, now, locale, dict.students.row, zone);

  return (
    <ListRow
      left={<Avatar name={student.name} tone="neutral" />}
      title={student.name}
      subtitle={details || undefined}
      right={
        <IconButton
          icon="star"
          variant="ghost"
          tint={student.favorite ? theme.colors.yellowSolid : theme.colors.textMuted}
          accessibilityLabel={format(student.favorite ? dict.students.favorites.remove : dict.students.favorites.add, { name: student.name })}
          onPress={() => onToggleFavorite(student)}
          testID={`student-favorite-${student.id}`}
        />
      }
      selected={selected}
      divider={divider}
      {...(panel ? panelRow(selected, divider ?? true) : null)}
      onPress={() => onPress(student)}
      accessibilityLabel={[student.name, `${t.loginLabel}: ${student.email}`, details].filter(Boolean).join('. ')}
      accessibilityHint={t.viewProgress}
      testID={`student-open-${student.id}`}
    />
  );
}
