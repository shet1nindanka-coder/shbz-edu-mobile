import type { StyleProp, ViewStyle } from 'react-native';

import { errorText } from '@/api';
import { useI18n } from '@/i18n';
import { Button, Notice } from '@/ui';

export type PartFailureProps = {
  /** Null — the read is parked: there is no connection. */
  error: unknown;
  onRetry: () => void;
  /** The button is `{testID}-retry`. */
  testID: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Why ONE part of a page did not arrive — a portion of the lessons, a day of the calendar — in the place of that part,
 * with the way to ask again. The rest of the page stays as it is; a page without any answer shows `LoadFailure`.
 */
export function PartFailure({ error, onRetry, testID, style }: PartFailureProps) {
  const { dict, m } = useI18n();
  return (
    <Notice
      tone="error"
      text={errorText(error, error === null ? dict.connection.offlineAny : m.common.errors.generic)}
      action={<Button label={dict.common.retry} size="sm" variant="outline" leftIcon="refresh" onPress={onRetry} testID={`${testID}-retry`} />}
      testID={testID}
      style={style}
    />
  );
}
