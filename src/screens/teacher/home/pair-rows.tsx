import type { ReactNode } from 'react';
import { View } from 'react-native';

import { makeStyles } from '@/theme';

import { inPairs } from './overview-model';

export type PairRow = {
  key: string;
  /** `divider` — the hairline under the row: none under the last line. */
  render: (divider: boolean) => ReactNode;
};

/**
 * Rows of one card of the overview in two columns, in the order of reading: 1 2 / 3 4. They are halves of ONE list, not two blocks side
 * by side (owner 23.12.2026): what stands at the right end of a row is a hand away from its name and not at the other end of an iPad. An odd
 * last one leaves the right half empty.
 */
export function PairRows({ rows }: { rows: readonly PairRow[] }) {
  const styles = useStyles();
  const lines = inPairs(rows);
  return lines.map(([left, right], index) => {
    const divider = index < lines.length - 1;
    return (
      <View key={left.key} style={styles.line}>
        <View style={styles.cell}>{left.render(divider)}</View>
        <View style={styles.cell}>{right?.render(divider)}</View>
      </View>
    );
  });
}

const useStyles = makeStyles((t) => ({
  line: { flexDirection: 'row', gap: t.space.xl },
  cell: { flex: 1, minWidth: 0 },
}));
