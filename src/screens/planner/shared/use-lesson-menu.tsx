import { useState, type ReactElement } from 'react';

import type { SheetAction } from '@/components/action-sheet';
import type { Handout } from '@/components/lessons';
import { useWaitText, type RetryWait } from '@/components/retry-wait';
import { keepDots, keepNames, keepTogether } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Dialog } from '@/ui';

import { deleteQuestion, leaveQuestion, lessonMenuRows, type LessonMenuKey, type LessonMenuLesson } from './lesson-menu';
import { QuestionRefusal } from './question-refusal';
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

export type LessonMenuOptions = {
  /** The server-corrected clock: «завтра, 17:00» of the question. */
  now: number;
  handout: Handout;
  leave: LessonMenuRequest;
  remove: LessonMenuRequest;
  /** Whether the viewer still leads that lesson, by what was read last: after a refusal without an answer it may turn out that it had worked. */
  stillThere?: (lessonId: string) => boolean;
};

export type LessonMenuAction = SheetAction & { key: LessonMenuKey };

export type LessonMenu = {
  /** The rows for an `ActionSheet`, in the order of `lessonMenuRows`. */
  actionsOf: (lesson: LessonMenuLesson) => LessonMenuAction[];
  /** «Задания (PDF)» where it is also a button of the page. */
  openHandout: (lesson: LessonMenuLesson) => void;
  /** One of the questions is on the screen, its way out included: only then may the page move or open the next sheet. */
  asking: boolean;
  /** The two questions; the screen renders them once. */
  questions: ReactElement;
};

/**
 * What the rows of the one lesson menu do (99 §6.3): the handout and the answers open in the file viewer, the PDF of the whiteboard has
 * its own screen, «Отказаться вести» and the deletion ask first. Whose menu it is — the panel of «Занятия», the sheet of a schedule row or the
 * lesson board — is seen only in the two requests.
 */
export function useLessonMenu({ now, handout, leave, remove, stillThere }: LessonMenuOptions): LessonMenu {
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const card = dict.schedule.card;
  const confirm = dict.topics.widgets.confirm;
  const waitText = useWaitText();
  // The lesson as it was asked about: a re-read must not rewrite the question under the finger.
  const [leaving, setLeaving] = useState<LessonMenuLesson | null>(null);
  const [deleting, setDeleting] = useState<LessonMenuLesson | null>(null);
  const [asking, setAsking] = useState(false);
  /** Why the open question did not work; the next press and the closing take it away. */
  const [refusal, setRefusal] = useState<string | null>(null);
  const ask = (put: () => void) => {
    setAsking(true);
    setRefusal(null);
    put();
  };
  const close = () => {
    setLeaving(null);
    setDeleting(null);
  };
  const run = (request: LessonMenuRequest, lesson: LessonMenuLesson | null) => {
    if (!lesson || request.wait.waiting) return;
    setRefusal(null);
    request.run(lesson, (error) => (error === undefined ? close() : setRefusal(error)));
  };
  // Only the answer was lost: the lesson is gone from the list that has been read again.
  const asked = leaving ?? deleting;
  if (asked && refusal !== null && stillThere?.(asked.id) === false) close();
  // The questions keep their words while the dialog slides away.
  const left = useLatched(leaving);
  const deleted = useLatched(deleting);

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
      case 'leave':
        ask(() => setLeaving(lesson));
        break;
      case 'delete':
        ask(() => setDeleting(lesson));
        break;
    }
  };

  const reasonOf = (wait: LessonMenuRequest['wait']) => (wait.waiting ? waitText.retryIn(wait.seconds) : null);
  const waits = { handout: reasonOf(handout.wait), leave: reasonOf(leave.wait), remove: reasonOf(remove.wait) };

  // In one piece: «…, ср,» at the end of a line and «30 декабря, 17:00» on the next were read with a stumble.
  const whenOf = (lesson: LessonMenuLesson) =>
    lesson.startsAt ? keepTogether(formatLessonWhen(lesson.startsAt, now, locale, dict.planner.common.days, zone)) : dict.planner.common.noTimeShort;
  // A name is not torn, and the dot of «Открытое занятие · Логарифмы» does not hang at the end of a line.
  const held = (question: string, lesson: LessonMenuLesson) => keepDots(keepNames(question, lesson.studentNames));

  return {
    actionsOf: (lesson) => lessonMenuRows(lesson, dict, m.planner, waits).map((row) => ({ ...row, onPress: () => press(row.key, lesson) })),
    openHandout: (lesson) => openHandout(lesson, false),
    asking,
    questions: (
      <>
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
