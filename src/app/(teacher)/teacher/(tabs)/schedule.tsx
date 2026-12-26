// `planner.schedule` — thin route: reads the params and renders the screen. `?day=` is the day to show.
import { useLocalSearchParams } from 'expo-router';

import { dayParam } from '@/navigation/routes';
import { PlannerScheduleScreen } from '@/screens/planner/PlannerScheduleScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function PlannerScheduleRoute() {
  const { day } = useLocalSearchParams<{ day?: string }>();
  return <PlannerScheduleScreen day={dayParam(day)} />;
}
