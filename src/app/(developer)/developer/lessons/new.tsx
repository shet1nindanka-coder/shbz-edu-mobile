// `planner.lessonNew` — thin route: reads the params and renders the screen. `?kind=open` = an open lesson
// with sign-up, anything else = the individual lesson (93-sync-lessons §2.5.1).
import { useLocalSearchParams } from 'expo-router';

import { lessonKindParam, stringParam } from '@/navigation/routes';
import { PlannerLessonNewScreen } from '@/screens/planner/PlannerLessonNewScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function PlannerLessonNewRoute() {
  const { studentId, kind } = useLocalSearchParams<{ studentId?: string; kind?: string }>();
  return <PlannerLessonNewScreen studentId={stringParam(studentId)} kind={lessonKindParam(kind)} />;
}
