import { View } from 'react-native';

import type { LegalBlock, LegalCard, LegalDocument, LegalDocumentSlug } from '@/lib/legal/types';
import { makeStyles, useTheme } from '@/theme';
import { Text } from '@/ui';

import { LegalText } from './legal-text';

export type LegalDocumentViewProps = {
  document: LegalDocument;
  /** A link inside the text to another document: the screen pushes it, a sheet shows it in the same window. */
  onOpenDocument: (slug: LegalDocumentSlug) => void;
};

/**
 * The text of a legal document, whole and word for word (site `components/legal-document-view.tsx`): the sections number themselves — «1.», their
 * paragraphs «1.1.» —, lists, cards «label — text» of the policy, in two columns on a tablet. At most 720 wide. Always Russian, also in the English
 * interface: a screen reader is told so.
 */
export function LegalDocumentView({ document, onOpenDocument }: LegalDocumentViewProps) {
  const styles = useStyles();
  return (
    <View style={styles.document} testID={`legal-document-${document.slug}`}>
      {document.preamble?.map((block, index) => <Block key={`preamble-${index}`} block={block} onOpenDocument={onOpenDocument} />)}
      {document.sections.map((section, sectionIndex) => (
        <View key={section.title} style={styles.section}>
          <Text variant="cardTitle" accessibilityRole="header" accessibilityLanguage="ru" selectable>
            {`${sectionIndex + 1}. ${section.title}`}
          </Text>
          {section.blocks.map((block, blockIndex) => (
            <Block key={blockIndex} block={block} number={paragraphNumber(section.blocks, sectionIndex, blockIndex)} onOpenDocument={onOpenDocument} />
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

function Block({ block, number, onOpenDocument }: { block: LegalBlock; number?: string; onOpenDocument: (slug: LegalDocumentSlug) => void }) {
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
        <CardBlock key={card.title} card={card} onOpenDocument={onOpenDocument} />
      ))}
    </View>
  );
}

/** A purpose, a recipient: on a phone the label stands over its text, on a tablet beside it — the eye goes down one line. */
function CardBlock({ card, onOpenDocument }: { card: LegalCard; onOpenDocument: (slug: LegalDocumentSlug) => void }) {
  const styles = useStyles();
  const theme = useTheme();
  return (
    <View style={styles.card}>
      <Text variant="bodyBold" accessibilityLanguage="ru" selectable>
        {card.title}
      </Text>
      {card.rows.map(({ label, text }) => (
        <View key={label} style={theme.tablet ? styles.rowWide : styles.row}>
          <Text variant="small" color="textMuted" accessibilityLanguage="ru" selectable style={theme.tablet ? styles.labelWide : null}>
            {label}
          </Text>
          <View style={theme.tablet ? styles.itemText : null}>
            <LegalText onOpenDocument={onOpenDocument}>{text}</LegalText>
          </View>
        </View>
      ))}
    </View>
  );
}

const MAX_WIDTH = 720;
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
