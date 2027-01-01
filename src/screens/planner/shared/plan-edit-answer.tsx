import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { PlanErrorRaw } from '@/api/types';
import { planErrorCodeOf } from '@/domain/plan-error';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, Notice, Spinner, Text } from '@/ui';

import { useEditWish } from './edit-answer';
import { exampleNumbers, planRetryOffered, quotedWish, type PlanState } from './plan-state';
import { usePlanErrorText } from './use-plan-error-text';

export type PlanEditAnswerProps = {
  participantId: string;
  /** The numbers of the set, as their tiles stand under this line. */
  items: readonly { number: string }[];
  state: PlanState;
  planError: PlanErrorRaw;
  /** «ИИ подбирает задания…» (lesson) / «ИИ подбирает задание…» (homework draft). */
  selectingLabel: string;
  /** This answer was closed by the teacher (`useClosedPlanAnswers`). */
  closed: boolean;
  onClose: () => void;
  /** A failed edit can be retried only while AI selection is available; a lost one always. */
  aiAvailable: boolean;
  retrying: boolean;
  retryDisabled?: boolean;
  onRetry: () => void;
  /** Under the reason: where the numbers are that the pick could not take. */
  more?: ReactNode;
  testID: string;
};

/**
 * The state of the AI over the numbers of a set that has them, on a lesson and on a homework draft: the spinner while it edits, and
 * what came of an edit that changed nothing. Nothing is broken then — the numbers are where they were — so the answer is a quiet
 * notice with a ✕: in red under a long set it was found by nobody, or read as «the lesson has failed». It stands first, because the
 * sheet comes back scrolled to its top. When the app knows what was asked, it quotes it and says how to ask better; after a restart it does
 * not, and «по этой просьбе» pointed at nothing: then it is the last request.
 */
export function PlanEditAnswer({ participantId, items, state, planError, selectingLabel, closed, onClose, aiAvailable, retrying, retryDisabled = false, onRetry, more, testID }: PlanEditAnswerProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const errorTextOf = usePlanErrorText();
  const wish = useEditWish(participantId);

  if (state.pending) {
    return (
      <View accessibilityRole="progressbar" accessibilityLabel={selectingLabel} accessibilityLiveRegion="polite" style={styles.pending} testID={`${testID}-pending`}>
        <Spinner size={theme.sizes.icon.sm} color="accentSolid" />
        <Text variant="small" color="textMuted" style={styles.pendingText}>
          {selectingLabel}
        </Text>
      </View>
    );
  }
  if (closed || (!state.stale && planError === null)) return null;

  const t = m.planner.planState;
  const text =
    planError === null
      ? // Lost on the way: that nothing has changed is all there is to say.
        undefined
      : planErrorCodeOf(planError) !== 'editNoChanges'
        ? errorTextOf(planError)
        : wish
          ? format(t.editNoChanges, { wish: quotedWish(wish), numbers: exampleNumbers(items) })
          : t.editNoChangesOld;
  const retry = planRetryOffered(state, planError, aiAvailable);
  return (
    <Notice
      tone="neutral"
      title={t.editFailed}
      text={text}
      onDismiss={onClose}
      dismissLabel={m.common.actions.close}
      action={
        retry ? (
          <Button label={dict.planner.common.retry} size="sm" variant="outline" loading={retrying} disabled={retryDisabled} onPress={onRetry} testID={`${testID}-retry`} />
        ) : undefined
      }
      testID={`${testID}-answer`}
    >
      {more}
    </Notice>
  );
}

const useStyles = makeStyles((t) => ({
  pending: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, minHeight: t.sizes.icon.lg },
  pendingText: { flex: 1 },
}));
