// `teacher.student.about` for the developer (docs/spec/94-sync-contract.md R4): `/developer/students/[studentId]`,
// opened from «Аккаунты». Thin route: the same screen as the teacher's `/teacher/students/[studentId]`.
import { useLocalSearchParams } from 'expo-router';

import { requiredParam } from '@/navigation/routes';
import { TeacherStudentAboutScreen } from '@/screens/teacher/TeacherStudentAboutScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function DeveloperStudentAboutRoute() {
  const { studentId } = useLocalSearchParams<{ studentId?: string }>();
  return <TeacherStudentAboutScreen studentId={requiredParam(studentId)} />;
}
