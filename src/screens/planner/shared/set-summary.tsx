import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';
import { Text } from '@/ui';

import { CollapsedText } from './collapsed-text';

export type SetSummaryProps = {
  /** What the AI wrote of the set; null — it has picked nothing yet. */
  summary: string | null;
  /** The set was changed by hand since: the text may be about numbers that are gone. */
  edited: boolean;
  testID: string;
};

/**
 * The AI's words about a set, on a lesson and in a homework draft: the very end, under the buttons — over the
 * tiles they took their place, and one more line came there with the first number changed by hand. In a narrow window they are folded to a
 * line, and so is a text that may be out of date: «Набор изменён вручную.» is the folded line then, whole, and begins the text it unfolds.
 * On a tablet they are read at once: under them is nothing but the empty half of the card.
 */
export function SetSummary({ summary, edited, testID }: SetSummaryProps) {
  const theme = useTheme();
  const { dict } = useI18n();
  if (!summary) return null;
  if (theme.tablet && !edited) {
    return (
      <Text variant="small" color="textMuted" testID={testID}>
        {summary}
      </Text>
    );
  }
  const byHand = edited ? dict.planner.lessonBoard.editedManually : null;
  return <CollapsedText text={byHand ? `${byHand} ${summary}` : summary} folded={byHand ?? undefined} testID={testID} />;
}
