// `shell.settings` — thin route. `?passwordWeak=1`: the «Имя и пароль» sheet opens with the request to change the password.
import { useLocalSearchParams } from 'expo-router';

import { passwordWeakParam } from '@/navigation/routes';
import { SettingsScreen } from '@/screens/shell';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function SettingsRoute() {
  const { passwordWeak } = useLocalSearchParams<{ passwordWeak?: string }>();
  return <SettingsScreen passwordWeak={passwordWeakParam(passwordWeak)} />;
}
