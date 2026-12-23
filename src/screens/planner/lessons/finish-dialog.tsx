import type { LessonBoardModel } from '@/api/types';
import { lessonCallPhase } from '@/domain/lesson-call';
import { countLessonMarks, formatMinutesSpan, lessonLiveClock } from '@/domain/lesson-live-panel';
import { format, plural, useI18n } from '@/i18n';
import { Dialog, Text } from '@/ui';

import { finishDialogLines, isEntryWindow, type FinishLine } from './board-logic';

export type FinishDialogProps = {
  visible: boolean;
  lesson: LessonBoardModel;
  /** The board's server-corrected clock. */
  now: number;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * «Завершить занятие сейчас?» (95-sync-lessons §2.4.7, §7 item 3): what finishing does and what will become of the
 * numbers nobody has marked — once, in the dialog, because it cannot be undone. A solution accepted without an AI check
 * is not closed: it keeps waiting for the teacher.
 */
export function FinishDialog({ visible, lesson, now, pending, onConfirm, onCancel }: FinishDialogProps) {
  const { dict, m, locale } = useI18n();
  const t = dict.planner.lessonBoard;
  const live = t.live;
  const results = dict.students.lessonResult;

  const clock = lesson.startsAt && !isEntryWindow(lesson, now) ? lessonLiveClock(new Date(lesson.startsAt), lesson.durationMinutes, new Date(now)) : null;
  const lines = finishDialogLines(countLessonMarks(lesson.participants), {
    clockLeft: clock && !clock.ended ? clock.left : null,
    hasCall: lesson.call !== null && lessonCallPhase(lesson, 'leader', now) === 'open',
  });

  const textOf = (line: FinishLine): string => {
    switch (line.kind) {
      case 'effect':
        return line.minutesLeft === null ? live.confirmEffect : `${format(live.confirmLeft, { left: formatMinutesSpan(line.minutesLeft, live) })} ${live.confirmEffect}`;
      case 'call':
        return dict.call.finishWarning;
      case 'allMarked':
        return live.confirmAllMarked;
      case 'unmarked':
        return format(live.confirmUnmarked, { count: plural(locale, line.count, live.numberForms), skipped: results.SKIPPED, notSolved: results.NOT_SOLVED });
      case 'checking':
        return format(live.confirmChecking, { count: plural(locale, line.count, live.numberForms) });
      case 'unchecked':
        return format(live.confirmUnchecked, { count: plural(locale, line.count, live.numberForms) });
    }
  };

  return (
    <Dialog
      visible={visible}
      // The button it was opened with, and the site's dialog, are dark too: it ends the lesson, it deletes nothing.
      tone="neutral"
      title={live.confirmTitle}
      // «Завершить занятие» does not fit half of a phone dialog, and the title above it already names the lesson.
      confirmLabel={m.planner.lessonBoard.finishConfirm}
      pendingLabel={t.finishing}
      cancelLabel={dict.topics.widgets.confirm.cancel}
      pending={pending}
      onConfirm={onConfirm}
      onCancel={onCancel}
      testID="lesson-finish-dialog"
    >
      {lines.map((line) => (
        <Text key={line.kind} variant="small" color="label" testID={`lesson-finish-line-${line.kind}`}>
          {textOf(line)}
        </Text>
      ))}
    </Dialog>
  );
}
