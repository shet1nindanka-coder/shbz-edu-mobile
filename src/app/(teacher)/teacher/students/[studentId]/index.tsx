// `teacher.student.about` — thin route: reads the params and renders the screen. «Об ученике» is the first
// and default page of the student card (site owner decision 01.12.2026).
import { useLocalSearchParams } from 'expo-router';

import { requiredParam } from '@/navigation/routes';
import { TeacherStudentAboutScreen } from '@/screens/teacher/TeacherStudentAboutScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function TeacherStudentAboutRoute() {
  const { studentId } = useLocalSearchParams<{ studentId?: string }>();
  return <TeacherStudentAboutScreen studentId={requiredParam(studentId)} />;
}
