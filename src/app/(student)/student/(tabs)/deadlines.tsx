// `student.deadlines` — thin route: reads the params and renders the screen. `?day=` is the day to show, `?lesson=` the
// lesson of that day the student came for, `?signUp=1` — he came for «Можно записаться», `?top=1` — for the page from its beginning.
import { useLocalSearchParams } from 'expo-router';

import { dayParam, signUpParam, stringParam, topParam } from '@/navigation/routes';
import { StudentDeadlinesScreen } from '@/screens/student/StudentDeadlinesScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function StudentDeadlinesRoute() {
  const { day, lesson, signUp, top } = useLocalSearchParams<{ day?: string; lesson?: string; signUp?: string; top?: string }>();
  return <StudentDeadlinesScreen day={dayParam(day)} lesson={stringParam(lesson)} signUp={signUpParam(signUp)} top={topParam(top)} />;
}
