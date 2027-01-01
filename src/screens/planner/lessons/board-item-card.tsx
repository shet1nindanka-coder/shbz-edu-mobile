import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { HomeworkNumberStatus, LessonBoardItem } from '@/api/types';
import { MathContent } from '@/components/math';
import { statusLabel } from '@/components/numbers';
import { shortDay } from '@/domain/dates';
import { isCountedAsSolved } from '@/domain/homework-solved';
import { keepEnd } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Badge, Card, IconButton, Text, TextButton, accessibilityLabelOf } from '@/ui';

import type { CardReveal } from '../shared/use-card-reveal';
import { SubmissionInfo, type SubmissionInfoProps } from './submission-info';

export type BoardItemCardProps = {
  item: LessonBoardItem;
  /** The student's mark of the number as it is now (`useMarkNow`); `item.studentStatus` is the one from before the lesson. */
  markNow?: HomeworkNumberStatus | null;
  /** Another request of this participant is running, or set saves are cooling down: no removal now. */
  busy: boolean;
  spentMinutes?: number;
  now: number;
  /** The lesson is running. */
  live: boolean;
  /** He had the number solved before this lesson, which is still ahead (`isSolvedBefore`): what the check of its tile means. */
  solvedBefore?: boolean;
  /** Nobody has looked at this solution (`unseenSolution`): why the check could not read it is said beside the photo again. */
  unseen?: boolean;
  /** The number is opened for its solution: it waits, or has waited since the numbers of this student were opened (`useOpenedForSolution`). */
  solutionFirst?: boolean;
  /** The answer of the bank stands under the statement: one choice for all the numbers of the page. */
  answerShown: boolean;
  onToggleAnswer: () => void;
  /** The number that has just been taken out with this very bin, while it can be put back. */
  removed?: ReactNode;
  /** The number and what it is opened for — its solution, else its statement — are brought into sight over the marks (`useCardReveal`). */
  reveal?: CardReveal;
  onRemove: () => void;
  onHistory: () => void;
  onOpenPhoto: (index: number) => void;
  /** See `SubmissionInfo`. */
  photos?: SubmissionInfoProps['photos'];
  /** Opens «Решение» of the latest submission (a finished or a failed check). */
  onReview: () => void;
};

/**
 * The ONE card of the number picked in a student's grid (docs/spec/05-teacher-lessons-plans.md §1.3 "Item
 * row"; layout: mockup `T-board`): the number with why it is in the set, when that tells something and until it has a result — the two things done
 * to a number besides its result — its status history and taking it out of the set — as icon buttons, its
 * statement in a soft panel and the latest submission with the check's remarks. A number that waits for the teacher, or has a solution
 * nobody has looked at, is opened for that solution: with nine tiles over it that stood under the marks, and «отметить можно, ничего не увидев» — so there it comes before the
 * statement, and stays there once it is marked, in its window too. Give the card the item's id as its `key`. The student's own status
 * of the number is spelled out only when it is «не решено», or before the lesson when its tile has the check of a solved one. The result buttons stay under the card,
 * always in the same place.
 *
 * The bank's answer is under the statement behind «Показать ответ»: a teacher who prepares the lesson solved every number by hand,
 * though the page knew it. Closed at first — the screen may be turned to the student; a number without an answer has no link.
 */
