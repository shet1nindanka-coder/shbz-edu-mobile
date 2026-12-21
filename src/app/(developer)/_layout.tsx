// DEVELOPER tree (docs/spec/92-sync-contract.md §4, 94 §4.2): the tabs and, above them, the screens with
// several entry points (the planner, content and, since 94 R4, the student card). Mounted only for this
// role (guard in the root layout).
import { Stack } from 'expo-router';

import { useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

// The tabs are always the bottom of this stack, also when a screen above them is opened directly.
export const unstable_settings = { anchor: 'developer/(tabs)' };

export default function DeveloperRootLayout() {
  const theme = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.pageBg } }}>
      <Stack.Screen name="developer/(tabs)" />
      {/* The student card (94 R4) is one screen with four pages: switching a page is not a transition. */}
      <Stack.Screen name="developer/students/[studentId]/index" options={{ animation: 'none' }} />
      <Stack.Screen name="developer/students/[studentId]/review" options={{ animation: 'none' }} />
      <Stack.Screen name="developer/students/[studentId]/assign" options={{ animation: 'none' }} />
      <Stack.Screen name="developer/students/[studentId]/lessons" options={{ animation: 'none' }} />
    </Stack>
  );
}
