import type { AccountStudentRow } from '@/api/types';
import { studentRowDetails } from '@/domain/student-row-details';
import { useI18n } from '@/i18n';

import { AccountRow } from './account-row';

export type StudentRowProps = {
  student: AccountStudentRow;
  /** The clock of the list: «занимался вчера» counts calendar days of the device zone. */
  now: number;
  /** Hairline under the row; off on the last row of the card. */
  divider: boolean;
  /** Tap: login, reset password, delete. */
  onPress: (student: AccountStudentRow) => void;
};

/**
 * A student of the accounts list (91-sync-developer C1): the name and the site's details line — «ДЗ до 7
 * дек. · занимался вчера» in the device zone. Students are shared: there is no owner teacher to show.
 */
export function StudentRow({ student, now, divider, onPress }: StudentRowProps) {
  const { dict, m, locale, zone } = useI18n();
  const details = studentRowDetails(student, student.name, now, locale, dict.students.row, zone);
  const spoken = [student.name, `${dict.students.studentsManager.loginLabel}: ${student.email}`, details || null];

  return (
    <AccountRow
      name={student.name}
      caption={details || undefined}
      divider={divider}
      accessibilityLabel={spoken.filter(Boolean).join('. ')}
      accessibilityHint={m.accounts.row.studentActions}
      onPress={() => onPress(student)}
      testID={`account-student-${student.id}`}
    />
  );
}
