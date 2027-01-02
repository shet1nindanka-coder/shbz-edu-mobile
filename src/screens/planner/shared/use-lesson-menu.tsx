import { useState, type ReactElement } from 'react';

import { isNetworkError } from '@/api';
import type { SheetAction } from '@/components/action-sheet';
import type { Handout } from '@/components/lessons';
import { useWaitText, type RetryWait } from '@/components/retry-wait';
import { keepDots, keepNames, keepTogether } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Dialog } from '@/ui';

import { MoveSheet } from '../lessons/move-sheet';
import { deleteQuestion, leaveQuestion, lessonMenuRows, type LessonMenuKey, type LessonMenuLesson } from './lesson-menu';
import { QuestionRefusal } from './question-refusal';
import { isFinalRefusal, refusalText } from './refusal';
import { TOLD_NAMED, toldLine } from './told';
import { useLatched } from './use-latched';

/** «Отказаться» or the deletion: the lists send them alike (`use-lesson-list-menu`), the board also leaves itself. */
export type LessonMenuRequest = {
  /**
   * `done()` — it has worked, or there is nothing to press again and the page says why: the question closes. `done(error)` — refused: the
   * question stays with the reason over its buttons.
   */
  run: (lesson: LessonMenuLesson, done: (error?: string) => void) => void;
  pending: boolean;
  wait: Pick<RetryWait, 'seconds' | 'waiting'>;
};

/** «Перенести» with the time that was picked. */
export type LessonMoveRequest = {
  /** `done()` — it has worked: the sheet closes. `done(error)` — refused: it stays and says why, unless nothing is left to press (`isFinalRefusal`); then the page says it. */
  run: (lesson: LessonMenuLesson, startsAt: string, done: (error?: unknown) => void) => void;
  pending: boolean;
  wait: Pick<RetryWait, 'seconds' | 'waiting'>;
  /** There was no answer, and the lesson read since stands at the asked time: it had worked, and the sheet closes by itself. */
  onHeard?: (lesson: LessonMenuLesson, startsAt: string) => void;
};

export type LessonMenuOptions = {
  /** The server-corrected clock: «завтра, 17:00» of the question. */
  now: number;
  handout: Handout;
  move: LessonMoveRequest;
  leave: LessonMenuRequest;
  remove: LessonMenuRequest;
  /**
   * The lesson as it was read last; null — the viewer does not lead it any more, undefined — not known. After a refusal without an answer it may
   * turn out that it had worked.
   */
  listed: (lessonId: string) => Pick<LessonMenuLesson, 'startsAt'> | null | undefined;
  /** The page is this very lesson: its header says which one it is and when, and its class is under the sheet. */
  onItsPage?: boolean;
};

export type LessonMenuAction = SheetAction & { key: LessonMenuKey };

export type LessonMenu = {
  /** The rows for an `ActionSheet`, in the order of `lessonMenuRows`. */
  actionsOf: (lesson: LessonMenuLesson) => LessonMenuAction[];
  /** «Задания (PDF)» where it is also a button of the page. */
  openHandout: (lesson: LessonMenuLesson) => void;
  /** One of the questions is on the screen, its way out included: only then may the page move or open the next sheet. */
  asking: boolean;
  /** The two questions and «Перенести»; the screen renders them once, beside its `Screen`. */
  questions: ReactElement;
};

const isSameTime = (left: string | null, right: string | null): boolean => left === right || (left !== null && right !== null && Date.parse(left) === Date.parse(right));

/**
 * What the rows of the one lesson menu do (99 §6.3): the handout and the answers open in the file viewer, the PDF of the whiteboard has
 * its own screen, «Перенести» is a sheet with the time over whatever page it was pressed on, «Отказаться вести» and the deletion ask first.
 * Whose menu it is — the panel of «Занятия», the sheet of a schedule row or the lesson board — is seen only in the three requests.
 */
