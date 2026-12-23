import { View } from 'react-native';

import { format, useI18n } from '@/i18n';
import { useNowTick } from '@/services/clock';
import { makeStyles } from '@/theme';
import { ProgressBar, Text } from '@/ui';

import { shortDateTime, type BudgetRow } from './logic';

/**
 * «Дневные бюджеты ИИ» (91-sync-developer C5; the site's first block of «Статус»): the four bucket counters
 * that really decide a refusal — homework checks, lesson submissions, plans (with homework edits) and
 * portraits — a name, «used / limit», a bar and the site's note each. The counter turns red when the
 * budget is used up. When the counters reset is said once, as a short date in the device zone. The caller puts the block
 * into a card or a panel.
 */
export function BudgetsBlock({ budgets }: { budgets: readonly BudgetRow[] }) {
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
          {format(t.budgetsReset, { time: shortDateTime(first.resetAt, now, locale, zone) })}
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
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  budgets: { gap: t.space.lg },
  header: { gap: t.space.xxs },
  budget: { gap: t.space.xs },
  top: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space.md },
  name: { flexShrink: 1 },
  // The counter stays on one line; a long budget name wraps instead.
  value: { flexShrink: 0 },
}));
