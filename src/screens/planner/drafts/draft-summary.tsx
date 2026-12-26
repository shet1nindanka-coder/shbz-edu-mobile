import { View } from 'react-native';

import type { HomeworkPlanListItem } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { MetricPill, Text } from '@/ui';

import { DraftCaption, useDraftFacts } from './draft-facts';
import { failedPicks, issuedToAll } from './drafts-logic';

export type DraftSummaryProps = {
  plan: HomeworkPlanListItem;
  /** The list's clock: the deadline is worded from it. */
  now: number;
};

/**
 * The selected draft in the panel next to the list (tablet): the same name and caption as its row, and what the list knows of
 * its state as figures with a one-word name — the problems of the only student, how many of several have the homework,
 * the AI selection, the failed picks (red). Only facts of the list item: the sets themselves live on the draft's board.
 */
export function DraftSummary({ plan, now }: DraftSummaryProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const names = m.planner.lessonsList;
  const board = dict.planner.homeworkPlans.board;
  const doneOf = m.common.numbers.doneOf;
  const facts = useDraftFacts(plan, now);
  const several = plan.participantsCount > 1;

  const figures = [
    // One student who has it: said in words by the board's own subtitle; here «Выдано 1/1» would be a riddle.
    plan.soloItemsCount ? <MetricPill key="tasks" label={board.tasks} value={plan.soloItemsCount} /> : null,
    several && plan.issuedCount > 0 ? <MetricPill key="issued" label={board.issued} value={format(doneOf, { done: plan.issuedCount, total: plan.participantsCount })} /> : null,
    several && plan.pendingCount > 0 ? <MetricPill key="selecting" label={names.selecting} value={format(doneOf, { done: plan.readyCount, total: plan.participantsCount })} /> : null,
    failedPicks(plan) > 0 ? <MetricPill key="errors" label={names.errors} value={plan.failedCount} tone="danger" /> : null,
  ].filter((figure) => figure !== null);

  return (
    <View style={styles.block} testID={`draft-summary-${plan.id}`}>
      <View style={styles.titles}>
        <Text variant="sectionTitle" accessibilityRole="header">
          {facts.title}
        </Text>
        <DraftCaption facts={facts} />
        {!several && issuedToAll(plan) ? (
          <Text variant="small" color="textMuted">
            {board.issued}
          </Text>
        ) : null}
        {!several && plan.pendingCount > 0 ? (
          <Text variant="small" color="textMuted">
            {dict.planner.homeworkPlans.list.selecting}
          </Text>
        ) : null}
      </View>
      {figures.length > 0 ? <View style={styles.figures}>{figures}</View> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.lg },
  titles: { gap: t.space.xxs },
  figures: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
}));
