import { View } from 'react-native';

import type { TeacherHomeworkAssignment } from '@/api/types';
import { format, useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Badge, Card, CardPressArea, ProgressBar, Text } from '@/ui';

import { unbrokenFacts } from '../facts-line';
import { HomeworkActions, HomeworkAiEditStatus, HomeworkDeadline } from './homework-head';
import { ReviewHomework, type ReviewHomeworkProps } from './review-homework';
import { reviewSummary } from './review-summary';
import { useHomeworkAiEdit } from './use-homework-ai-edit';
import { useHomeworkPdf } from './use-homework-pdf';

export type ReviewAssignmentCardProps = ReviewHomeworkProps & {
  assignment: TeacherHomeworkAssignment;
  expanded: boolean;
  /** Under the fold «Выполненные ДЗ»: the label «Выполнено» would only repeat it. */
  folded: boolean;
  /** The card a history link led to: ringed for a moment after the list scrolled to it. */
  highlighted: boolean;
  /** `aiEnabled && homeworkPlanEnabled` — «Изменить с ИИ» stands on every card (disabled on somebody else's). */
  aiEditAvailable: boolean;
  onToggle: () => void;
  onCancel: () => void;
  /** Called right before a homework PDF opens in the file viewer. */
  onOpenViewer: () => void;
};

/**
 * One homework in the review list of a phone (the site's card head, owner decision 02.12.2026): the label
 * «ДЗ N · Тема» with the topics and the issue date, the deadline with the countdown, the status boxes
 * (solved of all, red, unmarked) with the progress bar under them, the actions «Изменить с ИИ» · «⋯»; a homework that waits for
 * the teacher has the chip of the overview beside its figures. The
 * state of the last AI edit is shown folded or not — its poll must not stop when the card is folded. A tap on
 * the head unfolds the review itself (`ReviewHomework`).
 */
export function ReviewAssignmentCard({ assignment, expanded, folded, highlighted, now, aiEditAvailable, onToggle, onCancel, onOpenViewer, ...review }: ReviewAssignmentCardProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const summary = reviewSummary(assignment, now, locale, dict, m, zone);
  const meta = unbrokenFacts(summary.meta);
  const aiEdit = useHomeworkAiEdit(assignment.id, assignment.aiEdit);
  const pdf = useHomeworkPdf(assignment.id, summary.title, onOpenViewer);

  return (
    <Card selected={highlighted} style={styles.card} testID={`review-assignment-${assignment.id}`}>
      {/* One element for screen readers: the topics, the deadline and the count are spoken with the title —
          they are what tells several homeworks of the same topic apart. */}
      <CardPressArea
        accessibilityLabel={format(expanded ? m.teacher.card.collapse : m.teacher.card.expand, { title: summary.title })}
        accessibilityParts={[summary.waiting ?? '', meta, summary.caption, summary.completed ? dict.students.review.completed : '']}
        expanded={expanded}
        onPress={onToggle}
        testID={`review-assignment-toggle-${assignment.id}`}
        style={styles.head}
      >
        <View style={styles.titleRow}>
          <Text variant="bodyBold" accessibilityRole="header" numberOfLines={2} style={styles.title}>
            {summary.title}
          </Text>
          {/* A homework that became done while the tab is open stays here until the teacher leaves (93 §2.8.3). */}
          {summary.completed && !folded ? <Badge label={dict.students.review.completed} tone="GREEN" /> : null}
        </View>
        {meta ? (
          <Text variant="small" color="textMuted">
            {meta}
          </Text>
        ) : null}
        <HomeworkDeadline summary={summary} testID={`review-deadline-${assignment.id}`} />
      </CardPressArea>
      <HomeworkActions
        assignmentId={assignment.id}
        label={summary.title}
        stats={summary.stats}
        bar={<ProgressBar value={assignment.solvedPercent} size="sm" accessibilityLabel={summary.done} />}
        canCancel={assignment.canCancel}
        aiEditAvailable={aiEditAvailable}
        aiEdit={aiEdit}
        pdf={pdf}
        onCancel={onCancel}
        explained={expanded}
        waiting={summary.waiting}
      />
      <HomeworkAiEditStatus aiEdit={aiEdit} testID={`review-ai-edit-status-${assignment.id}`} />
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
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.sm },
  title: { flexShrink: 1 },
  body: { paddingTop: t.space.xs },
}));
