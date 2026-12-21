// `developer.accounts` — thin route: reads the params and renders the screen. `?activity=inactive` is the
// statistics' «gone» link (93-sync-developer §3.5).
import { useLocalSearchParams } from 'expo-router';

import { accountsActivityParam } from '@/navigation/routes';
import { DeveloperAccountsScreen } from '@/screens/developer/DeveloperAccountsScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function DeveloperAccountsRoute() {
  const { activity } = useLocalSearchParams<{ activity?: string }>();
  return <DeveloperAccountsScreen activity={accountsActivityParam(activity)} />;
}