export function useLessonMenu({ now, handout, move, leave, remove, listed, onItsPage = false }: LessonMenuOptions): LessonMenu {
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const card = dict.schedule.card;
  const confirm = dict.topics.widgets.confirm;
  const waitText = useWaitText();
  // The lesson as it was asked about: a re-read must not rewrite the question under the finger.
  const [leaving, setLeaving] = useState<LessonMenuLesson | null>(null);
  const [deleting, setDeleting] = useState<LessonMenuLesson | null>(null);
  const [moving, setMoving] = useState<LessonMenuLesson | null>(null);
  /** The time that was asked for last, and why the lesson has not got it. */
  const [unmoved, setUnmoved] = useState<{ startsAt: string; error: unknown } | null>(null);
  const [asking, setAsking] = useState(false);
  /** Why the open question did not work; the next press and the closing take it away. */
  const [refusal, setRefusal] = useState<string | null>(null);
  const ask = (put: () => void) => {
    setAsking(true);
    setRefusal(null);
    setUnmoved(null);
    put();
  };
  const close = () => {
    setLeaving(null);
    setDeleting(null);
    setMoving(null);
  };
  const run = (request: LessonMenuRequest, lesson: LessonMenuLesson | null) => {
    if (!lesson || request.wait.waiting) return;
    setRefusal(null);
    request.run(lesson, (error) => (error === undefined ? close() : setRefusal(error)));
  };
  const runMove = (lesson: LessonMenuLesson | null, startsAt: string) => {
    if (!lesson || move.wait.waiting) return;
    setUnmoved(null);
    move.run(lesson, startsAt, (error) => (error === undefined || isFinalRefusal(error) ? close() : setUnmoved({ startsAt, error })));
  };
  // Only the answer was lost: the lesson is gone from the list that has been read again.
  const asked = leaving ?? deleting;
  if (asked && refusal !== null && listed(asked.id) === null) close();
  // … or stands where it was to go. Somewhere else it was put by a colleague: the sheet says where it is now. Not while the request runs: the list is
  // read before the sheet goes, and its words would change under the eye.
  const stands = moving && !move.pending ? listed(moving.id) : null;
  if (moving && stands && stands.startsAt !== null && !isSameTime(stands.startsAt, moving.startsAt)) {
    if (unmoved && isSameTime(stands.startsAt, unmoved.startsAt)) {
      close();
      move.onHeard?.(moving, unmoved.startsAt);
    } else {
      setMoving({ ...moving, startsAt: stands.startsAt });
    }
  }
  // The questions keep their words while the dialog slides away.
  const left = useLatched(leaving);
  const deleted = useLatched(deleting);
  const moved = useLatched(moving);

  const openHandout = (lesson: LessonMenuLesson, answers: boolean) =>
    handout.open({
      lessonId: lesson.id,
      kind: 'LESSON',
      date: lesson.date,
      title: lesson.title,
      studentNames: lesson.studentNames,
      ...(answers ? { answers: true } : {}),
    });

  const press = (key: LessonMenuKey, lesson: LessonMenuLesson): void => {
    switch (key) {
      case 'handout':
        openHandout(lesson, false);
        break;
      case 'answers':
        openHandout(lesson, true);
        break;
      case 'board-pdf':
        navigation.open({ screen: 'board.pdf', lessonId: lesson.id });
        break;
      case 'move':
        ask(() => setMoving(lesson));
        break;
      case 'leave':
        ask(() => setLeaving(lesson));
        break;
      case 'delete':
        ask(() => setDeleting(lesson));
        break;
    }
  };

  const reasonOf = (wait: LessonMenuRequest['wait']) => (wait.waiting ? waitText.retryIn(wait.seconds) : null);
  const waits = { handout: reasonOf(handout.wait), move: reasonOf(move.wait), leave: reasonOf(leave.wait), remove: reasonOf(remove.wait) };

  // In one piece: «…, ср,» at the end of a line and «30 декабря, 17:00» on the next were read with a stumble.
  const whenOf = (lesson: LessonMenuLesson) =>
    lesson.startsAt ? keepTogether(formatLessonWhen(lesson.startsAt, now, locale, dict.planner.common.days, zone)) : dict.planner.common.noTimeShort;
  // A name is not torn, and the dot of «Открытое занятие · Логарифмы» does not hang at the end of a line.
  const held = (question: string, lesson: LessonMenuLesson) => keepDots(keepNames(question, lesson.studentNames));

  // Whom the school writes to, by name while they are few; on the page of the lesson their names are right under the sheet.
  const toldOf = (lesson: LessonMenuLesson) => {
    const line = toldLine({ names: lesson.studentNames, count: lesson.taken }, m.planner.told, locale, onItsPage ? 1 : TOLD_NAMED);
    return line === null ? null : keepNames(line, lesson.studentNames);
  };
  // A lost connection: the lesson stands where it stood, and the time that was picked is still in the field.
  const moveErrorOf = (lesson: LessonMenuLesson) =>
    unmoved && isNetworkError(unmoved.error)
      ? format(m.planner.lessonBoard.notMoved, { when: whenOf(lesson) })
      : refusalText(unmoved?.error, dict.planner.lessonBoard.scheduleFailed);

  return {
    actionsOf: (lesson) => lessonMenuRows(lesson, dict, m.planner, now, waits).map((row) => ({ ...row, onPress: () => press(row.key, lesson) })),
    openHandout: (lesson) => openHandout(lesson, false),
    asking,
    questions: (
      <>
        {moved ? (
          <MoveSheet
            visible={moving !== null}
            lesson={moved}
            // The name, the day and the time together, as both questions say them (98 R13).
            subtitle={onItsPage ? undefined : `${keepNames(moved.nameNearTime, moved.studentNames)}, ${whenOf(moved)}`}
            told={toldOf(moved)}
            pending={move.pending}
            error={moveErrorOf(moved)}
            waitSeconds={move.wait.seconds}
            onClose={close}
            onClosed={() => setAsking(false)}
            onSubmit={(startsAt) => runMove(moving, startsAt)}
          />
        ) : null}
        <Dialog
          visible={leaving !== null}
          title={card.releaseConfirmTitle}
          description={left ? held(leaveQuestion(left, whenOf(left), card), left) : undefined}
          confirmLabel={card.release}
          cancelLabel={confirm.cancel}
          pending={leave.pending}
          confirmDisabled={leave.wait.waiting}
          // Stepping down destroys nothing: the lesson and its students stay (98 R28).
          tone="neutral"
          onConfirm={() => run(leave, leaving)}
          onCancel={close}
          onClosed={() => setAsking(false)}
          testID="lesson-leave-dialog"
        >
          <QuestionRefusal error={refusal} seconds={leave.wait.seconds} testID="lesson-leave" />
        </Dialog>
        <Dialog
          visible={deleting !== null}
          title={dict.planner.lessonDelete.title}
          description={deleted ? held(deleteQuestion(deleted, whenOf(deleted), now, { own: m.planner, card, locale }), deleted) : undefined}
          confirmLabel={confirm.confirm}
          pendingLabel={confirm.pending}
          cancelLabel={confirm.cancel}
          pending={remove.pending}
          confirmDisabled={remove.wait.waiting}
          onConfirm={() => run(remove, deleting)}
          onCancel={close}
          onClosed={() => setAsking(false)}
          testID="lesson-delete-dialog"
        >
          <QuestionRefusal error={refusal} seconds={remove.wait.seconds} testID="lesson-delete" />
        </Dialog>
      </>
    ),
  };
}
