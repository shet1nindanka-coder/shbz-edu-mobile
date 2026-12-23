// `stats.students` — thin route: reads the params and renders the screen (`?topic`, `?q`). It lies over `stats.main` in
// the panel's stack; opened by a link it is alone there, and «back» leads to the statistics (96 R33).
import { useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { useAppNavigation } from '@/navigation';
import { statsSearchParam, stringParam } from '@/navigation/routes';
import { StatsStudentsScreen } from '@/screens/stats/StatsStudentsScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function DeveloperStatisticsStudentsRoute() {
  const { topic, q } = useLocalSearchParams<{ topic?: string; q?: string }>();
  const nav = useAppNavigation();
  const onBack = useCallback(() => nav.backTo({ screen: 'stats.main' }), [nav]);
  return <StatsStudentsScreen topic={stringParam(topic)} q={statsSearchParam(q)} onBack={onBack} />;
}
