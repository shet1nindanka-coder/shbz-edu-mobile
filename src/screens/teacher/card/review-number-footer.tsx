import type { HomeworkNumberStatus, TeacherHomeworkNumber } from '@/api/types';
import { ClearedMark, useClearedMark } from '@/components/cleared-mark';
import { MarkFooter } from '@/components/mark-footer';
import { useI18n } from '@/i18n';
import { useStatusAnnouncement } from '@/ui';

import { ReviewStatusGroup } from './review-status-group';

export type ReviewNumberFooterProps = {
  number: TeacherHomeworkNumber;
  /** Its mark is older than the AI's doubt about it: no button is lit, and any of them is an answer. */
  doubt: boolean;
  /** This number's status request is in flight, or marks are cooling down after a refusal. */
  disabled: boolean;
  /** Why the last status save failed. */
  error?: string;
  /** The number to go on to; null — the last one. */
  next: TeacherHomeworkNumber | null;
  onStatus: (status: HomeworkNumberStatus | null) => void;
  onNext: (homeworkNumberId: string) => void;
  onDone: () => void;
};

/**
 * The foot of a number's window: the three marks in words — the lit one IS the current status, so it is not written beside them
 * (docs/design/glass-over-paper.md §1a) — what «с ошибками» means, and the way on.
 */
export function ReviewNumberFooter({ number, doubt, disabled, error, next, onStatus, onNext, onDone }: ReviewNumberFooterProps) {
  const { m } = useI18n();
  const id = number.homeworkNumberId;
  const status = doubt ? null : number.status;
  const { mark, restore } = useClearedMark(id, status, onStatus);
  // A refused mark appears over the marks without moving the focus: VoiceOver and TalkBack have to be told
  // (on Android role="alert" alone says nothing).
  useStatusAnnouncement(error);
  return (
    <MarkFooter
      redo={m.common.statuses.RED.label}
      explained={status === 'YELLOW'}
      next={next?.number}
      onNext={next ? () => onNext(next.homeworkNumberId) : undefined}
      onDone={onDone}
      error={error}
      testID="review-number-footer"
    >
      <ClearedMark onRestore={restore} disabled={disabled} testID={`review-number-sheet-cleared-${id}`} />
      <ReviewStatusGroup number={number.number} value={status} onChange={mark} disabled={disabled} testID={`review-number-sheet-status-${id}`} />
    </MarkFooter>
  );
}
