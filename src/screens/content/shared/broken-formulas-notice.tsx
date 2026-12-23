import { useMemo } from 'react';

import { findBrokenFormulas } from '@/components/math';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Notice, Text } from '@/ui';

export type BrokenFormulasNoticeProps = {
  /** The saved statement or answer; null while the draft differs from it — a formula being typed is always «broken». */
  value: string | null;
  testID?: string;
};

/**
 * The developer's warning under a saved statement or answer (95-sync-developer C10): the formulas KaTeX cannot
 * read — a typo in the braces, an unknown command — and their sources, which is what a student will see instead of
 * them. Saving is never refused for it.
 */
export function BrokenFormulasNotice({ value, testID }: BrokenFormulasNoticeProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict } = useI18n();
  const broken = useMemo(() => (value ? findBrokenFormulas(value) : []), [value]);
  if (broken.length === 0) return null;
  const title = format(dict.topics.answerManager.brokenFormulas, { n: broken.length });
  return (
    // The count is announced; a source read aloud is a string of backslashes.
    <Notice tone="error" title={title} announcement={title} testID={testID}>
      {broken.map((formula, index) => (
        // The same formula may be broken twice.
        <Text key={`${index}-${formula}`} selectable style={[styles.source, { color: theme.colors.redText }]}>
          {formula}
        </Text>
      ))}
    </Notice>
  );
}

const useStyles = makeStyles((t) => ({
  source: { ...t.typography.mono },
}));
