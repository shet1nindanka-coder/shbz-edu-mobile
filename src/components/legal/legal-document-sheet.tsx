import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { formatDayKey } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { legalDocument } from '@/lib/legal';
import type { LegalDocumentSlug } from '@/lib/legal/types';
import { makeStyles } from '@/theme';
import { BottomSheet, LoadingState, markNoEnter } from '@/ui';

import { LegalDocumentView } from './legal-document-view';
import { legalTypography } from './legal-typography';

export type LegalDocumentSheetProps = {
  /** Which document; `null` closes the sheet. */
  slug: LegalDocumentSlug | null;
  onClose: () => void;
};

/**
 * A legal document in a window over another window (100 §5.1): the full text of the consent from the window that asks for it. What was begun stays
 * under it. A link of the text to another document is opened in the same window; «‹ Назад» stands over the title, in sight on every screen of the text,
 * and returns to the very place the link was pressed at (round 9: it was grey text at the top of nine screens, and the consent began anew). ✕ closes all.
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
  const [further, setFurther] = useState<readonly { slug: LegalDocumentSlug; /** Where the document under it was left. */ from: number }[]>([]);
  // Where the one that is shown begins: 0, or the place it was left at. `offset` — where it is now, read by the press of a link alone.
  const [start, setStart] = useState(0);
  const offset = useRef(0);
  const begin = (at: number) => {
    offset.current = at;
    setStart(at);
  };
  if (slug !== null && slug !== first) {
    setFirst(slug);
    setFurther([]);
    setStart(0);
  }
  const shown = further.at(-1)?.slug ?? first;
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
      onClosed={() => {
        setFurther([]);
        begin(0);
      }}
      closeLabel={m.common.actions.close}
      title={dict.legal.documents[shown]}
      subtitle={document ? legalTypography(format(dict.legal.version, { date: formatDayKey(document.version, 'fullDate', locale) ?? document.version })) : undefined}
      back={
        further.length > 0
          ? {
              label: m.common.back,
              onPress: () => {
                begin(further.at(-1)?.from ?? 0);
                setFurther(further.slice(0, -1));
              },
              testID: 'legal-document-back',
            }
          : undefined
      }
      scrollKey={`${shown}-${further.length}`}
      scrollStart={start}
      onScrolled={(at) => {
        offset.current = at;
      }}
      testID="legal-document-sheet"
    >
      {document ? (
        <LegalDocumentView
          document={document}
          onOpenDocument={(next) => {
            setFurther([...further, { slug: next, from: offset.current }]);
            begin(0);
          }}
        />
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
  state: { paddingTop: t.space.sm },
}));

markNoEnter(LegalDocumentSheet);
