import { View } from 'react-native';

import type { AiUsageSummary } from '@/api/types';
import { useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Text } from '@/ui';

import { aiUsageRows } from '../logic';
import { StatsCard } from './stats-card';

/**
 * «ИИ за 30 дней» (site: the table of «Метрики платформы»): per kind of task — runs, failures (red when
 * there are any) and cost, then «Всего». The site's explainer (pricing by the model of the call, the
 * shortlist inside the plan's cost) is the one hint of the card.
 */
export function AiUsageCard({ usage }: { usage: AiUsageSummary }) {
  const styles = useStyles();
  const { locale, dict } = useI18n();
  const t = dict.planner.statistics;
  const rows = aiUsageRows(usage, t, locale);

  return (
    <StatsCard title={t.aiUsageTitle} testID="stats-ai-usage">
      {rows.length === 0 ? (
        <Text variant="small" color="textMuted" testID="stats-ai-usage-empty">
          {t.aiNone}
        </Text>
      ) : (
        <View>
          <View style={styles.row} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Text variant="caption" color="textMuted" style={styles.label}>
              {t.aiKind}
            </Text>
            <Text variant="caption" color="textMuted" style={styles.number}>
              {t.aiRuns}
            </Text>
            <Text variant="caption" color="textMuted" style={styles.number}>
              {t.aiFailed}
            </Text>
            <Text variant="caption" color="textMuted" style={styles.cost}>
              {t.aiCost}
            </Text>
          </View>
          {rows.map((row) => {
            const total = row.key === 'total';
            const spoken = [
              row.label,
              `${t.aiRuns}: ${row.runs}`,
              row.failed !== null ? `${t.aiFailed}: ${row.failed}` : null,
              `${t.aiCost}: ${row.cost}`,
            ]
              .filter(Boolean)
              .join(', ');
            return (
              <View
                key={row.key}
                style={[styles.row, styles.divider]}
                accessible
                accessibilityLabel={spoken}
                testID={`stats-ai-usage-${row.key}`}
              >
                <Text variant={total ? 'bodyStrong' : 'body'} style={styles.label} numberOfLines={2}>
                  {row.label}
                </Text>
                <Text variant={total ? 'bodyStrong' : 'body'} tabular style={styles.number}>
                  {row.runs}
                </Text>
                <Text variant="body" tabular color={row.failed ? 'redText' : 'textMuted'} style={styles.number}>
                  {row.failed === null ? '' : String(row.failed)}
                </Text>
                <Text variant={total ? 'bodyStrong' : 'body'} tabular style={styles.cost} numberOfLines={1}>
                  {row.cost}
                </Text>
              </View>
            );
          })}
        </View>
      )}
      {rows.length > 0 ? (
        <Hint>
          <Text variant="small" color="textMuted">
            {t.aiExplainer}
          </Text>
        </Hint>
      ) : null}
    </StatsCard>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, paddingVertical: t.space.sm },
  divider: { borderTopWidth: t.borders.hairline, borderTopColor: t.colors.rowBorder },
  label: { flex: 1, minWidth: 0 },
  number: { width: 56, textAlign: 'right' },
  cost: { minWidth: 72, textAlign: 'right' },
}));
