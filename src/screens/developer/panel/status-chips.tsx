import { View } from 'react-native';

import { makeStyles } from '@/theme';
import { Chip } from '@/ui';

import type { PanelChip } from './logic';

/**
 * The chips of the panel (the site's `statusChips` next to the tabs): the check queue, the busiest AI budget,
 * stale checks when there are any, and the storage. Yellow only where something needs attention.
 */
export function StatusChips({ chips }: { chips: readonly PanelChip[] }) {
  const styles = useStyles();
  return (
    <View style={styles.row} testID="panel-chips">
      {chips.map((chip) => (
        <Chip key={chip.key} label={chip.label} tone={chip.tone} testID={`panel-chip-${chip.key}`} />
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
}));
