// DEVELOPER — five tabs in site order (docs/spec/92-sync-contract.md §4): темы · аккаунты · занятия ·
// расписание · дев-панель. «Звонки» is the second page of «аккаунты»; the journal and the statistics are
// pages of «дев-панель».
import { Tabs } from 'expo-router/js-tabs';

import { useTheme } from '@/theme';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

// «темы» is the role home (roleHome). Without it the navigator would start on the first route name by sort
// order: a deep entry into a screen above the tabs went back there.
export const unstable_settings = { anchor: 'topics' };

export default function DeveloperTabsLayout() {
  const theme = useTheme();
  return (
    // The dock is one overlay for the whole app (`DockHost`), not this navigator's tab bar.
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: theme.colors.pageBg } }} tabBar={() => null}>
      <Tabs.Screen name="topics" />
      <Tabs.Screen name="(accounts)" />
      <Tabs.Screen name="(planner)" />
      <Tabs.Screen name="schedule" />
      <Tabs.Screen name="panel" />
    </Tabs>
  );
}
