import type { ReactNode } from 'react';
import { View } from 'react-native';

import type { LessonBoardItem } from '@/api/types';
import { MathContent } from '@/components/math';
import { statusLabel } from '@/components/numbers';
import { shortDay } from '@/domain/dates';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Badge, Card, IconButton, Text, TextButton, accessibilityLabelOf, useStatusAnnouncement } from '@/ui';

import { SubmissionInfo } from './submission-info';

export type BoardItemCardProps = {
  item: LessonBoardItem;
  /** Another request of this participant is running, or set saves are cooling down: no removal now. */
  busy: boolean;
  /** Why the last result save of this number failed. */
  error?: string;
  spentMinutes?: number;
  now: number;
  /** The lesson is running. */
  live: boolean;
  /** The answer of the bank stands under the statement: one choice for all the numbers of the page. */
  answerShown: boolean;
  onToggleAnswer: () => void;
  /** The number that has just been taken out with this very bin, while it can be put back. */
  removed?: ReactNode;
  onRemove: () => void;
  onHistory: () => void;
  onOpenPhoto: (index: number) => void;
  /** Opens «Решение» of the latest submission (a finished or a failed check). */
  onReview: () => void;
};

/**
 * The ONE card of the number picked in a student's grid (docs/spec/05-teacher-lessons-plans.md §1.3 "Item
 * row"; layout: mockup `T-board`): the number with why it is in the set — until it has a result — the two things done
 * to a number besides its result — its status history and taking it out of the set — as icon buttons, its
 * statement in a soft panel and the latest submission with the check's remarks. The student's own status
 * of the number is spelled out only when it is «не решено». The result buttons stay under the card,
 * always in the same place.
 *
 * The bank's answer is under the statement behind «Показать ответ»: a teacher who prepares the lesson solved every number by hand,
 * though the page knew it. Closed at first — the screen may be turned to the student; a number without an answer has no link.
 */
export function BoardItemCard({ item, busy, error, spentMinutes, now, live, answerShown, onToggleAnswer, removed, onRemove, onHistory, onOpenPhoto, onReview }: BoardItemCardProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const common = dict.planner.common;
  const numberSign = format(common.numberSign, { n: item.number });
  const t = m.planner.lessonBoard;
  const reasons: Record<string, string> = t.reasons;
  const answer = item.answerLatex?.trim() || null;
  const noStatement = (
    <Text variant="small" color="textMuted">
      {m.common.math.noStatement}
    </Text>
  );
  // «уже в ДЗ до 24 дек.» is the one caption when the number sits in an active homework of the student
  // (93-sync-lessons §2.7.4): a fact, grey; the reason is still read out.
  const inHomework = item.inHomeworkUntil
    ? format(dict.planner.lessonBoard.row.inHomeworkUntil, { date: shortDay(item.inHomeworkUntil, locale, zone, now) })
    : null;
  // Once the number has a result the reason is over: beside a mark «новый номер» reads as the state of the work.
  const reason = item.result === null ? (reasons[item.reason] ?? t.reasons.NEW) : null;
  const caption = inHomework ?? reason;
  // The row's error appears without moving focus: spoken on both platforms (an Android `alert` role alone
  // is silent), the web reads the alert.
  useStatusAnnouncement(error);

  // Main part only, until the lesson gives a result: the student's current status of the number. Only the
  // one that asks for attention is drawn (red); every status is still read out.
  const studentStatus = !item.isExtra && item.result === null ? item.studentStatus : null;
  const statusText = studentStatus ? statusLabel(studentStatus, m.common.statuses) : null;

  return (
    <View style={styles.block} testID={`lesson-item-${item.id}`}>
      <View style={styles.head}>
        <View accessible accessibilityLabel={accessibilityLabelOf([numberSign, item.isExtra ? dict.planner.lessonBoard.extraChip : null, reason, inHomework, statusText])} style={styles.titles}>
          <View style={styles.number}>
            <Text variant="bodyBold" tabular numberOfLines={1}>
              {numberSign}
            </Text>
            {/* There is no caption over the extra tiles: the number says itself that it is one (98 §3.7). */}
            {item.isExtra ? <Badge tone="none" label={dict.planner.lessonBoard.extraChip} /> : null}
          </View>
          {caption ? (
            <Text variant="small" color="textMuted" numberOfLines={1} testID={inHomework ? `lesson-item-in-homework-${item.id}` : undefined}>
              {caption}
              {studentStatus === 'RED' ? (
                <Text variant="small" color="redText">
                  {` · ${statusText}`}
                </Text>
              ) : null}
            </Text>
          ) : null}
        </View>
        <IconButton
          icon="history"
          variant="ghost"
          tint={theme.colors.textMuted}
          accessibilityLabel={format(m.planner.lessonBoard.historyAria, { number: numberSign })}
          onPress={onHistory}
          testID={`lesson-item-history-${item.id}`}
        />
        <IconButton
          icon="trash"
          variant="ghost"
          // Quiet, as on the student card: red belongs to the results, and the removal can be undone.
          tint={theme.colors.textMuted}
          accessibilityLabel={format(common.removeNumber, { n: item.number })}
          disabled={busy}
          onPress={onRemove}
          testID={`lesson-item-remove-${item.id}`}
        />
      </View>

      {removed}

      {item.conditionLatex || answer ? (
        <Card style={styles.statement}>
          {item.conditionLatex ? <MathContent value={item.conditionLatex} variant="bare" /> : noStatement}
          {answer && answerShown ? (
            <View style={styles.answer} testID={`lesson-item-answer-${item.id}`}>
              <Text variant="label" color="textMuted">
                {t.answer}
              </Text>
              <MathContent value={answer} variant="bare" />
            </View>
          ) : null}
          {answer ? (
            <TextButton
              label={answerShown ? t.hideAnswer : t.showAnswer}
              accessibilityLabel={`${answerShown ? t.hideAnswer : t.showAnswer}, ${numberSign}`}
              expanded={answerShown}
              onPress={onToggleAnswer}
              style={styles.answerLink}
              testID={`lesson-item-answer-toggle-${item.id}`}
            />
          ) : null}
        </Card>
      ) : (
        noStatement
      )}

      {item.submission ? (
        <SubmissionInfo
          submission={item.submission}
          spentMinutes={spentMinutes}
          now={now}
          live={live}
          unmarked={item.result === null}
          onOpenPhoto={onOpenPhoto}
          onReview={item.submission.status === 'DONE' || item.submission.status === 'FAILED' ? onReview : undefined}
          numberLabel={numberSign}
          testID={`lesson-item-submission-${item.id}`}
        />
      ) : null}

      {error ? (
        <Text variant="smallStrong" color="redText" accessibilityRole="alert" testID={`lesson-item-error-${item.id}`}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  block: { gap: t.space.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  titles: { flex: 1, minWidth: 0 },
  statement: { gap: t.space.sm },
  answer: { gap: t.space.xxs },
  answerLink: { alignSelf: 'flex-start' },
  number: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: t.space.sm, rowGap: t.space.xxxs },
}));
