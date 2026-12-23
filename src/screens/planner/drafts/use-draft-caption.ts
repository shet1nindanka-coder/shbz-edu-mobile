import type { HomeworkPlanParticipant } from '@/api/types';
import { planErrorText } from '@/domain/plan-error';
import { plural, useI18n } from '@/i18n';

import type { PlanState } from '../shared/plan-state';
import { isIssued } from './drafts-logic';

export type CaptionText = {
  /** The whole state in words: what a screen reader hears on the student's row. */
  text: string;
  /** Drawn in the status red: the teacher has to do something about it. */
  attention: boolean;
  /**
   * The caption under the name in the row — only a state the teacher should notice (docs/design/
   * glass-over-paper.md §1a "A row is its title"); `null` for a set that is simply ready.
   */
  row: string | null;
  /** The state line of the student's sheet / panel: a fact nothing else in it shows; `null` otherwise. */
  detail: string | null;
};

/**
 * Words of a student's state on the homework-draft board. The row draws only «Ошибка» (red) — a spinner,
 * a check mark or the size of the set stand on its right for the rest; the full wording of the site
 * («Выдано», «ИИ подбирает задание…», the plan error, «5 номеров») is the row's accessible name.
 * The student's sheet adds «Выдано».
 */
export function useDraftCaptionText(): (participant: HomeworkPlanParticipant, plan: PlanState) => CaptionText {
  const { dict, locale } = useI18n();
  const t = dict.planner.homeworkPlans.board;
  const common = dict.planner.common;

  return (participant, plan) => {
    // An issued participant is frozen: its old plan error is not shown any more.
    if (isIssued(participant)) return { text: t.issued, attention: false, row: null, detail: t.issued };
    // Why the plan failed is the red notice of the student's sheet.
    if (plan.stale) return { text: common.planLost, attention: true, row: common.error, detail: null };
    if (plan.failed && participant.planError !== null) {
      return { text: planErrorText(participant.planError, dict.planner.planErrors), attention: true, row: common.error, detail: null };
    }
    if (plan.pending) return { text: t.aiSelecting, attention: false, row: null, detail: null };
    return {
      text: plural(locale, participant.items.length, dict.planner.homeworkPlans.list.numberForms),
      attention: false,
      row: null,
      detail: null,
    };
  };
}
