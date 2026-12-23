// Stack of the developer's «дев-панель» tab: the three pages of one section — `developer.panel`, `developer.journal`
// and `stats.main` (statistics and the journal live inside the panel — owner decision). A page switch replaces the page
// (`tabSegment`, docs/spec/92-sync-contract.md §4), so "back" never walks between them. `stats.students` alone is pushed
// over a page, the statistics, and moves like every pushed screen (96 R33).
import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

// No anchor: any page may be the only screen of this stack (an anchor put the first page under a deep entry
// into another one, so back walked between pages). The order makes the first page the default.
export default function DeveloperPanelTabLayout() {
  const theme = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: theme.colors.pageBg } }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="journal" />
      <Stack.Screen name="statistics" />
      <Stack.Screen name="statistics/students" options={{ animation: 'default' }} />
    </Stack>
  );
}
