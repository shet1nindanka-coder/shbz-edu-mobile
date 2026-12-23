import type { AccountTeacherRow } from '@/api/types';
import { useI18n } from '@/i18n';

import { AccountRow } from './account-row';
import { teacherLessonsLine, teacherRowCaption } from './accounts-logic';

export type TeacherRowProps = {
  teacher: AccountTeacherRow;
  /** Another row of the list bears the same name: the caption is the login. */
  namesake: boolean;
  /** Hairline under the row; off on the last row of the card. */
  divider: boolean;
  /** Tap: copy login / reset password / delete. */
  onPress: (teacher: AccountTeacherRow) => void;
};

/**
 * A teacher of the accounts list: the name and one caption — the next lesson «занятие 5 дек., 18:00» (or «Без
 * занятий»), or the login of one of two namesakes. The lesson count and the login are spoken and stand in the teacher's sheet.
 */
export function TeacherRow({ teacher, namesake, divider, onPress }: TeacherRowProps) {
  const { dict, m, locale, zone } = useI18n();
  const caption = namesake ? teacher.email : teacherRowCaption(teacher, locale, dict.students, zone);
  const lessons = teacherLessonsLine(teacher, locale, dict.students, zone);

  return (
    <AccountRow
      name={teacher.name}
      caption={caption}
      divider={divider}
      accessibilityLabel={`${teacher.name}. ${dict.students.teachersManager.loginLabel}: ${teacher.email}. ${lessons}`}
      accessibilityHint={m.accounts.row.teacherActions}
      onPress={() => onPress(teacher)}
      testID={`account-teacher-${teacher.id}`}
    />
  );
}
