// `student.theory` — thin route: reads the params and renders the screen. `?topic=` points at one topic's
// card (93-sync-student §3.8).
import { useLocalSearchParams } from 'expo-router';

import { stringParam } from '@/navigation/routes';
import { StudentTheoryScreen } from '@/screens/student/StudentTheoryScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function StudentTheoryRoute() {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  return <StudentTheoryScreen topicId={stringParam(topic)} />;
}
