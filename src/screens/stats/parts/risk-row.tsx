import { View } from 'react-native';

import { makeStyles, useTheme } from '@/theme';
import { ListRow } from '@/ui';

import type { RiskRowView } from '../logic';

export type RiskRowProps = {
  view: RiskRowView;
  divider: boolean;
  /** Horizontal padding of the row: 0 inside a padded tablet panel, the card padding otherwise. */
  inset?: number;
  onPress: (studentId: string) => void;
};

/**
 * A student of «Ученики в риске» (93-sync-developer §3.5.1): a 4-pt bar in red / yellow by the level, the
 * name, the first reason as the caption (red for an overdue homework or «не решено») and «+N» for the
 * others. Every reason is in the spoken name; the row opens the student card.
 */
export function RiskRow({ view, divider, inset, onPress }: RiskRowProps) {
  const styles = useStyles();
  const theme = useTheme();
  const bar = view.level === 'danger' ? theme.status.RED.solid : theme.status.YELLOW.solid;
  return (
    <ListRow
      left={<View style={[styles.bar, { backgroundColor: bar }]} />}
      title={view.title}
      subtitle={view.caption}
      subtitleTone={view.tone}
      subtitleLines={2}
      meta={view.more ?? undefined}
      onPress={() => onPress(view.id)}
      divider={divider}
      inset={inset}
      accessibilityLabel={view.accessibilityLabel}
      testID={`stats-risk-${view.id}`}
    />
  );
}

const useStyles = makeStyles((t) => ({
  bar: { width: t.space.xxs, alignSelf: 'stretch', borderRadius: t.radii.full },
}));
