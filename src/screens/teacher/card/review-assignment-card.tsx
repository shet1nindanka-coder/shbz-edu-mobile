import { View } from 'react-native';

import type { TeacherHomeworkAssignment } from '@/api/types';
import { breakAtDot } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useScreenFocused } from '@/navigation';
import { useReadHomeworkNews } from '@/screens/shell';
import { makeStyles, useTheme } from '@/theme';
import { Badge, Card, CardPressArea, Icon, ProgressBar, Text } from '@/ui';

import { unbrokenFacts } from '../facts-line';
import { HomeworkAiEditStatus } from './homework-ai-edit-status';
import { HomeworkActions, HomeworkDeadline } from './homework-head';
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

/** Letters of the small caption in one line of a phone. */
const META_LINE = 46;

/**
 * One homework in the review list of a phone (the site's card head, owner decision 02.12.2026): the label
 * «ДЗ N · Тема» with the topics and the issue date, the deadline with the countdown, the status boxes
 * (solved of all, with mistakes, red, unmarked) with the progress bar under them, the actions «Изменить с ИИ» · «⋯»; beside the
 * figures stands the one thing the list is read for (`ReviewAside`), under them the way to a question of the student. The
 * state of the last AI edit is shown folded or not — its poll must not stop when the card is folded. A tap on
 * the head — its chevron says so — unfolds the review itself (`ReviewHomework`), and the rows of the bell about this homework go
 * out: he has it before his eyes.
 */
export function ReviewAssignmentCard({ studentId, assignment, expanded, folded, highlighted, now, aiEditAvailable, onToggle, onCancel, onOpenViewer, ...review }: ReviewAssignmentCardProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m, locale, zone } = useI18n();
  useReadHomeworkNews(assignment.id, useScreenFocused() && expanded);
  const summary = reviewSummary(assignment, now, locale, dict, m, zone, { doubts: review.doubts, marked: review.marked });
  // Two lines break where the dot between the topics and the issue is: left at the end of the first it hangs there. Topics that
  // take more than a line are followed by it as they were.
  const facts = unbrokenFacts(summary.meta);
  const meta = facts.indexOf('· ') <= META_LINE ? breakAtDot(facts, META_LINE) : facts;
  const aiEdit = useHomeworkAiEdit(assignment.id, assignment.aiEdit);
  const pdf = useHomeworkPdf(assignment.id, summary.title, onOpenViewer);

  return (
    <Card selected={highlighted} style={styles.card} testID={`review-assignment-${assignment.id}`}>
      {/* One element for screen readers: the topics, the deadline and the count are spoken with the title —
          they are what tells several homeworks of the same topic apart. */}
      <CardPressArea
        accessibilityLabel={format(expanded ? m.teacher.card.collapse : m.teacher.card.expand, { title: summary.title })}
        accessibilityParts={[summary.aside?.text ?? '', facts, summary.caption, summary.completed ? dict.students.review.completed : '']}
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
        {meta ? (
          <Text variant="small" color="textMuted">
            {meta}
          </Text>
        ) : null}
        <HomeworkDeadline summary={summary} testID={`review-deadline-${assignment.id}`} />
      </CardPressArea>
      <HomeworkActions
        assignment={assignment}
        label={summary.title}
        stats={summary.stats}
        bar={
          <>
            <ProgressBar value={assignment.solvedPercent} size="sm" accessibilityLabel={summary.done} />
            <ReviewQuestionLink question={summary.question} onOpen={review.onOpenNumber} testID={`review-question-${assignment.id}`} />
          </>
        }
        aiEditAvailable={aiEditAvailable}
        aiEdit={aiEdit}
        pdf={pdf}
        onCancel={onCancel}
        explained={expanded}
        aside={summary.aside}
      />
      <HomeworkAiEditStatus studentId={studentId} assignment={assignment} aiEdit={aiEdit} testID={`review-ai-edit-status-${assignment.id}`} />
      {expanded ? (
        <View style={styles.body}>
          <ReviewHomework assignment={assignment} now={now} {...review} />
        </View>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  card: { gap: t.space.md },
  head: { gap: t.space.xxs, minHeight: t.sizes.minTouch },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm },
  titleRow: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.sm },
  chevron: { paddingTop: t.space.xxxs },
  title: { flexShrink: 1 },
  body: { paddingTop: t.space.xs },
}));
