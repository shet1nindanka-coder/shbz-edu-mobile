import type { ReactElement } from 'react';
import { useWindowDimensions } from 'react-native';

import type { LessonBoardModel } from '@/api/types';
import { useLessonHeaderActions } from '@/components/lesson-call-button';
import type { Handout } from '@/components/lessons';
import { useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useTheme } from '@/theme';
import { Button } from '@/ui';

import { lessonStateAction, showsWhiteboardButton } from './board-logic';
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
 * From this window on (an iPad on its side) the header has room for the lesson's buttons next to the title. On a portrait
 * one a long title was left a word of width beside «Доска» and «Видеозвонок с 17:25», and the header changed its height
 * with every new label of the call button: the two then stand in a row under it, and the action of the moment under the
 * class, where a phone has it too.
 */
const HEADER_MIN_WINDOW = 1180;

/**
 * The buttons of a lesson (owner 22 – 23.12.2026; 95-sync-lessons §2.3.2, 96 R2, R3): the whiteboard and the call in the
 * header, and ONE action of the current state — «Скачать PDF» before the start, «Завершить занятие» while it runs,
 * «Выдать ДЗ по итогам» after it; nothing in the five minutes when the students may enter and the lesson has not begun.
 * Everything else is in «⋯».
 */
export function useLessonBoardActions(
  lesson: LessonBoardModel,
  controller: LessonBoardController,
  { handout, openHandout, onFinish }: { handout: Handout; openHandout: () => void; onFinish: () => void },
): LessonBoardActions {
  const theme = useTheme();
  const window = useWindowDimensions();
  const navigation = useAppNavigation();
  const { dict } = useI18n();
  const t = dict.planner.lessonBoard;
  const inHeader = theme.tablet && window.width >= HEADER_MIN_WINDOW;

  // The lesson's whiteboard, inside its window (30 min before the start … 1 h after the end), re-checked with
  // the board's clock: the main action while the lesson has not ended (94 R9).
  const whiteboard = showsWhiteboardButton(lesson, controller.now) ? (
    <Button
      label={dict.whiteboard.open}
      leftIcon="pen"
      variant={lesson.status === 'FINISHED' ? 'outline' : 'primary'}
      onPress={() => navigation.open({ screen: 'board.main', lessonId: lesson.id })}
      testID="lesson-whiteboard"
    />
  ) : null;

  const hasNumbers = lesson.participants.some((participant) => participant.items.length > 0);
  let action: ReactElement | null = null;
  switch (lessonStateAction(lesson, controller.now)) {
    case 'handout':
      action = (
        <Button
          label={t.downloadPdf}
          variant="outline"
          leftIcon="fileDown"
          fullWidth={!inHeader}
          disabled={!hasNumbers || handout.wait.waiting}
          accessibilityLabel={hasNumbers ? t.downloadPdf : `${t.downloadPdf}. ${t.pdfNoNumbers}`}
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
          fullWidth={!inHeader}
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
          label={t.issueHomework}
          variant="primary"
          leftIcon="send"
          fullWidth={!inHeader}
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
    trailing: inHeader ? action : null,
    testID: 'lesson-header-actions',
  });
  const ownRow = theme.tablet && !inHeader;
  return { header: ownRow ? null : header, underHeader: ownRow ? header : null, underClass: inHeader ? null : action };
}
