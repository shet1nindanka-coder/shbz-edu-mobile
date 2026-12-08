// `planner.schedule` — thin route: renders the screen.
import { PlannerScheduleScreen } from '@/screens/planner/PlannerScheduleScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function PlannerScheduleRoute() {
  return <PlannerScheduleScreen />;
}
