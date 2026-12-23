import type { StyleProp, ViewStyle } from 'react-native';

import { errorText } from '@/api';
import { refreshFailureOf, type LoadQueryState } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { Notice } from '@/ui';

export type RefreshErrorProps = {
  error: unknown;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * What a refresh of the screen's reads has to say over data that is already shown: the first failure that will not pass
 * by itself, or null. No connection and a busy server are silent — they are repeated in the background (96 R36).
 */
export function staleDataFailure(queries: readonly Pick<LoadQueryState, 'isError' | 'error' | 'data'>[]): { error: unknown } | null {
  for (const query of queries) {
    const failure = query.data === undefined ? null : refreshFailureOf(query);
    if (failure) return failure;
  }
  return null;
}

/** A refresh failed while older data is on screen: the data stays, and this line says why it may be stale. */
export function RefreshError({ error, testID, style }: RefreshErrorProps) {
  const { m } = useI18n();
  return <Notice tone="error" text={errorText(error, m.common.errors.generic)} testID={testID} style={style} />;
}
