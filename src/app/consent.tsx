// `auth.terms` — thin route: the rules of the platform a teacher and a developer accept once (100 §8.1). The root layout mounts it instead of the
// role's tree while `legal.gate` is «accept».
import { TermsScreen } from '@/screens/shell';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function TermsRoute() {
  return <TermsScreen />;
}
