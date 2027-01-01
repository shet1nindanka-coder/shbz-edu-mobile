import { View } from 'react-native';

import { errorText } from '@/api';
import { ShowMoreRow } from '@/components/show-more-row';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Notice } from '@/ui';

export type PulseMoreProps = {
  /** How many students it unfolds. */
  count: number;
  loading: boolean;
  /** The rest did not arrive; the button asks again. `error: null` — the request waits for the connection. */
  failure: { error: unknown } | null;
  onPress: () => void;
};

/** «Показать ещё 1» under the students of the overview: unfolds the rest in place (99 §7.2). */
export function PulseMore({ count, loading, failure, onPress }: PulseMoreProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  return (
    <View>
      {failure ? (
        <Notice
          tone="error"
          text={errorText(failure.error, failure.error === null ? dict.connection.offlineAny : m.common.errors.generic)}
          testID="teacher-home-pulse-more-error"
          style={styles.failure}
        />
      ) : null}
      <ShowMoreRow count={count} loading={loading} onPress={onPress} testID="teacher-home-pulse-more" />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  failure: { marginTop: t.space.sm },
}));
