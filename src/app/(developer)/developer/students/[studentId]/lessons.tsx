// `teacher.student.lessons` for the developer (docs/spec/94-sync-contract.md R4). Thin route: the same screen
// as the teacher's `/teacher/students/[studentId]/lessons`.
import { useLocalSearchParams } from 'expo-router';

import { requiredParam } from '@/navigation/routes';
import { TeacherStudentScreen } from '@/screens/teacher/TeacherStudentScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function DeveloperStudentLessonsRoute() {
  const { studentId } = useLocalSearchParams<{ studentId?: string }>();
  return <TeacherStudentScreen segment="lessons" studentId={requiredParam(studentId)} />;
}
