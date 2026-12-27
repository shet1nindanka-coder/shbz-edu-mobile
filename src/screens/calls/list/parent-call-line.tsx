import type { StyleProp, TextStyle } from 'react-native';

import { useI18n } from '@/i18n';
import { Text, accessibilityLabelOf } from '@/ui';

export type ParentCallLineProps = {
  /** Of a full namesake; null — nobody on the screen bears the same name. */
  login: string | null;
  /** The journal of the calls, which is only read: «Звонки родителям». */
  many?: boolean;
  style?: StyleProp<TextStyle>;
};

/**
 * Under the name of a student whose call is recorded or read: whom it is to — the student's name alone was taken for a call to him by a
 * teacher on her first day (Ольга) —, and the login of a full namesake: two students of one name are told apart by nothing else, and a
 * call must not be written to the wrong one (95-sync-teacher-students §2.1 item 7).
 */
export function ParentCallLine({ login, many = false, style }: ParentCallLineProps) {
  const { dict, m } = useI18n();
  const what = many ? dict.planner.calls.title : m.teacher.card.parentCall;
  return (
    <Text
      variant="small"
      color="textMuted"
      numberOfLines={2}
      accessibilityLabel={accessibilityLabelOf([what, login === null ? null : `${dict.students.credentials.login}: ${login}`])}
      testID="call-person-line"
      style={style}
    >
      {login === null ? what : `${what}\u00a0· ${login}`}
    </Text>
  );
}
