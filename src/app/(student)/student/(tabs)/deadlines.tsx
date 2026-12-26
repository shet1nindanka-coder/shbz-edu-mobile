// `student.deadlines` — thin route: reads the params and renders the screen. `?day=` is the day to show, `?lesson=` the
// lesson of that day the student came for.
import { useLocalSearchParams } from 'expo-router';

import { dayParam, stringParam } from '@/navigation/routes';
import { StudentDeadlinesScreen } from '@/screens/student/StudentDeadlinesScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function StudentDeadlinesRoute() {
  const { day, lesson } = useLocalSearchParams<{ day?: string; lesson?: string }>();
  return <StudentDeadlinesScreen day={dayParam(day)} lesson={stringParam(lesson)} />;
}
