// `teacher.consents` — thin route: «Согласия родителей». A static file beside `[studentId]/`: it wins over the student.
import { StudentConsentsScreen } from '@/screens/teacher/StudentConsentsScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function StudentConsentsRoute() {
  return <StudentConsentsScreen />;
}
