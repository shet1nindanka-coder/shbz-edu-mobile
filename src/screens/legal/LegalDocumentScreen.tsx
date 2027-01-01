import { useRef } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LegalDocumentView, useLegalSections } from '@/components/legal';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { useI18n } from '@/i18n';
import { legalDocument } from '@/lib/legal';
import type { LegalDocumentSlug } from '@/lib/legal/types';
import { useAppNavigation } from '@/navigation';
import { DetailAppBar } from '@/screens/shell';
import { makeStyles, useTheme } from '@/theme';
import { Card, LoadingState, Screen, useHiddenEdges } from '@/ui';

import { LanguageNote } from './language-note';
import { documentOf, useLegalDocuments, useVersionText } from './use-legal-documents';

/**
 * `legal.document` (100 §8.2, file C §2.3; the site's `/legal/[slug]`): one legal document, whole and word for word, with its version. The name and the
 * text are Russian in both languages. A link of the text to another document opens it over this one, back returns.
 *
 * The header stands and the text scrolls under it: «‹ Назад» was gone for nine screens, and nine test people looked for it (round 9). «Разделы» beside the
 * title leads to a section.
 *
 * The consent opens from the app when the server has not been read: the student is asked about these very words, without a connection too.
 */
export function LegalDocumentScreen({ slug }: { slug: LegalDocumentSlug }) {
  const styles = useStyles();
  const theme = useTheme();
  const { m } = useI18n();
  const navigation = useAppNavigation();
  const insets = useSafeAreaInsets();
  const documents = useLegalDocuments();
  const versionText = useVersionText();
  const bundled = legalDocument(slug);
  const document = documentOf(documents.data?.documents, slug) ?? (slug === 'consent' ? bundled : null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const { button, sheet, sectionRef } = useLegalSections(document, scrollRef, 'glass');
  const { above, handlers } = useHiddenEdges();
  return (
    <>
      <Screen
        testID="legal-document-screen"
        dock={false}
        scroll={false}
        padded={false}
        bottomInset={false}
        header={<DetailAppBar title={bundled.short} subtitle={document ? versionText(document) : undefined} right={button} />}
      >
        <View style={styles.edge}>{above ? <View style={styles.line} testID="legal-document-line" /> : null}</View>
        <ScrollView
          {...handlers}
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + theme.space.xl }]}
          showsVerticalScrollIndicator={false}
        >
          <LanguageNote />
          {document ? (
            <Card>
              <LegalDocumentView document={document} onOpenDocument={(next) => navigation.open({ screen: 'legal.document', slug: next })} sectionRef={sectionRef} />
            </Card>
          ) : loadFailureOf(documents) ? (
            <LoadFailure query={documents} testID="legal-document-error" />
          ) : (
            <LoadingState variant="cards" accessibilityLabel={m.common.a11y.loading} testID="legal-document-loading" />
          )}
        </ScrollView>
      </Screen>
      {sheet}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  scroll: { flex: 1 },
  content: { gap: t.space.block, paddingHorizontal: t.space.gutter },
  // Without a height: the line comes and goes, and nothing moves.
  edge: { height: 0, zIndex: 1 },
  line: { position: 'absolute', left: 0, right: 0, top: 0, height: t.borders.hairline, backgroundColor: t.colors.line2, pointerEvents: 'none' },
}));
