import type { HomeworkPlanParticipant } from '@/api/types';
import { plural, useI18n } from '@/i18n';

import type { PlanState } from '../shared/plan-state';
import { usePlanErrorText } from '../shared/use-plan-error-text';
import { isIssued, shownPlanError } from './drafts-logic';

export type CaptionText = {
  /** The whole state in words: what a screen reader hears on the student's row. */
  text: string;
  /** Drawn in the status red: the teacher has to do something about it. */
  attention: boolean;
  /** The caption under the name — only a state the teacher should notice; `null` for a set that is simply ready. */
  row: string | null;
};

/**
 * Words of a student's state on the homework-draft board. The row draws only what the AI did not do (red) — «ИИ не подобрал
 * номера», of a set that has numbers «ИИ не изменил набор» — and «номеров пока нет»: he is the one whom «Выдать всем» leaves out; a spinner, «Выдано» or the size of the set stand on its right for the rest. The full
 * wording of the site («ИИ подбирает задание…», the plan error, «5 номеров») is the row's accessible name.
 */
export function useDraftCaptionText(): (participant: HomeworkPlanParticipant, plan: PlanState, deadlineAt: string | null) => CaptionText {
  const { dict, m, locale } = useI18n();
  const t = dict.planner.homeworkPlans.board;
  const common = dict.planner.common;
  const errorTextOf = usePlanErrorText();

  return (participant, plan, deadlineAt) => {
    if (isIssued(participant)) return { text: t.issued, attention: false, row: null };
    // Why the plan failed is the red notice of the student's sheet.
    const failed = participant.items.length > 0 ? m.planner.planState.editFailed : m.planner.planState.pickFailed;
    if (plan.stale) return { text: common.planLost, attention: true, row: failed };
    const planError = shownPlanError(participant, deadlineAt);
    if (planError !== null) return { text: errorTextOf(planError), attention: true, row: failed };
    if (plan.pending) return { text: t.aiSelecting, attention: false, row: null };
    if (participant.items.length === 0) {
      const { noNumbers } = dict.planner.lessonBoard.overview;
      return { text: noNumbers, attention: false, row: noNumbers };
    }
    return { text: plural(locale, participant.items.length, dict.planner.homeworkPlans.list.numberForms), attention: false, row: null };
  };
}
