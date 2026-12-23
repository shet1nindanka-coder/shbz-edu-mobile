import { View } from 'react-native';

import { shortDateTime } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { useNowTick } from '@/services/clock';
import { makeStyles } from '@/theme';
import { ProgressBar, Text } from '@/ui';

import type { AiCostRow, BudgetRow } from './logic';

export type BudgetsBlockProps = {
  budgets: readonly BudgetRow[];
  /** What the runs cost, the last row of the block on «Статус»; the copy beside «Действия» has none. */
  cost?: AiCostRow;
};

/**
 * «Запуски ИИ сегодня» (91-sync-developer C5, 97-sync-developer §2.1): the four counters that really decide a refusal —
 * homework checks, lesson submissions, plans (with homework edits) and portraits — a name, «used / limit», a bar, and the
 * site's note where there is one. A counter turns red when it is used up. When they reset is said once, as a short date in
 * the device zone. Under them, after a hairline, what the runs cost: money, not a counter, so it has no bar. The caller puts
 * the block into a card or a panel.
 */
export function BudgetsBlock({ budgets, cost }: BudgetsBlockProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const now = useNowTick(60_000);
  const t = dict.planner.devPanel.status;
  const first = budgets[0];
  if (!first) return null;

  return (
    <View style={styles.budgets} testID="panel-budgets">
      <View style={styles.header}>
        <Text variant="sectionTitle" accessibilityRole="header">
          {t.budgetsTitle}
        </Text>
        <Text variant="small" color="textMuted" testID="panel-budgets-reset">
          {format(t.budgetsReset, { time: shortDateTime(first.resetAt, locale, zone, now) })}
        </Text>
      </View>
      {budgets.map((budget) => {
        const meta = t.budgets[budget.key];
        return (
          <View
            key={budget.key}
            accessible
            accessibilityLabel={format(m.developer.status.budgetA11y, { name: meta.label, used: budget.used, limit: budget.limit })}
            style={styles.budget}
            testID={`panel-budget-${budget.key}`}
          >
            <View style={styles.top}>
              <Text variant="bodyStrong" style={styles.name}>
                {meta.label}
              </Text>
              <Text variant="small" tabular numberOfLines={1} color={budget.state === 'out' ? 'redText' : 'textMuted'} style={styles.value}>
                {`${budget.used} / ${budget.limit}`}
              </Text>
            </View>
            <ProgressBar value={budget.percent} />
            {meta.hint ? (
              <Text variant="small" color="textMuted">
                {meta.hint}
              </Text>
            ) : null}
          </View>
        );
      })}
      {cost ? (
        <View accessible accessibilityLabel={`${t.aiCost}: ${cost.value}, ${cost.hint}`} style={styles.cost} testID="panel-ai-cost">
          <View style={styles.top}>
            <Text variant="bodyStrong" style={styles.name}>
              {t.aiCost}
            </Text>
            <Text variant="bodyStrong" tabular numberOfLines={1} style={styles.value}>
              {cost.value}
            </Text>
          </View>
          <Text variant="small" color="textMuted" tabular>
            {cost.hint}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  budgets: { gap: t.space.lg },
  header: { gap: t.space.xxs },
  budget: { gap: t.space.xs },
  cost: { gap: t.space.xxs, paddingTop: t.space.lg, borderTopWidth: t.borders.hairline, borderTopColor: t.colors.rowBorder },
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space.md },
  name: { flexShrink: 1 },
  // The counter stays on one line; a long budget name wraps instead.
  value: { flexShrink: 0 },
}));
