// `teacher.student.about` — «Об ученике», the first and default page of the student card (site
// `/teacher/students/[studentId]`, docs/spec/91-sync-teacher-students.md): facts, the AI portrait, speed and
// the teachers' note. Review moved to `teacher.student.review` (`/review`).
import { SyncPlaceholderScreen } from '@/screens/shell';

export type TeacherStudentAboutScreenProps = { studentId: string };

// SYNC-TODO(teacher): the «Об ученике» page — `teacherStudents.getStudentOverview`, the portrait
// (`getStudentPortrait` / `requestStudentPortrait`), the profile editor; fold it into `TeacherStudentScreen`
// as its first segment (`segment="about"`) and switch this route to it.
export function TeacherStudentAboutScreen({ studentId: _studentId }: TeacherStudentAboutScreenProps) {
  return <SyncPlaceholderScreen screen="teacher.student.about" detail />;
}
