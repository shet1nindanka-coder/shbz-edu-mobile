// `stats.main` — thin route: reads the params and renders the screen. `?period=30d` and `?sort=` like the
// site; the old `?view=` / `?studentId=` are not read (the statistics were replaced, 94 §4.3).
import { useLocalSearchParams } from 'expo-router';

import { statsPeriodParam, teacherSortParam } from '@/navigation/routes';
import { StatsMainScreen } from '@/screens/stats/StatsMainScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function DeveloperStatisticsRoute() {
  const { period, sort } = useLocalSearchParams<{ period?: string; sort?: string }>();
  return <StatsMainScreen period={statsPeriodParam(period)} sort={teacherSortParam(sort)} />;
}
