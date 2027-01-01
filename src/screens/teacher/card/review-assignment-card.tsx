import { View } from 'react-native';

import type { TeacherHomeworkAssignment } from '@/api/types';
import { doneDayText } from '@/domain/done-homeworks';
import { factsOf, keepLead } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useScreenFocused } from '@/navigation';
import { useReadHomeworkNews } from '@/screens/shell';
import { makeStyles, useTheme } from '@/theme';
import { Badge, Card, CardPressArea, FactLine, Icon, ProgressBar, Text } from '@/ui';

import { unbrokenFacts } from '../facts-line';
import { HomeworkAiEditStatus } from './homework-ai-edit-status';
import { HomeworkActions, HomeworkArrived, HomeworkAside, HomeworkDeadline } from './homework-head';
import { ReviewHomework, type ReviewHomeworkProps } from './review-homework';
import { ReviewQuestionLink } from './review-question-link';
import { reviewSummary } from './review-summary';
import { useHomeworkAiEdit } from './use-homework-ai-edit';
import { useHomeworkPdf } from './use-homework-pdf';

export type ReviewAssignmentCardProps = ReviewHomeworkProps & {
  studentId: string;
  assignment: TeacherHomeworkAssignment;
  expanded: boolean;
  /** Under the fold «Выполненные ДЗ»: the label «Выполнено» would only repeat it. */
  folded: boolean;
  /** The card a history link led to: ringed for a moment after the list scrolled to it. */
  highlighted: boolean;
  /** `aiEnabled && homeworkPlanEnabled` — «Изменить с ИИ» stands on every card (disabled on somebody else's). */
  aiEditAvailable: boolean;
  /** `pressY` — where on the window the head was pressed: a card low on the screen is brought up as it opens. */
  onToggle: (pressY: number) => void;
  onCancel: () => void;
  /** Called right before a homework PDF opens in the file viewer. */
  onOpenViewer: () => void;
};

/**
 * One homework in the review list of a phone (the site's card head, owner decision 02.12.2026): the label
 * «ДЗ N · Тема» with the topics and the issue date, the deadline with the countdown, the status boxes
 * (solved of all, with mistakes, red, unmarked) with the progress bar under them, the actions «Изменить с ИИ» · «⋯»; beside the
 * figures stands the one thing the list is read for (`ReviewAside`), under them the way to a question of the student. The
 * state of the last AI edit is shown folded or not — its poll must not stop when the card is folded. A tap on
 * the head — its chevron says so — unfolds the review itself (`ReviewHomework`), and the rows of the bell about this homework go
 * out: he has it before his eyes.
 *
 * Under «Выполненные ДЗ» a card that is not opened is one thin row, as with the student: the title and its day; a caption only when there is news of it
 * — photos that came late or today, a question. With «Изменить с ИИ» and «⋯» on each, thirty-two of them were twenty screens (round 9).
 */
