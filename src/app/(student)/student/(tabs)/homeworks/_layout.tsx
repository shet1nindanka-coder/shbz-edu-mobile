// The student's «дз» tab: `student.homeworks`. One homework lies over the tabs (`student/homeworks/[assignmentId]`), so that «back»
// leads to the page it was opened from (test people, round 4).
import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function StudentHomeworksTabLayout() {
  const theme = useTheme();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.pageBg } }} />;
}