export function BoardItemCard({ item, markNow = null, busy, spentMinutes, now, live, solvedBefore = false, unseen = false, solutionFirst = false, answerShown, onToggleAnswer, removed, reveal, onRemove, onHistory, onOpenPhoto, photos, onReview }: BoardItemCardProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  const common = dict.planner.common;
  const numberSign = format(common.numberSign, { n: item.number });
  const t = m.planner.lessonBoard;
  const reasons: Record<string, string> = t.reasons;
  const answer = item.answerLatex?.trim() || null;
  // As it was when the card came: nothing changes its place under the finger that marks it.
  const [waited] = useState(solutionFirst);
  const opensOnSolution = waited && item.submission !== null;
  const shown = { ref: reveal?.shownRef, onLayout: reveal?.onShownLayout, collapsable: false } as const;
  const statement = (
    <View {...(opensOnSolution ? null : shown)}>
      {item.conditionLatex ? (
        <MathContent value={item.conditionLatex} variant="bare" />
      ) : (
        <Text variant="small" color="textMuted">
          {m.common.math.noStatement}
        </Text>
      )}
    </View>
  );
  // «уже в ДЗ до 24 дек.» is the one caption when the number sits in an active homework of the student
  // (93-sync-lessons §2.7.4): a fact, grey; the reason is still read out. Done there already, it says so in place of the date.
  const mark = markNow ?? item.studentStatus;
  const countedInHomework = item.inHomeworkUntil !== null && isCountedAsSolved(mark);
  const inHomework = !item.inHomeworkUntil
    ? null
    : countedInHomework
      ? mark === 'GREEN'
        ? t.solvedInHomework
        : keepEnd(t.countedInHomework)
      : format(dict.planner.lessonBoard.row.inHomeworkUntil, { date: shortDay(item.inHomeworkUntil, locale, zone, now) });
  // Once the number has a result the reason is over: beside a mark «новый номер» reads as the state of the work.
  const reason = item.result === null ? (reasons[item.reason] ?? t.reasons.NEW) : null;
  // «новый номер» is nearly every number: it is only spoken. «пробел в теме» and «повторение» tell something.
  const caption = inHomework ?? (item.reason in reasons && item.reason !== 'NEW' ? reason : null);
  // Main part only, until the lesson gives a result: the student's current status of the number. Only the
  // one that asks for attention is drawn (red), and the one the check of its tile stands for; every status is still read out.
  const studentStatus = (!item.isExtra || solvedBefore) && item.result === null && !countedInHomework ? item.studentStatus : null;
  const statusText = studentStatus ? statusLabel(studentStatus, m.common.statuses) : null;
  const statusShown = statusText !== null && (studentStatus === 'RED' || solvedBefore);
  const submissionInfo = (part?: SubmissionInfoProps['part']) =>
    item.submission ? (
      <SubmissionInfo
        submission={item.submission}
        part={part}
        spentMinutes={spentMinutes}
        now={now}
        live={live}
        result={item.result}
        unread={item.result === null || unseen}
        onOpenPhoto={onOpenPhoto}
        photos={photos}
        onReview={item.submission.status === 'DONE' || item.submission.status === 'FAILED' ? onReview : undefined}
        numberLabel={numberSign}
        testID={`lesson-item-submission-${item.id}`}
      />
    ) : null;

  return (
    <View ref={reveal?.cardRef} collapsable={false} style={styles.block} testID={`lesson-item-${item.id}`}>
      <View style={styles.head}>
        <View accessible accessibilityLabel={accessibilityLabelOf([numberSign, item.isExtra ? dict.planner.lessonBoard.extraChip : null, reason, inHomework, statusText])} style={styles.titles}>
          <View style={styles.number}>
            <Text variant="bodyBold" tabular numberOfLines={1}>
              {numberSign}
            </Text>
            {/* There is no caption over the extra tiles: the number says itself that it is one (98 §3.7). */}
            {item.isExtra ? <Badge tone="none" label={dict.planner.lessonBoard.extraChip} /> : null}
          </View>
          {caption || statusShown ? (
            <Text variant="small" color="textMuted" numberOfLines={2} testID={inHomework ? `lesson-item-in-homework-${item.id}` : `lesson-item-caption-${item.id}`}>
              {caption}
              {statusShown ? (
                <Text variant="small" color={studentStatus === 'RED' ? 'redText' : 'textMuted'}>
                  {[caption ? ' · ' : '', statusText].join('')}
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
          accessibilityLabel={format(dict.planner.homeworkPlans.board.removeNumber, { n: item.number })}
          disabled={busy}
          onPress={onRemove}
          testID={`lesson-item-remove-${item.id}`}
        />
      </View>

      {removed}

      {opensOnSolution ? <View {...shown}>{submissionInfo('line')}</View> : null}

      {item.conditionLatex || answer ? (
        <Card style={styles.statement}>
          {statement}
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
        statement
      )}

      {submissionInfo(opensOnSolution ? 'photos' : undefined)}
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
