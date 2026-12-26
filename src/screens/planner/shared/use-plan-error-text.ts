import { planErrorCodeOf, planErrorText } from '@/domain/plan-error';
import { useI18n } from '@/i18n';

import { isNoCandidates } from './plan-state';

/**
 * Why the AI did not pick a set, in the site's words — but for «nothing left»: those are silent about the numbers that lie in
 * another draft, and a teacher saw the free numbers of the topic in the picker right under «в этой теме нет доступных номеров».
 */
export function usePlanErrorText(): (planError: string) => string {
  const { dict, m } = useI18n();
  return (planError) => (isNoCandidates(planErrorCodeOf(planError)) ? m.planner.planState.noCandidates : planErrorText(planError, dict.planner.planErrors));
}
