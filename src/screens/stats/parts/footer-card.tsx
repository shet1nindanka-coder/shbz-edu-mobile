import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { StatBox } from '@/components/stat-box';
import { makeStyles } from '@/theme';
import { Card, SectionCaption, Text, TextButton, useInsideSurface } from '@/ui';

import type { FooterView } from '../logic';

export type FooterCardProps = {
  view: FooterView;
  /** «Подробно — в журнале»: the AI section of the journal for the same period. */
  onJournal: () => void;
};

/**
 * «ИИ и банк номеров» (the site's footer line, 93-sync-developer §3.5.1): the AI runs with their cost and
 * the size of the bank as two figures, then the site's two sentences as muted lines and the journal link.
 */
export function FooterCard({ view, onJournal }: FooterCardProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.statistics.more;
  // Inside a tablet panel the panel already is the card: the figures are its soft panels (two floors only).
  const inside = useInsideSurface();
  const content = (
    <>
      <View style={styles.row}>
        <StatBox
          caption={m.stats.footer.aiRuns}
          value={String(view.runs)}
          valueSuffix={view.runs > 0 ? view.cost : undefined}
          accessibilityLabel={view.aiSentence}
          style={styles.box}
          testID="stats-footer-ai"
        />
        <StatBox
          caption={m.stats.footer.bank}
          value={String(view.bankTotal)}
          accessibilityLabel={view.bankLine}
          style={styles.box}
          testID="stats-footer-bank"
        />
      </View>
      <Text variant="small" color="textMuted" testID="stats-footer-ai-line">
        {view.aiLine}
      </Text>
      <Text variant="small" color="textMuted" testID="stats-footer-bank-line">
        {view.bankLine}
      </Text>
      {view.aiJournalNote ? (
        <Hint>
          <Text variant="small" color="textMuted">
            {t.aiJournalRows}
          </Text>
        </Hint>
      ) : null}
      <TextButton label={t.aiJournal} onPress={onJournal} style={styles.link} testID="stats-footer-journal" />
    </>
  );
  return (
    <View style={styles.block} testID="stats-footer">
      <SectionCaption>{t.title}</SectionCaption>
      {inside ? <View style={styles.card}>{content}</View> : <Card style={styles.card}>{content}</Card>}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.xs },
  card: { gap: t.space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
  box: { flexGrow: 1, flexBasis: '40%', minWidth: 0 },
  link: { alignSelf: 'flex-start' },
}));
