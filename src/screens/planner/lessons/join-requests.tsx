import { View } from 'react-native';

import type { JoinDecision, LessonJoinRequestRow } from '@/api/types';
import { formatClockTime } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles } from '@/theme';
import { Button, Card, Text } from '@/ui';

export type JoinRequestsProps = {
  requests: readonly LessonJoinRequestRow[];
  /** The request being decided (its buttons spin, the others wait). */
  deciding: { requestId: string; decision: JoinDecision } | null;
  disabled: boolean;
  onDecide: (requestId: string, decision: JoinDecision) => void;
};

/**
 * «Просятся на занятие» (the site's `LessonJoinRequests`): late students of a running open lesson who asked
 * to join. «Пустить» makes the student a participant (his card appears below — give him numbers), «Отказать»
 * answers him. Oldest first; the time is the device's own.
 */
export function JoinRequests({ requests, deciding, disabled, onDecide }: JoinRequestsProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.board;
  return (
    <Card style={styles.card} testID="lesson-join-requests">
      {/* A title has no count (98 §3.2): every request is on the screen; how many there are is spoken. */}
      <Text variant="sectionTitle" accessibilityRole="header" accessibilityLabel={format(t.joinRequestsTitle, { n: requests.length })}>
        {m.planner.lessonBoard.joinRequests}
      </Text>
      <Hint>
        <Text variant="small" color="textMuted">
          {t.joinRequestsHint}
        </Text>
      </Hint>
      {requests.map((request) => {
        const busy = deciding?.requestId === request.id ? deciding.decision : null;
        return (
          <View key={request.id} style={styles.request} testID={`lesson-join-request-${request.id}`}>
            <View style={styles.who}>
              <Text variant="bodyStrong" numberOfLines={2}>
                {request.studentName}
              </Text>
              <Text variant="small" color="textMuted" tabular>
                {format(t.joinRequestedAt, { time: formatClockTime(request.createdAt, locale, zone) })}
              </Text>
            </View>
            <View style={styles.buttons}>
              <Button
                label={busy === 'approve' ? t.joinApproving : t.joinApprove}
                size="sm"
                leftIcon="check"
                loading={busy === 'approve'}
                disabled={disabled || deciding !== null}
                onPress={() => onDecide(request.id, 'approve')}
                accessibilityLabel={`${t.joinApprove}: ${request.studentName}`}
                testID={`lesson-join-approve-${request.id}`}
              />
              <Button
                label={busy === 'decline' ? t.joinDeclining : t.joinDecline}
                size="sm"
                variant="outline"
                leftIcon="close"
                loading={busy === 'decline'}
                disabled={disabled || deciding !== null}
                onPress={() => onDecide(request.id, 'decline')}
                accessibilityLabel={`${t.joinDecline}: ${request.studentName}`}
                testID={`lesson-join-decline-${request.id}`}
              />
            </View>
          </View>
        );
      })}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  // A tablet has the room for the answer next to the name; on a phone the buttons stand under it.
  request: t.tablet ? { flexDirection: 'row', alignItems: 'center', gap: t.space.lg } : { gap: t.space.sm },
  who: t.tablet ? { flex: 1, minWidth: 0, gap: t.space.xxxs } : { gap: t.space.xxs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
}));
