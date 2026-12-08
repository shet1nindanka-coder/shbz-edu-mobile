import type { AccountTeacherRow } from '@/api/types';
import { useI18n } from '@/i18n';

import { AccountRow } from './account-row';
import { teacherRowCaption } from './accounts-logic';

export type TeacherRowProps = {
  teacher: AccountTeacherRow;
  /** Hairline under the row; off on the last row of the card. */
  divider: boolean;
  /** Tap: copy login / reset password / delete. */
  onPress: (teacher: AccountTeacherRow) => void;
};

/** A teacher of the accounts list: the name and the site's caption «12 занятий · занятие 5 дек., 18:00». */
export function TeacherRow({ teacher, divider, onPress }: TeacherRowProps) {
  const { dict, m, locale, zone } = useI18n();
  const caption = teacherRowCaption(teacher, locale, dict.students, zone);

  return (
    <AccountRow
      name={teacher.name}
      caption={caption}
      divider={divider}
      accessibilityLabel={`${teacher.name}. ${dict.students.teachersManager.loginLabel}: ${teacher.email}. ${caption}`}
      accessibilityHint={m.accounts.row.teacherActions}
      onPress={() => onPress(teacher)}
      testID={`account-teacher-${teacher.id}`}
    />
  );
}
