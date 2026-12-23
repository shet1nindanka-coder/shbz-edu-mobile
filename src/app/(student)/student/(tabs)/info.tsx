// `student.info` — thin route: reads the params and renders the screen. `?exam=oge` opens «ОГЭ» (98 §5.1).
import { useLocalSearchParams } from 'expo-router';

import { examParam } from '@/navigation/routes';
import { StudentInfoScreen } from '@/screens/student/StudentInfoScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function StudentInfoRoute() {
  const { exam } = useLocalSearchParams<{ exam?: string }>();
  return <StudentInfoScreen exam={examParam(exam) ?? 'ege'} />;
}
