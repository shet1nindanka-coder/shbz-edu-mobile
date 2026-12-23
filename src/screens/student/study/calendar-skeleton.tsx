import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Card, LoadingState, Panel, Panels, Skeleton, markNoEnter } from '@/ui';

const WEEK = [0, 1, 2, 3, 4, 5, 6] as const;
const WEEKS = [0, 1, 2, 3, 4] as const;

/**
 * Loading shell of the schedule: the month name and five weeks of day cells in the geometry of the real grid. A tablet
 * has its two panels at once, so the grid stands where the month will.
 */
export function CalendarSkeleton() {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();
  const disc = theme.sizes.control.sm;
  const month = (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={m.common.a11y.loading} accessibilityState={{ busy: true }} style={styles.fill}>
      <View style={styles.header}>
        <Skeleton width={132} height={22} />
      </View>
      {WEEKS.map((week) => (
        <View key={week} style={styles.row}>
          {WEEK.map((day) => (
            <View key={day} style={styles.cell}>
              <Skeleton width={disc} height={disc} index={week} />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
  if (theme.tablet) {
    return (
      <Panels testID="schedule-skeleton">
        <Panel padded={false} contentStyle={styles.panel}>
          {month}
        </Panel>
        <Panel>
          <LoadingState variant="list" accessibilityLabel={m.common.a11y.loading} />
        </Panel>
      </Panels>
    );
  }
  return (
    <Card padded={false} style={styles.card} testID="schedule-skeleton">
      {month}
    </Card>
  );
}

markNoEnter(CalendarSkeleton);

const useStyles = makeStyles((t) => ({
  card: { paddingHorizontal: t.space.sm, paddingTop: t.space.sm, paddingBottom: t.space.md },
  // The panel's own top padding and the inset of the grid (`MonthCalendar`).
  panel: { paddingHorizontal: t.space.card - t.space.sm, paddingTop: t.space.sm + t.space.sm },
  fill: { gap: t.space.xxs },
  header: { minHeight: t.sizes.minTouch, justifyContent: 'center', paddingLeft: t.space.sm, marginBottom: t.space.xl },
  row: { flexDirection: 'row', minHeight: t.sizes.control.md },
  cell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
}));
