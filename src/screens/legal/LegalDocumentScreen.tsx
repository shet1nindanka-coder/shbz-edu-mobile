import { LegalDocumentView } from '@/components/legal';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { legalDocument } from '@/lib/legal';
import type { LegalDocumentSlug } from '@/lib/legal/types';
import { useAppNavigation } from '@/navigation';
import { DetailAppBar } from '@/screens/shell';
import { Card, LoadingState, Screen } from '@/ui';

import { LanguageNote } from './language-note';
import { documentOf, useLegalDocuments, useVersionText } from './use-legal-documents';

/**
 * `legal.document` (100 §8.2, file C §2.3; the site's `/legal/[slug]`): one legal document, whole and word for word, with its version. The name and the
 * text are Russian in both languages. A link of the text to another document opens it over this one, back returns.
 *
 * The consent opens from the app when the server has not been read: the student is asked about these very words, without a connection too.
 */
export function LegalDocumentScreen({ slug }: { slug: LegalDocumentSlug }) {
  const { m } = useI18n();
  const navigation = useAppNavigation();
  const documents = useLegalDocuments();
  const versionText = useVersionText();
  const bundled = legalDocument(slug);
  const document = documentOf(documents.data?.documents, slug) ?? (slug === 'consent' ? bundled : null);
  return (
    <Screen testID="legal-document-screen" dock={false} header={<DetailAppBar title={bundled.short} subtitle={document ? versionText(document) : undefined} />}>
      <LanguageNote />
      {document ? (
        <Card>
          <LegalDocumentView document={document} onOpenDocument={(next) => navigation.open({ screen: 'legal.document', slug: next })} />
        </Card>
      ) : loadFailureOf(documents) ? (
        <LoadFailure query={documents} testID="legal-document-error" />
      ) : (
        <LoadingState variant="cards" accessibilityLabel={m.common.a11y.loading} testID="legal-document-loading" />
      )}
    </Screen>
  );
}
