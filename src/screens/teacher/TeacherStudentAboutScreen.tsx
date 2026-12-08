// `teacher.student.about` — «Об ученике», the first and default page of the student card (site
// `/teacher/students/[studentId]`, docs/spec/91-sync-teacher-students.md): facts, the AI portrait, speed and
// the teachers' note. Review moved to `teacher.student.review` (`/review`).
import { TeacherStudentScreen } from './TeacherStudentScreen';

export type TeacherStudentAboutScreenProps = { studentId: string };

export function TeacherStudentAboutScreen({ studentId }: TeacherStudentAboutScreenProps) {
  return <TeacherStudentScreen studentId={studentId} segment="about" />;
}
