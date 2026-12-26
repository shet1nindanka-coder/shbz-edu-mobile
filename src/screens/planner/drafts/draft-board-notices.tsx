import { View } from 'react-native';

import { errorText } from '@/api';
import type { HomeworkPlanBoardModel } from '@/api/types';
import { HandoutNotice } from '@/components/lessons';
import type { Handout } from '@/components/lessons';
import { refreshFailureOf } from '@/components/load-failure';
import { RetryWaitLine } from '@/components/retry-wait';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Button, Notice, Text, TextButton } from '@/ui';

import type { DraftBoardController } from './use-draft-board';

/** The answer to the last action; after an issue — with «Отменить» while the homework can be taken back. */
export function DraftAnswer({ controller, testID }: { controller: DraftBoardController; testID: string }) {
  const { dict, m } = useI18n();
  const { notice, undoAssignmentIds: undoIds } = controller;
  if (!notice) return null;
  return (
    <Notice
      tone={notice.tone}
      text={notice.text}
      action={
        undoIds ? (
          <TextButton label={dict.planner.common.undo} disabled={controller.anyBusy} onPress={() => controller.undoIssue(undoIds)} testID={`${testID}-undo`} />
        ) : undefined
      }
      onDismiss={controller.dismissNotice}
      dismissLabel={m.common.actions.close}
      testID={testID}
    />
  );
}

export type DraftBoardNoticesProps = {
  plan: HomeworkPlanBoardModel;
  controller: DraftBoardController;
  handout: Handout;
  /** The deadline has passed and somebody has not got the homework. */
  deadlinePassed: boolean;
  onDeadline: () => void;
  /** The answer to the last action stands under the list (`PlannerDraftBoardScreen`). */
  answerBelow: boolean;
};

/**
 * What the homework-draft board says above its students (97-sync-staff §2.7): a failed refresh, the passed deadline with the
 * way to a new one, AI unavailable, the answer to the last action with the cool-down line, the students the homework
 * could not be assigned to, a handout that did not open — and, for a screen reader only, «Готово 1 из 3…» of a draft for several.
 * Each line appears only while it has something to say.
 */
export function DraftBoardNotices({ plan, controller, handout, deadlinePassed, onDeadline, answerBelow }: DraftBoardNoticesProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.planner.homeworkPlans.board;
  const { waits, board, issueFailures, allIssued } = controller;
  const waitSeconds = Math.max(waits.plan.seconds, waits.items.seconds, waits.draft.seconds);
  // No connection and a busy server over a shown board are silent: the read is repeated by itself (96 R36).
  const stale = refreshFailureOf(board);
  const readyOf = format(dict.planner.common.readyOf, { ready: controller.readyCount, total: plan.participants.length });

  return (
    <>
      {/* Cached data stays on screen when a refresh fails: say so instead of replacing it. */}
      {stale ? <Notice tone="error" text={errorText(stale.error, m.common.errors.generic)} testID="draft-refresh-error" /> : null}

      {deadlinePassed ? (
        <Notice
          tone="error"
          text={t.deadlinePassed}
          action={<Button label={t.deadlinePanel} size="sm" variant="outline" leftIcon="calendar" disabled={controller.anyBusy} onPress={onDeadline} testID="draft-deadline-passed-pick" />}
          testID="draft-deadline-passed"
        />
      ) : null}

      {!plan.aiAvailable && !allIssued ? <Notice tone="warning" text={t.aiUnavailable} testID="draft-ai-unavailable" /> : null}

      {answerBelow ? null : <DraftAnswer controller={controller} testID="draft-notice" />}
      {/* Outside the notice: dismissing it does not unlock the buttons, so the reason stays as long as the lock. */}
      <RetryWaitLine seconds={waitSeconds} testID="draft-wait" />

      {issueFailures.length > 0 ? (
        <Notice tone="error" title={t.issueFailures} onDismiss={controller.dismissIssueFailures} dismissLabel={m.common.actions.close} testID="draft-issue-failures">
          <View style={styles.failures}>
            {issueFailures.map((failure) => (
              <Text key={failure.participantId} variant="small" color="dangerText" testID={`draft-issue-failure-${failure.participantId}`}>
                <Text variant="smallBold" color="dangerText">
                  {failure.name}
                </Text>
                {`: ${failure.message}`}
              </Text>
            ))}
          </View>
        </Notice>
      ) : null}

      <HandoutNotice handout={handout} testID="draft-handout-error" />

      {/* Heard only, as on the lesson: every row whose set is on its way spins by itself, and the line moved the list down and up. */}
      {controller.pendingCount > 0 && plan.participants.length > 1 ? (
        <View accessible accessibilityRole="progressbar" accessibilityLabel={readyOf} accessibilityLiveRegion="polite" style={styles.progress} testID="draft-ready-of" />
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  failures: { gap: t.space.xs },
  // Out of the column: a part without height would still bring its gap.
  progress: { position: 'absolute', width: t.borders.hairline, height: t.borders.hairline },
}));
