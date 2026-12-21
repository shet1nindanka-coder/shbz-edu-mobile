import { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { makeStyles, useTheme } from '@/theme';

import { sparkLastPoint, sparkPath } from './server-monitor-logic';

export type ServerSparklineProps = {
  /** One value per bucket; null = no sample (a gap in the line, not a zero). */
  values: readonly (number | null)[];
  /** The chart's top value (`metricCeiling`). */
  ceiling: number;
  testID?: string;
};

/**
 * The trend line of a metric tile (93-sync-developer §3.5.2): 36 high, the accent stroke with a break at every
 * empty bucket, a dot on the last value and a hairline baseline, as the site's sparkline. A picture only: the
 * tile around it carries the spoken summary (`sparkAria`).
 */
export function ServerSparkline({ values, ceiling, testID }: ServerSparklineProps) {
  const styles = useStyles();
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const height = theme.sizes.control.sm;
  const onLayout = (event: LayoutChangeEvent) => setWidth(Math.round(event.nativeEvent.layout.width));
  // The dot must stay inside the box: the line runs between its radius on both sides.
  const dot = theme.space.xxs;
  const inner = Math.max(0, width - dot * 2);
  const path = sparkPath(values, inner, height, ceiling);
  const last = sparkLastPoint(values, inner, height, ceiling);

  return (
    <View style={styles.box} onLayout={onLayout} accessible={false} importantForAccessibility="no-hide-descendants" testID={testID}>
      {width > 0 ? (
        <Svg width={width} height={height}>
          <Line x1={0} x2={width} y1={height - 1} y2={height - 1} stroke={theme.colors.line2} strokeWidth={theme.borders.hairline} />
          {path ? (
            <Path
              d={path}
              transform={`translate(${dot}, 0)`}
              fill="none"
              stroke={theme.colors.accentSolid}
              strokeWidth={theme.borders.strong}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ) : null}
          {last ? <Circle cx={last.x + dot} cy={last.y} r={dot} fill={theme.colors.accentSolid} /> : null}
        </Svg>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  box: { height: t.sizes.control.sm, alignSelf: 'stretch' },
}));
