import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { formatDayKey } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { legalDocument } from '@/lib/legal';
import type { LegalDocumentSlug } from '@/lib/legal/types';
import { makeStyles } from '@/theme';
import { BottomSheet, LoadingState, TextButton, markNoEnter } from '@/ui';

import { LegalDocumentView } from './legal-document-view';

export type LegalDocumentSheetProps = {
  /** Which document; `null` closes the sheet. */
  slug: LegalDocumentSlug | null;
  onClose: () => void;
};

/**
 * A legal document in a window over another window (100 §5.1): the full text of the consent from the window that asks for it. What was begun stays
 * under it. A link of the text to another document is opened in the same window, «Назад» returns.
 *
 * The consent is always the one of the app: its version goes with the answer (100 R8), and it opens without a connection. The others are the server's
 * alone, as on `legal.document`: they name its settings, and under the same date the app's own copy gave another term of keeping the photos.
 */
export function LegalDocumentSheet({ slug, onClose }: LegalDocumentSheetProps) {
  const styles = useStyles();
  const api = useApi();
  const { dict, m, locale } = useI18n();
  // Kept while the sheet leaves, or its text would vanish before it does.
  const [first, setFirst] = useState(slug);
  const [further, setFurther] = useState<readonly LegalDocumentSlug[]>([]);
  if (slug !== null && slug !== first) {
    setFirst(slug);
    setFurther([]);
  }
  const shown = further.at(-1) ?? first;
  const documents = useQuery({
    queryKey: qk('shell', 'getLegalDocuments'),
    queryFn: () => api.shell.getLegalDocuments(),
    enabled: slug !== null && shown !== 'consent',
  });
  if (shown === null) return null;
  const document = shown === 'consent' ? legalDocument(shown) : documents.data?.documents.find((entry) => entry.slug === shown);
  return (
    <BottomSheet
      visible={slug !== null}
      onClose={onClose}
      onClosed={() => setFurther([])}
      closeLabel={m.common.actions.close}
      title={dict.legal.documents[shown]}
      subtitle={document ? format(dict.legal.version, { date: formatDayKey(document.version, 'fullDate', locale) ?? document.version }) : undefined}
      // Another document begins at its top.
      scrollKey={`${shown}-${further.length}`}
      testID="legal-document-sheet"
    >
      {further.length > 0 ? <TextButton label={m.common.back} tone="muted" onPress={() => setFurther(further.slice(0, -1))} testID="legal-document-back" /> : null}
      {document ? (
        <LegalDocumentView document={document} onOpenDocument={(next) => setFurther([...further, next])} />
      ) : (
        <View style={styles.state}>
          {loadFailureOf(documents) ? (
            <LoadFailure query={documents} testID="legal-document-error" />
          ) : (
            <LoadingState variant="cards" accessibilityLabel={m.common.a11y.loading} testID="legal-document-loading" />
          )}
        </View>
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  // Off «Назад» over it.
  state: { paddingTop: t.space.sm },
}));

markNoEnter(LegalDocumentSheet);
