// `teacher.student.review` for the developer (docs/spec/94-sync-contract.md R4). Thin route: the same screen
// as the teacher's `/teacher/students/[studentId]/review`.
import { useLocalSearchParams } from 'expo-router';

import { requiredParam, stringParam } from '@/navigation/routes';
import { TeacherStudentScreen } from '@/screens/teacher/TeacherStudentScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function DeveloperStudentReviewRoute() {
  const { studentId, assignmentId } = useLocalSearchParams<{ studentId?: string; assignmentId?: string }>();
  return (
    <TeacherStudentScreen
      studentId={requiredParam(studentId)}
      assignmentId={stringParam(assignmentId)}
      segment="review"
    />
  );
}
