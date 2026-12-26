import type { ReactElement } from 'react';
import { useWindowDimensions } from 'react-native';

import type { LessonBoardModel } from '@/api/types';
import { useLessonHeaderActions } from '@/components/lesson-call-button';
import type { Handout } from '@/components/lessons';
import { formatClockTime } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useTheme } from '@/theme';
import { Button, useWideTablet } from '@/ui';

import { lessonStateAction, showsWhiteboardButton, whiteboardOpensAt } from './board-logic';
import type { LessonBoardController } from './use-lesson-board';

export type LessonBoardActions = {
  /** The header's `aside`: «Доска» · «Видеозвонок» (· the action of the moment on a wide tablet); null — nothing to show. */
  header: ReactElement | null;
  /** The same buttons where a narrow tablet's header has no room for them: a row of their own under it. */
  underHeader: ReactElement | null;
  /** The one action of the lesson's state, where the header has no room for it: under the class. */
  underClass: ReactElement | null;
};

/**
 * An iPad on its side (`useWideTablet`) has room in the header for «Доска» and «Видеозвонок» next to the title, and from this window on for
 * the action of the moment as well: a smaller one, 1080 or 1133 wide, is the lowest window of all, and there a row of their own took the
 * statement of the number under the edge. On a portrait one a long title was left a word of width beside «Доска» and
 * «Видеозвонок с 17:25», and the header changed its height with every new label of the call button: the two then stand in a row under it,
 * and the action of the moment under the class, where a phone has it too.
 */
const ACTION_MIN_WINDOW = 1180;

/**
 * The buttons of a lesson (owner 22 – 23.12.2026; 95-sync-lessons §2.3.2, 96 R2, R3): the whiteboard and the call in the
 * header, and ONE action of the current state — «Задания (PDF)» before the start, «Завершить занятие» while it runs,
 * «Выдать ДЗ по итогам» after it; nothing in the five minutes when the students may enter and the lesson has not begun.
 * Everything else is in «⋯». Once homework has been given from the lesson (`homeworkGiven`) the last button is quiet and says
 * «Выдать ещё ДЗ»: the same green one looked as if nothing had been given.
 */
export function useLessonBoardActions(
  lesson: LessonBoardModel,
  controller: LessonBoardController,
  { handout, openHandout, onFinish, homeworkGiven }: { handout: Handout; openHandout: () => void; onFinish: () => void; homeworkGiven: boolean },
): LessonBoardActions {
  const theme = useTheme();
  const window = useWindowDimensions();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.lessonBoard;
  const pdfTasks = dict.students.review.pdfTasks;
  const inHeader = useWideTablet();
  const actionInHeader = inHeader && window.width >= ACTION_MIN_WINDOW;

  // The lesson's whiteboard, inside its window (30 min before the start … 1 h after the end), re-checked with
  // the board's clock: the main action while the lesson has not ended (94 R9). Earlier that day it stands there grey with its
  // hour, as the call does: beside «Видеозвонок с 17:10» its absence read as «there will be no board».
  const opensAt = whiteboardOpensAt(lesson, controller.now, zone);
  const whiteboard = showsWhiteboardButton(lesson, controller.now) ? (
    <Button
      label={dict.whiteboard.open}
      leftIcon="pen"
      variant={lesson.status === 'FINISHED' ? 'outline' : 'primary'}
      onPress={() => navigation.open({ screen: 'board.main', lessonId: lesson.id })}
      testID="lesson-whiteboard"
    />
  ) : opensAt !== null ? (
    <Button
      label={format(m.planner.lessonBoard.boardFrom, { time: formatClockTime(opensAt, locale, zone) })}
      // Two buttons with an hour each share the row of a phone only without the icon.
      leftIcon={theme.tablet ? 'pen' : undefined}
      variant="outline"
      disabled
      testID="lesson-whiteboard-soon"
    />
  ) : null;

  const hasNumbers = lesson.participants.some((participant) => participant.items.length > 0);
  let action: ReactElement | null = null;
  switch (lessonStateAction(lesson, controller.now)) {
    case 'handout':
      action = (
        <Button
          label={pdfTasks}
          variant="outline"
          leftIcon="fileDown"
          fullWidth={!actionInHeader}
          disabled={!hasNumbers || handout.wait.waiting}
          accessibilityLabel={hasNumbers ? pdfTasks : `${pdfTasks}. ${t.pdfNoNumbers}`}
          onPress={openHandout}
          testID="lesson-handout"
        />
      );
      break;
    case 'finish':
      action = (
        <Button
          label={controller.finish.isPending ? t.finishing : t.finish}
          variant="dark"
          fullWidth={!actionInHeader}
          loading={controller.finish.isPending}
          disabled={controller.waits.lesson.waiting}
          onPress={onFinish}
          testID="lesson-finish"
        />
      );
      break;
    case 'homework':
      action = (
        <Button
          label={homeworkGiven ? m.planner.lessonBoard.homework.more : t.issueHomework}
          variant={homeworkGiven ? 'outline' : 'primary'}
          leftIcon="send"
          fullWidth={!actionInHeader}
          onPress={() => navigation.open({ screen: 'planner.draftNew', lessonId: lesson.id })}
          testID="lesson-issue-homework"
        />
      );
      break;
    case null:
      break;
  }

  const header = useLessonHeaderActions({
    board: whiteboard,
    call: { lessonId: lesson.id, title: lesson.title, call: lesson.call, serverOffsetMs: controller.clockOffset },
    trailing: actionInHeader ? action : null,
    testID: 'lesson-header-actions',
  });
  const ownRow = theme.tablet && !inHeader;
  return { header: ownRow ? null : header, underHeader: ownRow ? header : null, underClass: actionInHeader ? null : action };
}