export function ReviewAssignmentCard({ studentId, assignment, expanded, folded, highlighted, now, aiEditAvailable, onToggle, onCancel, onOpenViewer, ...review }: ReviewAssignmentCardProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  useReadHomeworkNews(assignment.id, useScreenFocused() && expanded);
  const summary = reviewSummary(assignment, now, locale, dict, m, zone, { doubts: review.doubts, marked: review.marked, read: review.read, lost: review.lost.size, notSent: review.unfound.notSent, aiConsent: review.aiConsent });
  const facts = unbrokenFacts(summary.meta);
  const aiEdit = useHomeworkAiEdit(assignment.id, assignment.aiEdit);
  const pdf = useHomeworkPdf(assignment.id, summary.title, onOpenViewer);
  const aiEditStatus = <HomeworkAiEditStatus studentId={studentId} assignment={assignment} aiEdit={aiEdit} testID={`review-ai-edit-status-${assignment.id}`} />;

  if (folded && !expanded) {
    const day = doneDayText(assignment, { now, by: m.common.deadline.date, locale, zone });
    return (
      <Card padded={false} selected={highlighted} style={styles.thin} testID={`review-assignment-${assignment.id}`}>
        <CardPressArea
          accessibilityLabel={format(m.teacher.card.expand, { title: summary.title })}
          accessibilityParts={[summary.aside?.text ?? '', summary.arrived ?? '', summary.question?.text ?? '', summary.caption, format(m.teacher.card.countedOf, { n: assignment.solvedCount, total: assignment.totalNumbers })]}
          expanded={false}
          onPress={(event) => onToggle(event.nativeEvent.pageY)}
          testID={`review-assignment-toggle-${assignment.id}`}
          style={styles.thinHead}
        >
          <View style={styles.thinTexts}>
            <Text variant="bodyBold" accessibilityRole="header" numberOfLines={2}>
              {keepLead(summary.title)}
            </Text>
            <HomeworkAside aside={summary.aside} assignmentId={assignment.id} />
            <HomeworkArrived text={summary.arrived} assignmentId={assignment.id} />
          </View>
          <Text variant="small" color="textMuted" tabular testID={`review-done-day-${assignment.id}`}>
            {day}
          </Text>
          <Icon name="chevronDown" size={theme.sizes.icon.sm} color="textMuted" />
        </CardPressArea>
        <ReviewQuestionLink question={summary.question} onOpen={review.onOpenNumber} testID={`review-question-${assignment.id}`} />
        {aiEditStatus}
      </Card>
    );
  }

  return (
    <Card selected={highlighted} style={styles.card} testID={`review-assignment-${assignment.id}`}>
      {/* One element for screen readers: the topics, the deadline and the count are spoken with the title —
          they are what tells several homeworks of the same topic apart. */}
      <CardPressArea
        accessibilityLabel={format(expanded ? m.teacher.card.collapse : m.teacher.card.expand, { title: summary.title })}
        accessibilityParts={[summary.aside?.text ?? '', summary.arrived ?? '', facts, summary.caption, summary.completed ? dict.students.review.completed : '']}
        expanded={expanded}
        onPress={(event) => onToggle(event.nativeEvent.pageY)}
        testID={`review-assignment-toggle-${assignment.id}`}
        style={styles.head}
      >
        <View style={styles.top}>
          <View style={styles.titleRow}>
            <Text variant="bodyBold" accessibilityRole="header" numberOfLines={2} style={styles.title}>
              {summary.title}
            </Text>
            {/* A homework that became done while the tab is open stays here until the teacher leaves (93 §2.8.3). */}
            {summary.completed && !folded ? <Badge label={dict.students.review.completed} tone="GREEN" /> : null}
          </View>
          {/* Of the head, which is pressed as a whole. In the middle of the first line. */}
          <View style={styles.chevron}>
            <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={theme.sizes.icon.sm} color="textMuted" />
          </View>
        </View>
        {facts ? <FactLine facts={factsOf(facts)} /> : null}
        <HomeworkDeadline summary={summary} testID={`review-deadline-${assignment.id}`} />
      </CardPressArea>
      <HomeworkActions
        assignment={assignment}
        label={summary.title}
        stats={summary.stats}
        unmarkedSaid={summary.aside?.kind === 'unmarked'}
        bar={
          <>
            <ProgressBar value={assignment.solvedPercent} size="sm" accessibilityLabel={summary.done} />
            <ReviewQuestionLink question={summary.question} onOpen={review.onOpenNumber} testID={`review-question-${assignment.id}`} />
          </>
        }
        aiEditAvailable={aiEditAvailable}
        aiByNoteOnly={!review.aiConsent}
        aiEdit={aiEdit}
        pdf={pdf}
        onCancel={onCancel}
        explained={expanded}
        aside={summary.aside}
        arrived={expanded ? null : summary.arrived}
      />
      {aiEditStatus}
      {expanded ? (
        <View style={styles.body}>
          <ReviewHomework studentId={studentId} assignment={assignment} now={now} {...review} />
        </View>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  thin: { gap: t.space.xs, paddingVertical: t.space.xs, paddingHorizontal: t.space.card },
  thinHead: { flexDirection: 'row', alignItems: 'center', gap: t.space.md, minHeight: t.sizes.minTouch },
  thinTexts: { flex: 1, minWidth: 0, alignItems: 'flex-start', gap: t.space.xxs },
  head: { gap: t.space.xxs, minHeight: t.sizes.minTouch },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm },
  titleRow: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.sm },
  chevron: { paddingTop: t.space.xxxs },
  title: { flexShrink: 1 },
  body: { paddingTop: t.space.xs },
}));
