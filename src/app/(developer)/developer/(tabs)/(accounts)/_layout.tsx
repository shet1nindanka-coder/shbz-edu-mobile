// Stack of the developer's «аккаунты» tab: the two pages of one section — `developer.accounts` («Аккаунты», default) and `calls.list` («Звонки», read-only, the header switch). A page switch replaces the page
// (`tabSegment`, docs/spec/92-sync-contract.md §4), so "back" never walks between them.
import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

// No anchor: any page may be the only screen of this stack (an anchor put the first page under a deep entry
// into another one, so back walked between pages). The order makes the first page the default.
export default function DeveloperAccountsTabLayout() {
  const theme = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'none', contentStyle: { backgroundColor: theme.colors.pageBg } }}>
      <Stack.Screen name="accounts" />
      <Stack.Screen name="calls" />
    </Stack>
  );
}
