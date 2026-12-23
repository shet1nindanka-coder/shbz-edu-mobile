// One typed text of a number — the statement or the answer — between its editor and the store of what is not saved
// (`@/services/number-drafts`, 98 R31). The editor edits one part, the store remembers a number as a whole.
// Covered by tests/content-edit.test.ts.
import type { TopicNumber } from '@/api/types';
import { readNumberDraft, writeNumberDraft } from '@/services/number-drafts';

/** The two texts of a number. */
export type NumberPart = 'condition' | 'answer';
type SavedTexts = Pick<TopicNumber, 'id' | 'conditionLatex' | 'answerLatex'>;

/** What an editor opens with: the text typed before and not saved (an erased one too), else the saved one. */
export function openingNumberText(topicId: string, entry: SavedTexts, part: NumberPart): string {
  const saved = part === 'condition' ? entry.conditionLatex : entry.answerLatex;
  return readNumberDraft(topicId, entry.id)?.[part] ?? saved ?? '';
}

/**
 * Remembers what stands in the field of `part` now; the other text of the number keeps what waits for it. `saved` — what the
 * server holds: right after a save or a deletion it is newer than `entry`, and nothing is left to remember.
 */
export function rememberNumberText(topicId: string, entry: SavedTexts, part: NumberPart, text: string, saved: string | null): void {
  const waiting = readNumberDraft(topicId, entry.id);
  const condition = part === 'condition' ? { saved, draft: text } : { saved: entry.conditionLatex, draft: waiting?.condition ?? entry.conditionLatex ?? '' };
  const answer = part === 'answer' ? { saved, draft: text } : { saved: entry.answerLatex, draft: waiting?.answer ?? entry.answerLatex ?? '' };
  writeNumberDraft(topicId, {
    id: entry.id,
    savedConditionLatex: condition.saved,
    draftConditionLatex: condition.draft,
    savedAnswerLatex: answer.saved,
    draftAnswerLatex: answer.draft,
  });
}
