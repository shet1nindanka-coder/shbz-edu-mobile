import type { StyleProp, TextStyle } from 'react-native';

import { useI18n } from '@/i18n';
import { Text } from '@/ui';

/**
 * The login of a full namesake above the record form and the history: two students of one name are told apart by nothing
 * else, and a call must not be written to the wrong one (95-sync-teacher-students §2.1 item 7). Nothing for the others.
 */
export function LoginLine({ login, style }: { login: string | null; style?: StyleProp<TextStyle> }) {
  const { dict } = useI18n();
  if (login === null) return null;
  return (
    <Text variant="small" color="textMuted" numberOfLines={1} accessibilityLabel={`${dict.students.list.loginLabel}: ${login}`} testID="call-person-login" style={style}>
      {login}
    </Text>
  );
}
