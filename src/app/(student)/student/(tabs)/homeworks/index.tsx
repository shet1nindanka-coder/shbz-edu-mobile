// `student.homeworks` — thin route: reads the params and renders the screen. `?gone=1` is where an open
// homework that was cancelled (or is not the student's) sends him (93-sync-student §2.5).
import { useLocalSearchParams } from 'expo-router';

import { goneParam } from '@/navigation/routes';
import { StudentHomeworksScreen } from '@/screens/student/StudentHomeworksScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function StudentHomeworksRoute() {
  const { gone } = useLocalSearchParams<{ gone?: string }>();
  return <StudentHomeworksScreen gone={goneParam(gone)} />;
}
