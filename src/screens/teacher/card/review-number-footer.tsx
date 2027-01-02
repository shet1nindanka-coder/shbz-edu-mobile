import { useState } from 'react';

import type { HomeworkNumberStatus, TeacherHomeworkNumber } from '@/api/types';
import { ClearedMark, useClearedMark } from '@/components/cleared-mark';
import { MarkFooter } from '@/components/mark-footer';
import { format, useI18n } from '@/i18n';
import { useStatusAnnouncement } from '@/ui';

import { ReviewStatusGroup } from './review-status-group';

export type ReviewNumberFooterProps = {
  number: TeacherHomeworkNumber;
  /** Its mark is older than the AI's doubt about it: no button is lit, and any of them is an answer. */
  doubt: boolean;
  /** This number's status request is in flight: the marks take the next press all the same. */
  saving: boolean;
  /** Marks are cooling down after a refusal. */
  blocked: boolean;
  /** What the server said to the last mark it refused. */
  error?: string;
  /** The mark that was not saved (null — it was to be taken off): said over the marks. */
  lost: string | null | undefined;
  /** «Повторить» beside it: that mark once more. */
  onRetry: () => void;
  /** The number to go on to; null — the last one. */
  next: TeacherHomeworkNumber | null;
  onStatus: (status: HomeworkNumberStatus | null) => void;
  onNext: (homeworkNumberId: string) => void;
  onDone: () => void;
  /** Under a photo that lies over the sheet (`ReviewPhotoFooter`): the same foot once more, under names of its own. */
  overPhoto?: boolean;
  /** … and the one of the sheet says nothing meanwhile. */
  silent?: boolean;
};

/**
 * The foot of a number's window: the three marks in words — the lit one IS the current status, so it is not written beside them
 * (docs/design/glass-over-paper.md §1a) — what «с ошибками» means, and the way on.
 */
export function ReviewNumberFooter({ number, doubt, saving, blocked, error: refusal, lost, onRetry, next, onStatus, onNext, onDone, overPhoto = false, silent = false }: ReviewNumberFooterProps) {
  const { dict, m } = useI18n();
  const id = number.homeworkNumberId;
  const status = doubt ? null : number.status;
  const { mark, restore } = useClearedMark(id, status, onStatus);
  const error = refusal ?? (lost === undefined ? undefined : lost === null ? m.common.marks.notRemoved : m.common.marks.notSaved);
  // A refused mark appears over the marks without moving the focus: VoiceOver and TalkBack have to be told
  // (on Android role="alert" alone says nothing).
  const [saidOver, setSaidOver] = useState<string | undefined>(undefined);
  const heard = silent ? error : error === undefined ? undefined : saidOver;
  if (heard !== saidOver) setSaidOver(heard);
  useStatusAnnouncement(error, !silent && error !== heard);
  const place = overPhoto ? 'review-number-photo' : 'review-number';
  return (
    <MarkFooter
      redo={m.common.statuses.RED.label}
      explained={status === 'YELLOW'}
      next={next?.number}
      onNext={next ? () => onNext(next.homeworkNumberId) : undefined}
      onDone={onDone}
      error={error}
      retry={lost === undefined ? null : { label: `${m.common.actions.retry}, ${format(dict.common.numberSign, { n: number.number })}`, disabled: blocked, onPress: onRetry }}
      silent={silent}
      testID={`${place}-footer`}
    >
      <ClearedMark onRestore={restore} pending={saving} disabled={blocked} testID={`${place}-sheet-cleared-${id}`} />
      <ReviewStatusGroup number={number.number} value={status} onChange={mark} disabled={blocked} busy={saving} testID={`${place}-sheet-status-${id}`} />
    </MarkFooter>
  );
}
