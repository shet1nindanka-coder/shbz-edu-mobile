// Stack of the developer's «занятия» tab: the two pages of one section — `planner.lessons` («Уроки», default) and `planner.drafts` («Домашние задания»). A page switch replaces the page
// (`tabSegment`, docs/spec/92-sync-contract.md §4), so "back" never walks between them.
import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

// No anchor: any page may be the only screen of this stack (an anchor put the first page under a deep entry
// into another one, so back walked between pages). The order makes the first page the default.
export default function DeveloperPlannerTabLayout() {
  const theme = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: theme.colors.pageBg } }}>
      <Stack.Screen name="lessons" />
      <Stack.Screen name="homework-plans" />
    </Stack>
  );
}
