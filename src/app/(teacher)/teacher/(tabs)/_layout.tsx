// TEACHER — five tabs, every one in the dock (docs/spec/92-sync-contract.md §4): обзор · темы · ученики ·
// занятия · расписание. «Звонки» is the second page of «ученики» (the header switch), not a tab.
import { Tabs } from 'expo-router/js-tabs';

import { useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

// «обзор» is the role home; named explicitly so the first tab never depends on the route sort order
// (a deep entry above the tabs goes back here).
export const unstable_settings = { anchor: '(home)' };

export default function TeacherTabsLayout() {
  const theme = useTheme();
  return (
    // The dock is one overlay for the whole app (`DockHost`), not this navigator's tab bar.
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.colors.pageBg } }} tabBar={() => null}>
      <Tabs.Screen name="(home)" />
      <Tabs.Screen name="topics" />
      <Tabs.Screen name="(students)" />
      <Tabs.Screen name="(planner)" />
      <Tabs.Screen name="schedule" />
    </Tabs>
  );
}
