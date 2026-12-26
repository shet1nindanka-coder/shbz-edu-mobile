import type { HomeworkPlanListItem } from '@/api/types';
import type { DeadlineCaption } from '@/domain/deadline-caption';
import { keepTogether } from '@/domain/keep-together';
import { plural, useI18n } from '@/i18n';
import { FactLine, Text } from '@/ui';

import { draftDeadlineCaption, draftRowName } from './drafts-logic';

export type DraftFacts = {
  /** The student of a draft for one, else the draft's title. */
  title: string;
  /** What stands before the deadline: the topic that gave way to the name, or «3 ученика». */
  fact: string | null;
  deadline: DeadlineCaption;
};

/** What a draft says of itself in the list and in the panel next to it (98 §3.5). */
export function useDraftFacts(plan: HomeworkPlanListItem, now: number): DraftFacts {
  const { dict, m, locale, zone } = useI18n();
  return {
    ...draftRowName(plan, (count) => plural(locale, count, dict.planner.common.studentForms)),
    deadline: draftDeadlineCaption(plan, now, locale, m.common.deadline, zone),
  };
}

/**
 * «Логарифмы · до пятницы»: where the two do not fit one line the deadline goes to the next as a whole, and no dot is left hanging behind
 * a long topic; only the deadline is red once it has passed.
 */
export function DraftCaption({ facts }: { facts: DraftFacts }) {
  return (
    <FactLine
      facts={[
        facts.fact,
        <Text key="deadline" variant="small" color={facts.deadline.attention ? 'redText' : 'textMuted'}>
          {keepTogether(facts.deadline.text)}
        </Text>,
      ]}
      factLines={2}
    />
  );
}
