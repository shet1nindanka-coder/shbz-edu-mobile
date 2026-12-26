import { View } from 'react-native';

import { RetryWaitLine } from '@/components/retry-wait';
import { makeStyles } from '@/theme';
import { Notice } from '@/ui';

export type QuestionRefusalProps = {
  /** Why it did not work (`refusalText`); null — it was not refused. */
  error: string | null;
  /** Seconds until it may be pressed again; 0 — now. */
  seconds: number;
  testID: string;
};

/** Over the buttons of a question or of a sheet: why the last press did not work, and when the next one may be made. */
export function QuestionRefusal({ error, seconds, testID }: QuestionRefusalProps) {
  const styles = useStyles();
  if (error === null && seconds <= 0) return null;
  return (
    <View style={styles.block}>
      {error ? <Notice tone="error" text={error} testID={`${testID}-error`} /> : null}
      <RetryWaitLine seconds={seconds} testID={`${testID}-wait`} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({ block: { gap: t.space.xs } }));
