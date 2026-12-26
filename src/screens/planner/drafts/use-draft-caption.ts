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
 * Words of a student's state on the homework-draft board. Red is only an empty set the AI has not picked: «ИИ не подобрал номера».
 * A set that has its numbers is ready whatever became of the last edit: «ИИ не изменил набор» stands under the name in grey until the
 * teacher has closed that answer (`closed`), and the size of the set stays on the right — in red and without it the row said that
 * the homework was broken. «Номеров пока нет»: he is the one whom «Выдать всем» leaves out; a spinner, «Выдано» or the size of the
 * set stand on the right for the rest. The full wording of the site («ИИ подбирает задание…», the plan error, «5 номеров») is the
 * row's accessible name.
 */
export function useDraftCaptionText(): (participant: HomeworkPlanParticipant, plan: PlanState, deadlineAt: string | null, closed: boolean) => CaptionText {
  const { dict, m, locale } = useI18n();
  const t = dict.planner.homeworkPlans.board;
  const common = dict.planner.common;
  const errorTextOf = usePlanErrorText();

  return (participant, plan, deadlineAt, closed) => {
    if (isIssued(participant)) return { text: t.issued, attention: false, row: null };
    const planError = shownPlanError(participant, deadlineAt);
    const failed = plan.stale || planError !== null;
    if (participant.items.length > 0) {
      const size = plural(locale, participant.items.length, dict.planner.homeworkPlans.list.numberForms);
      if (failed && !closed) return { text: `${size}, ${m.planner.planState.editFailed}`, attention: false, row: m.planner.planState.editFailed };
      return { text: plan.pending ? t.aiSelecting : size, attention: false, row: null };
    }
    // Why the pick failed is the red notice of the student's sheet.
    if (failed) return { text: planError === null ? common.planLost : errorTextOf(planError), attention: true, row: m.planner.planState.pickFailed };
    if (plan.pending) return { text: t.aiSelecting, attention: false, row: null };
    const { noNumbers } = dict.planner.lessonBoard.overview;
    return { text: noNumbers, attention: false, row: noNumbers };
  };
}
