import { View, useWindowDimensions } from 'react-native';

import type { JoinDecision, LessonJoinRequestRow } from '@/api/types';
import { formatClockTime } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { makeStyles, useTheme } from '@/theme';
import { Button, Card, Icon, Spinner, Text, TextButton, accessibilityLabelOf, useStatusAnnouncement } from '@/ui';

import type { JoinAnswer, JoinAnswers } from './board-logic';

export type JoinRequestsProps = {
  requests: readonly LessonJoinRequestRow[];
  /** What has been answered to them (`useJoinAnswers`). */
  answers: JoinAnswers;
  disabled: boolean;
  /** Inside the panel of the class (a tablet), not a card of its own: over both panels it took a third of the student's numbers. */
  flat?: boolean;
  onAnswer: (requestId: string, decision: JoinDecision) => void;
  onUndo: (requestId: string) => void;
};

/** Half of a narrower tablet has no room for the name beside two buttons: «Мария / Волкова», «Просьба в / 17:24». */
const BESIDE_MIN_WINDOW = 1000;

/**
 * «Просятся на занятие» (the site's `LessonJoinRequests`): late students of a running open lesson who asked
 * to join. «Пустить» makes the student a participant (his card appears below — give him numbers), «Отказать»
 * answers him. Oldest first; the time is the device's own.
 *
 * A participant cannot be taken out again, so an answer waits a few seconds before it is sent: in place of the two buttons of that
 * request stand «Пускаем на занятие» and «Отменить». The other requests keep theirs. Answered, the row says «На занятии» where it stood
 * until the teacher looks elsewhere: the class under it does not come up under the finger.
 */
export function JoinRequests({ requests, answers, disabled, flat = false, onAnswer, onUndo }: JoinRequestsProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const t = dict.schedule.board;
  const beside = useWindowDimensions().width >= BESIDE_MIN_WINDOW && theme.tablet;
  const content = (
    <>
      {/* A title has no count (98 §3.2): every request is on the screen; how many there are is spoken. */}
      <Text variant="sectionTitle" accessibilityRole="header" accessibilityLabel={format(t.joinRequestsTitle, { n: requests.length })}>
        {m.planner.lessonBoard.joinRequests}
      </Text>
      <Hint>
        <Text variant="small" color="textMuted">
          {t.joinRequestsHint}
        </Text>
      </Hint>
      {requests.map((request) => (
        <JoinRequest
          key={request.id}
          request={request}
          answer={answers[request.id] ?? null}
          disabled={disabled}
          beside={beside}
          onAnswer={(decision) => onAnswer(request.id, decision)}
          onUndo={() => onUndo(request.id)}
        />
      ))}
    </>
  );
  return flat ? (
    <View style={styles.card} testID="lesson-join-requests">
      {content}
    </View>
  ) : (
    <Card style={styles.card} testID="lesson-join-requests">
      {content}
    </Card>
  );
}

type JoinRequestProps = {
  request: LessonJoinRequestRow;
  answer: JoinAnswer | null;
  disabled: boolean;
  /** The buttons stand beside the name, not under it. */
  beside: boolean;
  onAnswer: (decision: JoinDecision) => void;
  onUndo: () => void;
};

function JoinRequest({ request, answer, disabled, beside, onAnswer, onUndo }: JoinRequestProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.schedule.board;
  const undo = dict.planner.common.undo;
  const given = answer && answer.phase !== 'refused' ? answer : null;
  const refused = answer?.phase === 'refused' ? answer.error : null;
  const done = given?.phase === 'done';
  const words = m.planner.lessonBoard.join;
  const text = !given ? null : given.decision === 'approve' ? (done ? words.admitted : words.admitting) : done ? words.declined : words.declining;
  // The buttons are gone under the finger: what stands there now is spoken, and that there is a way back.
  useStatusAnnouncement(given?.phase === 'waiting' ? `${text}. ${undo}` : done ? accessibilityLabelOf([request.studentName, text]) : refused);

  return (
    <View style={beside ? styles.requestInRow : styles.request} testID={`lesson-join-request-${request.id}`}>
      <View style={beside ? styles.whoInRow : styles.who}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {request.studentName}
        </Text>
        <Text variant="small" color="textMuted" tabular>
          {format(t.joinRequestedAt, { time: formatClockTime(request.createdAt, locale, zone) })}
        </Text>
        {refused ? (
          <Text variant="smallStrong" color="redText" accessibilityRole="alert" testID={`lesson-join-error-${request.id}`}>
            {refused}
          </Text>
        ) : null}
      </View>
      {given ? (
        <View style={styles.answer} testID={`lesson-join-answer-${request.id}`}>
          <View
            accessible
            accessibilityRole={given.phase === 'sending' ? 'progressbar' : undefined}
            accessibilityLabel={accessibilityLabelOf([text, request.studentName])}
            style={styles.answerText}
          >
            {given.phase === 'sending' ? <Spinner size={theme.sizes.icon.sm} color="accentSolid" /> : null}
            {done ? <Icon name={given.decision === 'approve' ? 'check' : 'close'} size={theme.sizes.icon.sm} color="textMuted" /> : null}
            <Text variant="small" color="textMuted">
              {text}
            </Text>
          </View>
          {given.phase === 'waiting' ? (
            <TextButton label={undo} accessibilityLabel={`${undo}: ${request.studentName}`} onPress={onUndo} testID={`lesson-join-undo-${request.id}`} />
          ) : null}
        </View>
      ) : (
        <View style={styles.buttons}>
          <Button
            label={t.joinApprove}
            size="sm"
            leftIcon="check"
            disabled={disabled}
            onPress={() => onAnswer('approve')}
            accessibilityLabel={`${t.joinApprove}: ${request.studentName}`}
            testID={`lesson-join-approve-${request.id}`}
          />
          <Button
            label={t.joinDecline}
            size="sm"
            variant="outline"
            leftIcon="close"
            disabled={disabled}
            onPress={() => onAnswer('decline')}
            accessibilityLabel={`${t.joinDecline}: ${request.studentName}`}
            testID={`lesson-join-decline-${request.id}`}
          />
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  // A wide tablet has the room for the answer next to the name; elsewhere the buttons stand under it.
  requestInRow: { flexDirection: 'row', alignItems: 'center', gap: t.space.lg },
  whoInRow: { flex: 1, minWidth: 0, gap: t.space.xxxs },
  request: { gap: t.space.sm },
  who: { gap: t.space.xxs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  // As high as the buttons it stands for: nothing under it moves.
  answer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', columnGap: t.space.md, minHeight: t.sizes.control.sm },
  answerText: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
}));
