// `stats.main` — thin route: reads the params and renders the screen. `?period=`, `?from=`, `?to=` and `?sort=` like
// the site; what the old pages had (`?period=30d`, `?sort=lessons`, `?view=`) gives the defaults (96 §4.3).
import { useLocalSearchParams } from 'expo-router';

import { statsPeriodParams, teacherSortParam } from '@/navigation/routes';
import { StatsMainScreen } from '@/screens/stats/StatsMainScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function DeveloperStatisticsRoute() {
  const { period, from, to, sort } = useLocalSearchParams<{ period?: string; from?: string; to?: string; sort?: string }>();
  return <StatsMainScreen {...statsPeriodParams({ period, from, to })} sort={teacherSortParam(sort)} />;
}
