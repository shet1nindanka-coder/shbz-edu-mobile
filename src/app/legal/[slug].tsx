// `legal.document` — thin route: one legal document. An old address of the site leads to its new document, an unknown one is «not found».
import { useLocalSearchParams } from 'expo-router';

import { legalSlugParam } from '@/navigation/routes';
import { LegalDocumentScreen } from '@/screens/legal';
import { NotFoundScreen } from '@/screens/shell';

export { RouteErrorBoundary as ErrorBoundary } from '@/screens/shell';

export default function LegalDocumentRoute() {
  const slug = legalSlugParam(useLocalSearchParams<{ slug?: string }>().slug);
  return slug === null ? <NotFoundScreen /> : <LegalDocumentScreen slug={slug} />;
}
