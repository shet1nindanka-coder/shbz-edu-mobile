import { View } from 'react-native';

import { errorText } from '@/api';
import type { LessonBoardModel } from '@/api/types';
import { refreshFailureOf } from '@/components/load-failure';
import { RetryWaitLine } from '@/components/retry-wait';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Notice } from '@/ui';

import { refusalText } from '../shared/refusal';
import { needsSchedule } from './board-logic';
import { ScheduleBanner, type ScheduleBannerProps } from './schedule-banner';
import type { LessonBoardController } from './use-lesson-board';

export type BoardAnswersProps = {
  controller: LessonBoardController;
};

/**
 * The answers to what the teacher has just done, at the very top of the lesson board (95-sync-lessons §2.3.4): a refresh
 * that failed, the answer to the last action with the cool-down line. They are short-lived
 * and the screen scrolls up to them; what stands for longer is under the join requests (`BoardStanding`). A question answers for itself
 * (`shared/refusal`), a mark at its number, a handout in the card over the dock.
 */
export function BoardAnswers({ controller }: BoardAnswersProps) {
  const { m } = useI18n();
  const { waits, notice, board } = controller;
  // Result marks have their own line next to the result buttons (item-result-bar.tsx).
  const waitSeconds = Math.max(waits.plan.seconds, waits.items.seconds, waits.lesson.seconds);
  // No connection and a busy server over a shown board are silent: the read is repeated by itself (96 R36).
  const stale = refreshFailureOf(board);

  return (
    <>
      {stale ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID="lesson-refresh-error" /> : null}

      {notice ? (
        <Notice tone={notice.tone} text={notice.text} onDismiss={controller.dismissNotice} dismissLabel={m.common.actions.close} testID="lesson-notice" />
      ) : null}
      {/* Outside the notice: dismissing it does not unlock the buttons, so the reason stays as long as the lock. */}
      <RetryWaitLine seconds={waitSeconds} testID="lesson-wait" />
    </>
  );
}

export type BoardStandingProps = Pick<ScheduleBannerProps, 'pick' | 'onPick'> & {
  lesson: LessonBoardModel;
  /** Who hears of a change of the time (`toldLine`). */
  told: string | null;
  controller: LessonBoardController;
};

/**
 * What is true of the lesson for as long as it is: «no time yet» with the field that sets it, the AI pick switched off,
 * and for a screen reader how many sets are ready. Under the requests of late students, which are always the first block of a running
 * lesson. Each line appears only while it has something to say, so a quiet board starts with its class.
 */
export function BoardStanding({ lesson, told, controller, pick, onPick }: BoardStandingProps) {
  const styles = useStyles();
  const { dict } = useI18n();
  const { schedule, waits } = controller;

  return (
    <>
      {needsSchedule(lesson) ? (
        <ScheduleBanner
          pick={pick}
          onPick={onPick}
          pending={schedule.isPending}
          error={refusalText(schedule.error, dict.planner.lessonBoard.scheduleFailed)}
          waitSeconds={waits.lesson.seconds}
          // An open lesson that gets its first time: nobody could sign up before, and nobody is written to.
          told={lesson.isOpen ? null : told}
          onSchedule={(iso) => schedule.mutate(iso)}
        />
      ) : null}

      {/* The short site wording; what to do instead («добавляйте номера…») is the board itself. */}
      {!lesson.aiAvailable ? <Notice tone="warning" text={dict.planner.lessonCompose.aiUnavailable} testID="lesson-ai-unavailable" /> : null}

      {/* Heard only: every row whose set is on its way spins by itself, and a bare «3/4» over the class moved the page by a line. */}
      {controller.pendingCount > 0 && lesson.participants.length > 1 ? (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={format(dict.planner.common.readyOf, { ready: controller.readyCount, total: lesson.participants.length })}
          accessibilityLiveRegion="polite"
          style={styles.progress}
          testID="lesson-ready-of"
        />
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  // Out of the column: a part without height would still bring its gap.
  progress: { position: 'absolute', width: t.borders.hairline, height: t.borders.hairline },
}));
