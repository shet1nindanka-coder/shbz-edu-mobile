import type { LessonBoardModel } from '@/api/types';
import { useResultNames } from '@/components/lessons';
import { attendanceLabelFor } from '@/domain/attendance';
import { lessonCallPhase } from '@/domain/lesson-call';
import { formatMinutesSpan, lessonLiveClock } from '@/domain/lesson-live-panel';
import { guessNameGender } from '@/domain/person-name';
import { shortStudentNames } from '@/domain/teacher-attention';
import { format, plural, useI18n } from '@/i18n';
import { Dialog, Text } from '@/ui';

import { QuestionRefusal } from '../shared/question-refusal';
import { useLatched } from '../shared/use-latched';
import { finishDialogLines, isEntryWindow, type FinishLine } from './board-logic';

export type FinishDialogProps = {
  visible: boolean;
  lesson: LessonBoardModel;
  /** The board's server-corrected clock. */
  now: number;
  /** The lesson is being finished, or the finished board is being read: the dialog stays with its spinner. */
  pending: boolean;
  /** Why the last press did not work, and how long to wait before the next one. */
  error: string | null;
  waitSeconds: number;
  onConfirm: () => void;
  onCancel: () => void;
};

/** So many students are named in one line; the rest is «и ещё 2». */
const NAMES_SHOWN = 3;

/**
 * «Завершить занятие сейчас?» (95-sync-lessons §2.4.7; test people, 26.12.2026): is everything that was handed in marked, what is
 * written to whom, how much of the lesson is left — once, in the dialog, because the marks it writes cannot be taken back in one
 * press. A solution a teacher has to look at himself is not closed: it keeps waiting for him.
 */
export function FinishDialog({ visible, lesson, now, pending, error, waitSeconds, onConfirm, onCancel }: FinishDialogProps) {
  const { dict, m, locale } = useI18n();
  const t = dict.planner.lessonBoard;
  const live = t.live;
  const own = m.planner.lessonBoard.finish;
  const results = dict.students.lessonResult;
  const resultNamesOf = useResultNames();

  const clock = lesson.startsAt && !isEntryWindow(lesson, now) ? lessonLiveClock(new Date(lesson.startsAt), lesson.durationMinutes, new Date(now)) : null;
  const next = finishDialogLines(lesson.participants, {
    clockLeft: clock && !clock.ended ? clock.left : null,
    hasCall: lesson.call !== null && lessonCallPhase(lesson, 'leader', now) === 'open',
  });
  // What was asked about stays under the spinner: the finished board comes while the dialog is still there, and nothing waits in it.
  const lines = useLatched(visible && !pending ? next : null, sameLines) ?? next;

  /** «Полина, Артём, Кирилл и ещё 2»: first names, a full one only for namesakes. */
  const namesOf = (names: readonly string[]): string => {
    const short = shortStudentNames(names);
    const more = short.length - NAMES_SHOWN;
    return more > 0 ? `${short.slice(0, NAMES_SHOWN).join(', ')} ${format(own.andMore, { n: more })}` : short.join(', ');
  };

  const textOf = (line: FinishLine): string => {
    switch (line.kind) {
      case 'awaiting': {
        // Of one student in his gender, as his marks on the page behind the dialog.
        const result = (line.names.length === 1 ? resultNamesOf(line.names[0]!) : results).NOT_SOLVED;
        const forms = line.stays === 0 ? own.awaitingForms : line.closes === 0 ? own.awaitingStaysForms : own.awaitingBothForms;
        return format(plural(locale, line.count, forms), {
          names: namesOf(line.names),
          result,
          closes: format(plural(locale, line.closes, own.closesForms), { result }),
          stays: plural(locale, line.stays, own.staysForms),
        });
      }
      case 'allMarked':
        return own.allMarked;
      case 'left':
        return format(plural(locale, line.count, own.leftForms), { result: results.SKIPPED });
      case 'neverJoined': {
        const [first = ''] = line.names;
        const gender = line.names.length === 1 ? guessNameGender(first) : null;
        const words = gender === 'female' ? own.neverJoinedHer : gender === 'male' ? own.neverJoinedHim : own.neverJoined;
        const absent = dict.planner.attendance.labels.ABSENT;
        return format(words, { names: namesOf(line.names), result: line.names.length === 1 ? attendanceLabelFor(absent, first) : absent.label });
      }
      case 'checking':
        return format(live.confirmChecking, { count: plural(locale, line.count, live.numberForms) });
      case 'call':
        return dict.call.finishWarning;
      case 'after':
        return [line.minutesLeft === null ? null : format(own.timeLeft, { left: formatMinutesSpan(line.minutesLeft, live) }), own.correctLater].filter(Boolean).join(' ');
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
      confirmDisabled={waitSeconds > 0}
      onConfirm={onConfirm}
      onCancel={onCancel}
      testID="lesson-finish-dialog"
    >
      {lines.map((line) => (
        <Text key={line.kind} variant="small" color="label" testID={`lesson-finish-line-${line.kind}`}>
          {textOf(line)}
        </Text>
      ))}
      <QuestionRefusal error={error} seconds={waitSeconds} testID="lesson-finish-dialog" />
    </Dialog>
  );
}

/** The lines are made anew in every render. */
function sameLines(left: FinishLine[], right: FinishLine[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
