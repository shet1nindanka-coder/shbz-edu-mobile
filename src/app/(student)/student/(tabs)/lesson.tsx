// `student.lesson` — thin route: reads the params and renders the screen. `?number=` — the number whose card is open, `?lesson=` — which of his
// lessons he comes for when two are on at once (102 · 4.14).
import { useLocalSearchParams } from 'expo-router';

import { stringParam } from '@/navigation/routes';
import { StudentLessonScreen } from '@/screens/student/StudentLessonScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function StudentLessonRoute() {
  const { number, lesson } = useLocalSearchParams<{ number?: string; lesson?: string }>();
  return <StudentLessonScreen number={stringParam(number)} lesson={stringParam(lesson)} />;
}
