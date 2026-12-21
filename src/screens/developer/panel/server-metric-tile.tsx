import type { StyleProp, ViewStyle } from 'react-native';

import { makeStyles } from '@/theme';
import { Card, Text } from '@/ui';

import type { MetricTile } from './server-monitor-logic';
import { ServerSparkline } from './server-sparkline';

export type ServerMetricTileProps = {
  tile: MetricTile;
  values: readonly (number | null)[];
  ceiling: number;
  /** «Процессор за период: от 3 % до 41 %». */
  sparkLabel: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
};

/**
 * One metric of the «Сервер» card (93-sync-developer §3.5.2): a soft panel with the label, the latest value
 * and the period's sparkline. The site's line under the chart is the tile's accessibility hint; a tap opens
 * the sheet with it, the minimum, the maximum and the last point (no hover on touch).
 */
export function ServerMetricTile({ tile, values, ceiling, sparkLabel, onPress, style }: ServerMetricTileProps) {
  const styles = useStyles();
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${tile.label}, ${tile.value}`}
      accessibilityParts={[sparkLabel]}
      accessibilityHint={tile.hint}
      style={[styles.tile, style]}
      testID={`server-metric-${tile.key}`}
    >
      {/* Two lines: a long name («Задержки процесса») wraps in the two-column grid instead of being cut. */}
      <Text variant="small" color="textMuted" numberOfLines={2}>
        {tile.label}
      </Text>
      <Text variant="miniStat" tabular numberOfLines={1}>
        {tile.value}
      </Text>
      <ServerSparkline values={values} ceiling={ceiling} />
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  tile: { gap: t.space.xxs },
}));
