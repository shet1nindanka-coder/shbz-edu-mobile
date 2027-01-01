import { useState, type Ref } from 'react';
import { View, type ViewInstance } from 'react-native';

import type { LegalBlock, LegalCard, LegalDocument, LegalDocumentSlug } from '@/lib/legal/types';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

import { LegalText } from './legal-text';
import { legalTypography } from './legal-typography';

export type LegalDocumentViewProps = {
  document: LegalDocument;
  /** A link inside the text to another document: the screen pushes it, a sheet shows it in the same window. */
  onOpenDocument: (slug: LegalDocumentSlug) => void;
  /** The place of each section, for a list of them (`useLegalSections`). */
  sectionRef?: (index: number) => Ref<ViewInstance>;
};

/** «3. Нейросеть»: the sections number themselves. */
export const sectionTitle = (document: LegalDocument, index: number): string => `${index + 1}. ${document.sections[index]?.title ?? ''}`;

/**
 * The text of a legal document, whole and word for word (site `components/legal-document-view.tsx`): the sections number themselves — «1.», their
 * paragraphs «1.1.» —, lists, cards «label — text» of the policy, in two columns where the document itself has the room (a panel of a tablet may be as
 * narrow as a phone). At most 720 wide. Always Russian, also in the English interface: a screen reader is told so.
 */
export function LegalDocumentView({ document, onOpenDocument, sectionRef }: LegalDocumentViewProps) {
  const styles = useStyles();
  const [wide, setWide] = useState(false);
  return (
    <View style={styles.document} onLayout={(event) => setWide(event.nativeEvent.layout.width >= TWO_COLUMNS_FROM)} testID={`legal-document-${document.slug}`}>
      {document.preamble?.map((block, index) => <Block key={`preamble-${index}`} block={block} wide={wide} onOpenDocument={onOpenDocument} />)}
      {document.sections.map((section, sectionIndex) => (
        <View key={section.title} ref={sectionRef?.(sectionIndex)} style={styles.section} testID={`legal-section-${sectionIndex + 1}`}>
          <Text variant="cardTitle" accessibilityRole="header" accessibilityLanguage="ru" selectable>
            {legalTypography(sectionTitle(document, sectionIndex))}
          </Text>
          {section.blocks.map((block, blockIndex) => (
            <Block key={blockIndex} block={block} wide={wide} number={paragraphNumber(section.blocks, sectionIndex, blockIndex)} onOpenDocument={onOpenDocument} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** «2.3.» — only paragraphs are counted. */
function paragraphNumber(blocks: readonly LegalBlock[], sectionIndex: number, blockIndex: number): string | undefined {
  if (typeof blocks[blockIndex] !== 'string') return undefined;
  return `${sectionIndex + 1}.${blocks.slice(0, blockIndex + 1).filter((block) => typeof block === 'string').length}.`;
}

function Block({ block, wide, number, onOpenDocument }: { block: LegalBlock; wide: boolean; number?: string; onOpenDocument: (slug: LegalDocumentSlug) => void }) {
  const styles = useStyles();
  if (typeof block === 'string') {
    return (
      <LegalText number={number} onOpenDocument={onOpenDocument}>
        {block}
      </LegalText>
    );
  }
  if ('list' in block) {
    return (
      <View style={styles.list}>
        {block.list.map((item) => (
          <View key={item} style={styles.item}>
            <Text color="textMuted" aria-hidden accessibilityElementsHidden importantForAccessibility="no">
              •
            </Text>
            <View style={styles.itemText}>
              <LegalText onOpenDocument={onOpenDocument}>{item}</LegalText>
            </View>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.cards}>
      {block.cards.map((card) => (
        <CardBlock key={card.title} card={card} wide={wide} onOpenDocument={onOpenDocument} />
      ))}
    </View>
  );
}

/** A purpose, a recipient: in a narrow document the label stands over its text, in a wide one beside it — the eye goes down one line. */
function CardBlock({ card, wide, onOpenDocument }: { card: LegalCard; wide: boolean; onOpenDocument: (slug: LegalDocumentSlug) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Text variant="bodyBold" accessibilityLanguage="ru" selectable>
        {legalTypography(card.title)}
      </Text>
      {card.rows.map(({ label, text }) => (
        <View key={label} style={wide ? styles.rowWide : styles.row}>
          <Text variant="small" color="textMuted" accessibilityLanguage="ru" selectable style={wide ? styles.labelWide : null}>
            {legalTypography(label)}
          </Text>
          <View style={wide ? styles.itemText : null}>
            <LegalText onOpenDocument={onOpenDocument}>{text}</LegalText>
          </View>
        </View>
      ))}
    </View>
  );
}

const MAX_WIDTH = 720;
/** The width of the document, not of the window: beside the list an iPad on its side left the text 250 points and its labels 140 of them. */
const TWO_COLUMNS_FROM = 560;
const LABEL_WIDTH = 140;

const useStyles = makeStyles((t) => ({
  document: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', gap: t.space.sm },
  section: { gap: t.space.xs, marginTop: t.space.md },
  list: { gap: t.space.xs },
  item: { flexDirection: 'row', gap: t.space.xs },
  itemText: { flex: 1, minWidth: 0 },
  cards: { gap: t.space.sm, marginVertical: t.space.xxs },
  card: { gap: t.space.xs, padding: t.space.md, borderRadius: t.radii.md, borderWidth: t.borders.hairline, borderColor: t.colors.line2 },
  row: { gap: t.space.xxxs },
  rowWide: { flexDirection: 'row', gap: t.space.md },
  labelWide: { width: LABEL_WIDTH },
}));
