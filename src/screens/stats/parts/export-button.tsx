import { View } from 'react-native';

import { RetryWaitLine, type RetryWait } from '@/components/retry-wait';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Notice } from '@/ui';

export type LessonsExport = {
  run: () => void;
  pending: boolean;
  /** «Не удалось выгрузить файл.» */
  error: string | null;
  wait: RetryWait;
};

/**
 * «Список занятий (Excel)» in the foot of a sheet about hours: the figures there have no lessons behind them on the phone, and the file —
 * the arrow in the head of the block — has every one of them. The spinner and the failure stay where it was pressed.
 */
export function LessonsExportButton({ file, testID }: { file: LessonsExport; testID: string }) {
  const styles = useStyles();
  const { m } = useI18n();
  return (
    <View style={styles.block}>
      {file.error ? <Notice tone="error" text={file.error} testID={`${testID}-error`} /> : null}
      <RetryWaitLine wait={file.wait} testID={`${testID}-wait`} />
      <Button label={m.stats.hours.lessonsFile} leftIcon="download" variant="outline" size="lg" loading={file.pending} disabled={file.pending || file.wait.waiting} onPress={file.run} testID={testID} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.sm },
}));
