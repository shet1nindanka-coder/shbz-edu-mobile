import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, Notice, Spinner, Text } from '@/ui';

import { planRetryOffered, type PlanState } from './plan-state';
import { usePlanErrorText } from './use-plan-error-text';

export type PlanStatusBlockProps = {
  state: PlanState;
  /** Raw `planError` of the participant (`plan-error:<code>`, a legacy sentence or null). */
  planError: string | null;
  /** «ИИ подбирает задания…» (lesson) / «ИИ подбирает задание…» (homework draft). */
  selectingLabel: string;
  /** A failed plan can be retried only while AI selection is available; a lost one always. */
  aiAvailable: boolean;
  /** The retry request of this participant is running. */
  retrying: boolean;
  /** Another request of this participant is running, or the plan limit is cooling down. */
  retryDisabled?: boolean;
  onRetry: () => void;
  /** Under the reason: where the numbers are that the pick could not take. */
  more?: ReactNode;
  testID?: string;
};

/**
 * AI-plan state of one participant on a board (docs/spec/05-teacher-lessons-plans.md §1.3 items 2–4):
 * the spinner while the plan is being built, «ИИ не подобрал номера» of a pick lost for 15 minutes, or the stored plan
 * error — the last two with «Повторить», where the same request can end in another answer (`planRetryHelps`). Renders nothing
 * for a ready participant. The site's `planLost` («задача потерялась при перезапуске сервера») is about the server, and «задача» is a
 * maths problem to a teacher.
 */
export function PlanStatusBlock({ state, planError, selectingLabel, aiAvailable, retrying, retryDisabled = false, onRetry, more, testID }: PlanStatusBlockProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const common = dict.planner.common;
  const errorTextOf = usePlanErrorText();

  const retry = (
    <Button
      label={common.retry}
      size="sm"
      variant="outline"
      loading={retrying}
      disabled={retryDisabled}
      onPress={onRetry}
      testID={testID ? `${testID}-retry` : undefined}
    />
  );

  if (state.pending) {
    return (
      <View accessibilityRole="progressbar" accessibilityLabel={selectingLabel} accessibilityLiveRegion="polite" style={styles.pending} testID={testID ? `${testID}-pending` : undefined}>
        <Spinner size={theme.sizes.icon.sm} color="accentSolid" />
        <Text variant="small" color="textMuted" style={styles.pendingText}>
          {selectingLabel}
        </Text>
      </View>
    );
  }

  if (state.stale) {
    return <Notice tone="error" text={m.planner.planState.pickFailed} action={retry} testID={testID ? `${testID}-stale` : undefined} />;
  }

  if (planError !== null) {
    return (
      <Notice
        tone="error"
        text={errorTextOf(planError)}
        action={planRetryOffered(state, planError, aiAvailable) ? retry : undefined}
        testID={testID ? `${testID}-error` : undefined}
      >
        {more}
      </Notice>
    );
  }

  return null;
}

const useStyles = makeStyles((t) => ({
  pending: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs, minHeight: t.sizes.icon.lg },
  pendingText: { flex: 1 },
}));
