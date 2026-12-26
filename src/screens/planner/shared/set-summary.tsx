import { useI18n } from '@/i18n';

import { CollapsedText } from './collapsed-text';

export type SetSummaryProps = {
  /** What the AI wrote of the set; null — it has picked nothing yet. */
  summary: string | null;
  /** The set was changed by hand since: the text may be about numbers that are gone. */
  edited: boolean;
  testID: string;
};

/**
 * The AI's words about a set, on a lesson and in a homework draft: one folded line at the very end, under the buttons — over the
 * tiles it took their place, and one more line came there with the first number changed by hand. «Набор изменён вручную.» is the
 * folded line now, whole, and begins the text it unfolds.
 */
export function SetSummary({ summary, edited, testID }: SetSummaryProps) {
  const { dict } = useI18n();
  if (!summary) return null;
  const byHand = edited ? dict.planner.lessonBoard.editedManually : null;
  return <CollapsedText text={byHand ? `${byHand} ${summary}` : summary} folded={byHand ?? undefined} testID={testID} />;
}
