import type { HomeworkPlanBoardModel } from '@/api/types';
import { shortDateTime } from '@/domain/dates';
import { homeworkDeadlineState, homeworkDeadlineText } from '@/domain/homework-deadline';
import { format, useI18n } from '@/i18n';

export type DraftDeadlineText = {
  /** «Срок: 24 дек., 20:00». */
  text: string;
  /** «через 5 дней», «завтра», «просрочено на 2 дня»; null without a deadline. */
  relative: string | null;
  /** The button's name for a screen reader: what it does and what stands now. */
  spoken: string;
  /** The deadline has passed (or there is none): nothing can be issued before a new one is picked. */
  passed: boolean;
};

/** The deadline of a draft in the words of its page; days are counted in the device zone from the board's clock. */
export function useDraftDeadline(deadlineAt: HomeworkPlanBoardModel['deadlineAt'] | undefined, now: number): DraftDeadlineText {
  const { dict, locale, zone } = useI18n();
  const t = dict.planner.homeworkPlans.board;
  const date = deadlineAt ? shortDateTime(deadlineAt, locale, zone, now) : '—';
  const state = deadlineAt ? homeworkDeadlineState(new Date(deadlineAt), new Date(now), zone) : null;
  const relative = state ? homeworkDeadlineText(state, dict.students.review, locale) : null;
  return {
    text: format(t.deadline, { date }),
    relative,
    spoken: format(t.deadlineChangeAria, { date: relative ? `${date}, ${relative}` : date }),
    passed: state === null || state.tone === 'overdue',
  };
}
