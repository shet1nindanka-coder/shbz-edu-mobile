// `student.lesson` — thin route: reads the params and renders the screen. `?number=` — the number whose card is open.
import { useLocalSearchParams } from 'expo-router';

import { stringParam } from '@/navigation/routes';
import { StudentLessonScreen } from '@/screens/student/StudentLessonScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function StudentLessonRoute() {
  const { number } = useLocalSearchParams<{ number?: string }>();
  return <StudentLessonScreen number={stringParam(number)} />;
}
