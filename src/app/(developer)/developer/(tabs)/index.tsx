// `/developer` — only a redirect to the role home «темы» (the site rewrites `/developer` to `/teacher`,
// whose role guard sends a developer to `/developer/topics`). Without this file the bare section URL
// matched the first page of a tab group (`(accounts)` → «Звонки») instead of the role home.
import { Redirect, type Href } from 'expo-router';

import { homeHref } from '@/navigation';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function DeveloperRootRedirect() {
  return <Redirect href={homeHref('DEVELOPER') as Href} />;
}
