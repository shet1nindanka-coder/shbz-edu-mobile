import type { ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { SectionCaption, useInsideSurface } from '@/ui';

export type BlockHeadProps = {
  title: string;
  /** What stands at the right edge: the marks of the block, or the word that names the figures of the list. */
  children?: ReactNode;
  testID?: string;
};

/** The caption row of a block of the statistics: its name on the left, at most two marks on the right. */
export function BlockHead({ title, children, testID }: BlockHeadProps) {
  const styles = useStyles();
  // In a tablet panel the rows have no inset of their own: the caption stands on their edge.
  const inside = useInsideSurface();
  return (
    <View style={styles.row} testID={testID}>
      <SectionCaption style={[styles.title, inside ? styles.flush : null]}>{title}</SectionCaption>
      {children}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  title: { flex: 1, minWidth: 0 },
  flush: { paddingHorizontal: 0 },
}));
