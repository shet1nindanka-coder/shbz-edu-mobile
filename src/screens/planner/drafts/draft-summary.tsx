import { View } from 'react-native';

import type { HomeworkPlanListItem } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Text } from '@/ui';

import { DraftCaption, useDraftFacts } from './draft-facts';
import { issuedToAll } from './drafts-logic';

export type DraftSummaryProps = {
  plan: HomeworkPlanListItem;
  /** The list's clock: the deadline is worded from it. */
  now: number;
  onOpen: () => void;
};

/**
 * The head of the panel next to the list (tablet): the same name and caption as the row of the draft, and «Открыть» right under them. Under
 * the head — the draft itself (`DraftPreview`). Of several the rows right there are their names, so the head is called as the page of the draft is:
 * «ДЗ · Логарифмы», and the deadline.
 */
export function DraftSummary({ plan, now, onOpen }: DraftSummaryProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const row = useDraftFacts(plan, now);
  const facts = plan.participantsCount > 1 ? { ...row, title: plan.title, fact: null } : row;

  return (
    <View style={styles.block} testID={`draft-summary-${plan.id}`}>
      <View style={styles.titles}>
        <Text variant="sectionTitle" accessibilityRole="header">
          {facts.title}
        </Text>
        <DraftCaption facts={facts} />
        {plan.participantsCount === 1 && issuedToAll(plan) ? (
          // Of several every row says it; the tiles of one say nothing of it.
          <Text variant="small" color="textMuted">
            {dict.planner.homeworkPlans.board.issued}
          </Text>
        ) : null}
      </View>
      <Button label={dict.planner.common.open} rightIcon="forward" fullWidth onPress={onOpen} testID="draft-summary-open" />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.md },
  titles: { gap: t.space.xxs },
}));
