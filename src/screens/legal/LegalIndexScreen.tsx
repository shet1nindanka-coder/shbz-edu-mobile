import { useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import type { LegalDocument, LegalDocumentSlug } from '@/api/types';
import { useChosenRow } from '@/components/chosen-row';
import { LegalDocumentView } from '@/components/legal';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { formatDayMonth } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { RECOMMENDATION_NOTICE } from '@/lib/legal/documents/recommendations';
import { useAppNavigation } from '@/navigation';
import { useSession } from '@/providers';
import { DetailAppBar } from '@/screens/shell';
import { makeStyles, useTheme } from '@/theme';
import { ListCard, ListRow, LoadingState, Panel, Panels, PressableScale, Screen, Text } from '@/ui';

import { LanguageNote } from './language-note';
import { OperatorCard } from './operator-card';
import { documentOf, useLegalDocuments, useVersionText } from './use-legal-documents';

/** What a tablet shows beside the list before anybody has pressed a row. */
const FIRST: LegalDocumentSlug = 'privacy';

/**
 * `legal.index` — «Документы» (100 §8.2, file C §2.3; the site's `/legal`): the four legal documents with their versions, who runs the platform, and
 * the phrase about the recommendations, which is prescribed word for word and in Russian. Of the rules a teacher and the developer read when they have
 * accepted them. Open to everybody: from the sign-in, the rules, the profile and by a link.
 *
 * A tablet has the text of the chosen document beside the list; a phone opens it over the list. The window became narrow: the row whose text stood there
 * keeps its fill (`useChosenRow`).
 */
export function LegalIndexScreen() {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.legal;
  const navigation = useAppNavigation();
  const { legal } = useSession();
  const documents = useLegalDocuments();
  const versionText = useVersionText();
  const [picked, setPicked] = useState<LegalDocumentSlug | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const chosen = useChosenRow(picked, scrollRef, scrollRef);

  const openDocument = (slug: LegalDocumentSlug) => {
    chosen.unmark();
    if (theme.tablet) setPicked(slug);
    else navigation.open({ screen: 'legal.document', slug });
  };
  const shownSlug = theme.tablet ? (picked ?? FIRST) : chosen.markedId;
  const captionOf = (document: LegalDocument) =>
    document.slug === 'terms' && legal.termsAcceptedAt ? format(t.settings.termsAcceptedAt, { date: formatDayMonth(legal.termsAcceptedAt, locale, zone) }) : versionText(document);

  const { data } = documents;
  const page = data ? (
    <>
      <LanguageNote />
      <ListCard accessibilityLabel={t.title} testID="legal-list">
        {data.documents.map((document) => (
          <ListRow
            key={document.slug}
            title={t.documents[document.slug]}
            titleLines={2}
            subtitle={captionOf(document)}
            // What it is about is said, not written: the names say it to the eye.
            accessibilityLabel={`${t.documents[document.slug]}. ${captionOf(document)}`}
            accessibilityHint={document.summary}
            inset={theme.tablet ? theme.space.sm : undefined}
            style={theme.tablet ? [styles.panelRow, document.slug === shownSlug ? styles.chosen : null] : null}
            selected={document.slug === shownSlug}
            // A line would bend around the corners of the fill.
            divider={!(theme.tablet && document.slug === shownSlug)}
            chevron={!theme.tablet}
            onPress={() => openDocument(document.slug)}
            testID={`legal-row-${document.slug}`}
          />
        ))}
      </ListCard>
      <OperatorCard operator={data.operator} />
      <PressableScale
        accessibilityRole="link"
        accessibilityLabel={RECOMMENDATION_NOTICE}
        onPress={() => openDocument('recommendations')}
        scaleTo={1}
        pressedStyle={styles.pressed}
        style={styles.notice}
        testID="legal-recommendations"
      >
        <Text variant="caption" color="textMuted" accessibilityLanguage="ru" style={styles.noticeText}>
          {RECOMMENDATION_NOTICE}
        </Text>
      </PressableScale>
    </>
  ) : loadFailureOf(documents) ? (
    <LoadFailure query={documents} testID="legal-error" />
  ) : (
    <LoadingState variant="list" count={4} accessibilityLabel={m.common.a11y.loading} testID="legal-loading" />
  );

  const header = <DetailAppBar title={t.title} />;
  const beside = theme.tablet ? documentOf(data?.documents, picked ?? FIRST) : null;
  if (!theme.tablet || !data) {
    return (
      <Screen testID="legal-screen" dock={false} header={header} scrollRef={scrollRef}>
        {page}
      </Screen>
    );
  }
  return (
    <Screen testID="legal-screen" dock={false} header={header} scroll={false} maxWidth="full">
      <Panels>
        <Panel weight={2} scrollRef={scrollRef} testID="legal-panel-list">
          {page}
        </Panel>
        {beside ? (
          // Another document begins at its top.
          <Panel
            key={beside.slug}
            weight={3}
            header={
              <View style={styles.head}>
                <Text variant="sectionTitle" accessibilityRole="header" accessibilityLanguage="ru">
                  {beside.title}
                </Text>
                <Text variant="small" color="textMuted">
                  {versionText(beside)}
                </Text>
              </View>
            }
            testID="legal-panel-document"
          >
            <LegalDocumentView document={beside} onOpenDocument={openDocument} />
          </Panel>
        ) : null}
      </Panels>
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  // The fill of the chosen one is a rounded tile, its words on the edge of the panel's text.
  panelRow: { marginHorizontal: -t.space.sm },
  chosen: { borderRadius: t.radii.md },
  head: { gap: t.space.xxxs },
  notice: { minHeight: t.sizes.minTouch, justifyContent: 'center' },
  noticeText: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
}));
