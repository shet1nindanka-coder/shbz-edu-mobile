import { useRef, useState } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import type { LegalDocument, LegalDocumentSlug } from '@/api/types';
import { useChosenRow } from '@/components/chosen-row';
import { LegalDocumentView, legalTypography, useLegalSections } from '@/components/legal';
import { LoadFailure, loadFailureOf } from '@/components/load-failure';
import { formatDayMonth } from '@/domain/dates';
import { keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { RECOMMENDATION_NOTICE } from '@/lib/legal/documents/recommendations';
import { useAppNavigation } from '@/navigation';
import { useSession } from '@/providers';
import { DetailAppBar } from '@/screens/shell';
import { makeStyles, useTheme } from '@/theme';
import { ListCard, ListRow, LoadingState, Panel, Panels, PressableScale, Screen, Text, accessibilityLabelOf } from '@/ui';

import { LanguageNote } from './language-note';
import { OperatorCard } from './operator-card';
import { documentOf, useLegalDocuments, useVersionText } from './use-legal-documents';

/** What a tablet shows beside the list before anybody has pressed a row. */
const FIRST: LegalDocumentSlug = 'privacy';

/**
 * `legal.index` — «Документы» (100 §8.2, file C §2.3; the site's `/legal`): the four legal documents with their versions, who runs the platform, and
 * the phrase about the recommendations, which is prescribed word for word and in Russian. While all four have one date it is said once, under the list: four
 * equal lines told nothing apart (round 9). Of the rules a teacher and the developer always read when they have accepted them. Open to everybody: from the
 * sign-in, the rules, the profile and by a link.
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
  const { data } = documents;
  const oneVersion = data !== undefined && new Set(data.documents.map(({ version }) => version)).size === 1;
  const acceptedOn = legal.termsAcceptedAt ? formatDayMonth(legal.termsAcceptedAt, locale, zone) : null;
  const acceptedOf = ({ slug }: LegalDocument) => (slug === 'terms' ? acceptedOn : null);
  const captionOf = (document: LegalDocument) => {
    const on = acceptedOf(document);
    return [oneVersion ? null : versionText(document), on && keepTogether(format(m.common.legal.accepted, { date: on }))].filter(Boolean).join(' · ') || undefined;
  };
  // Whole sentences, the version always among them: the line under the list is not heard with a row.
  const spokenOf = (document: LegalDocument) => {
    const on = acceptedOf(document);
    return accessibilityLabelOf([t.documents[document.slug], versionText(document), on && format(t.settings.termsAcceptedAt, { date: on })], '. ').replaceAll('.. ', '. ');
  };

  const documentRef = useRef<ScrollViewInstance>(null);
  const beside = theme.tablet ? documentOf(data?.documents, picked ?? FIRST) : null;
  const { button, sheet, sectionRef } = useLegalSections(beside, documentRef);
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
            subtitleLines={2}
            // What it is about is said, not written: the names say it to the eye.
            accessibilityLabel={spokenOf(document)}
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
      {oneVersion && data.documents[0] ? (
        <Text variant="small" color="textMuted" aria-hidden accessibilityElementsHidden importantForAccessibility="no" testID="legal-version">
          {versionText(data.documents[0])}
        </Text>
      ) : null}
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
          {legalTypography(RECOMMENDATION_NOTICE)}
        </Text>
      </PressableScale>
    </>
  ) : loadFailureOf(documents) ? (
    <LoadFailure query={documents} testID="legal-error" />
  ) : (
    <LoadingState variant="list" count={4} accessibilityLabel={m.common.a11y.loading} testID="legal-loading" />
  );

  // Whose documents they are: the page is opened from the sign-in and by a link, where nothing else says it. The words of the logo.
  const header = <DetailAppBar title={t.title} subtitle={dict.brand.name} />;
  if (!theme.tablet || !data) {
    return (
      <>
        <Screen testID="legal-screen" dock={false} header={header} scrollRef={scrollRef}>
          {page}
        </Screen>
        {sheet}
      </>
    );
  }
  return (
    <>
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
              scrollRef={documentRef}
              header={
                <View style={styles.head}>
                  <View style={styles.headTexts}>
                    <Text variant="sectionTitle" accessibilityRole="header" accessibilityLanguage="ru">
                      {beside.title}
                    </Text>
                    <Text variant="small" color="textMuted">
                      {versionText(beside)}
                    </Text>
                  </View>
                  {button}
                </View>
              }
              testID="legal-panel-document"
            >
              <LegalDocumentView document={beside} onOpenDocument={openDocument} sectionRef={sectionRef} />
            </Panel>
          ) : null}
        </Panels>
      </Screen>
      {sheet}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  // The fill of the chosen one is a rounded tile, its words on the edge of the panel's text.
  panelRow: { marginHorizontal: -t.space.sm },
  chosen: { borderRadius: t.radii.md },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.md },
  headTexts: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  notice: { minHeight: t.sizes.minTouch, justifyContent: 'center' },
  noticeText: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
}));
