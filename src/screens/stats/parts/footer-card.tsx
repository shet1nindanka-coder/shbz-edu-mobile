import { View } from 'react-native';

import { StatBox } from '@/components/stat-box';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Card, Text, TextButton, useInsideSurface } from '@/ui';

import type { FooterView } from '../logic';

export type FooterCardProps = {
  view: FooterView;
  /** «Журнал»: the AI section of the journal for the same period. */
  onJournal: () => void;
};

/** AI and the bank, the last and quietest card: two figures, the failures, how much of the bank has a condition and an answer. */
export function FooterCard({ view, onJournal }: FooterCardProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.statistics.more;
  // Inside a tablet panel the panel already is the card: the figures are its soft panels (two floors only).
  const inside = useInsideSurface();
  const content = (
    <>
      <View style={styles.row}>
        {view.runs === null ? null : (
          <StatBox
            caption={m.stats.footer.aiRuns}
            value={String(view.runs)}
            valueSuffix={view.cost ?? undefined}
            accessibilityLabel={view.aiSentence}
            style={styles.box}
            testID="stats-footer-ai"
          />
        )}
        <StatBox caption={m.stats.footer.bank} value={String(view.bankTotal)} accessibilityLabel={view.bankSentence} style={styles.box} testID="stats-footer-bank" />
      </View>
      <View style={styles.lines}>
        {view.aiLine ? (
          <Text variant="small" color="textMuted" testID="stats-footer-ai-line">
            {view.aiLine}
          </Text>
        ) : null}
        <Text variant="small" color="textMuted" testID="stats-footer-bank-line">
          {view.bankLine}
        </Text>
      </View>
      <TextButton label={t.aiJournal} onPress={onJournal} style={styles.link} testID="stats-footer-journal" />
    </>
  );
  return inside ? (
    <View style={styles.card} testID="stats-footer">
      {content}
    </View>
  ) : (
    <Card style={styles.card} testID="stats-footer">
      {content}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
  // The figures stand on one line, whichever name takes two.
  box: { flexGrow: 1, flexBasis: '40%', minWidth: 0, justifyContent: 'space-between' },
  lines: { gap: t.space.xxs },
  link: { alignSelf: 'flex-start' },
}));
