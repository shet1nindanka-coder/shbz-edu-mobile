// `planner.lessonBoard` — thin route: reads the params and renders the screen.
import { useLocalSearchParams } from 'expo-router';

import { requiredParam, stringParam } from '@/navigation/routes';
import { PlannerLessonBoardScreen } from '@/screens/planner/PlannerLessonBoardScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function PlannerLessonBoardRoute() {
  const { lessonId, studentId } = useLocalSearchParams<{ lessonId?: string; studentId?: string }>();
  return <PlannerLessonBoardScreen lessonId={requiredParam(lessonId)} studentId={stringParam(studentId)} />;
}
