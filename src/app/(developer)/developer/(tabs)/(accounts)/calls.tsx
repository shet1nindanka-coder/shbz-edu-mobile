// `calls.list` — thin route: reads the params and renders the screen (`?studentId`, `?scope=all`).
import { useLocalSearchParams } from 'expo-router';

import { callsScopeParam, stringParam } from '@/navigation/routes';
import { CallsListScreen } from '@/screens/calls/CallsListScreen';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function DeveloperCallsRoute() {
  const { studentId, scope } = useLocalSearchParams<{ studentId?: string; scope?: string }>();
  return <CallsListScreen studentId={stringParam(studentId)} scope={callsScopeParam(scope)} />;
}
