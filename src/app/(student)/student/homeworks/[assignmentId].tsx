// `student.homework` — thin route: reads the params and renders the screen. `?checked=1` — the student came for the result
// of a check, `?number=` — the number whose card is open.
import { useLocalSearchParams } from 'expo-router';

import { checkedParam, requiredParam, stringParam } from '@/navigation/routes';
import { StudentHomeworkScreen } from '@/screens/student/StudentHomeworkScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function StudentHomeworkRoute() {
  const { assignmentId, checked, number } = useLocalSearchParams<{ assignmentId?: string; checked?: string; number?: string }>();
  return <StudentHomeworkScreen assignmentId={requiredParam(assignmentId)} checked={checkedParam(checked)} number={stringParam(number)} />;
}
