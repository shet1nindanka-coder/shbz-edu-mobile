import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { BottomSheet, Text } from '@/ui';

import { LessonsExportButton, type LessonsExport } from './export-button';

export type NotCreditedSheetProps = {
  visible: boolean;
  lines: readonly { key: string; text: string }[];
  file: LessonsExport;
  onClose: () => void;
};

/** «Не засчитано»: a line per reason with its hours; the way to fix a wrong mark is a hint. */
export function NotCreditedSheet({ visible, lines, file, onClose }: NotCreditedSheetProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.statistics.hours;
  return (
    <BottomSheet visible={visible} onClose={onClose} closeLabel={m.common.actions.close} title={t.notCreditedTitle} footer={<LessonsExportButton file={file} testID="stats-not-credited-file" />} testID="stats-not-credited-sheet">
      <View style={styles.lines}>
        {lines.map((line) => (
          <Text key={line.key} variant="body" tabular testID={`stats-not-credited-${line.key}`}>
            {line.text}
          </Text>
        ))}
        <Hint>
          <Text variant="hint" color="textMuted">
            {t.notCreditedHint}
          </Text>
        </Hint>
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  lines: { gap: t.space.md },
}));
