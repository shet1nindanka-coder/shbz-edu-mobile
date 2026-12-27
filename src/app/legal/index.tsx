// `legal.index` — thin route: the four legal documents. Open to everybody, signed in or not (100 §8.2).
import { LegalIndexScreen } from '@/screens/legal';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function LegalIndexRoute() {
  return <LegalIndexScreen />;
}
