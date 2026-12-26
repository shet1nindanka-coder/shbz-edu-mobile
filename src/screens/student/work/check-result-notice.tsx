import { View } from 'react-native';

import type { CheckSummary } from '@/domain/check-summary';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Notice } from '@/ui';

import { OutcomeLine } from './outcome-line';

export type CheckResultNoticeProps = {
  tone: CheckSummary['tone'] | 'error';
  /** What is spoken, in one line. */
  text: string;
  /** `checkSummary`; without them the text stands alone: a check that broke off, or has found nothing. */
  lines?: CheckSummary['lines'];
  onDismiss: () => void;
  announcement: string | null;
  testID: string;
};

/**
 * The end of a check over the numbers: a line for each thing it has said, with the glyph and in the colour the tile has. In one yellow
 * box «Верно: 112» looked like a mistake (Вера). Everything right is green as a whole.
 */
export function CheckResultNotice({ tone, text, lines = [], onDismiss, announcement, testID }: CheckResultNoticeProps) {
  const styles = useStyles();
  const { m } = useI18n();
  const plain = lines.length === 0 || lines.every((line) => line.tone === 'GREEN');
  return (
    <Notice
      tone={plain ? tone : 'neutral'}
      text={plain ? text : undefined}
      onDismiss={onDismiss}
      dismissLabel={m.common.actions.close}
      announcement={announcement}
      testID={testID}
    >
      {plain ? null : (
        <View style={styles.lines}>
          {lines.map((line) => (
            <OutcomeLine key={line.text} tone={line.tone} text={line.text} aligned={lines.some((entry) => entry.tone !== 'muted')} />
          ))}
        </View>
      )}
    </Notice>
  );
}

const useStyles = makeStyles((t) => ({
  lines: { gap: t.space.xxs },
}));
