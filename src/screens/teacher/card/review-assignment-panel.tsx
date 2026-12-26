import { View } from 'react-native';

import type { TeacherHomeworkAssignment } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Badge, ProgressBar, Text } from '@/ui';

import { unbrokenFacts } from '../facts-line';
import { HomeworkActions, HomeworkAiEditStatus, HomeworkDeadline } from './homework-head';
import { ReviewHomework, type ReviewHomeworkProps } from './review-homework';
import { reviewSummary } from './review-summary';
import { useHomeworkAiEdit } from './use-homework-ai-edit';
import { useHomeworkPdf } from './use-homework-pdf';

export type ReviewAssignmentPanelProps = ReviewHomeworkProps & {
  assignment: TeacherHomeworkAssignment;
  /** Chosen under the fold «Выполненные ДЗ»: the label «Выполнено» would only repeat it. */
  folded: boolean;
  aiEditAvailable: boolean;
  onCancel: () => void;
  /** Called right before a homework PDF opens in the file viewer. */
  onOpenViewer: () => void;
};

/**
 * The selected homework in the second panel of a tablet: the label with the topics and the deadline — one under the
 * other: beside the title the deadline left it half a line — the status figures opposite the actions («Изменить с
 * ИИ», «⋯»), then the progress bar, the state of the last AI edit and the review itself (`ReviewHomework`).
 */
export function ReviewAssignmentPanel({ assignment, folded, now, aiEditAvailable, onCancel, onOpenViewer, ...review }: ReviewAssignmentPanelProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const summary = reviewSummary(assignment, now, locale, dict, m, zone);
  const aiEdit = useHomeworkAiEdit(assignment.id, assignment.aiEdit);
  const pdf = useHomeworkPdf(assignment.id, summary.title, onOpenViewer);

  return (
    <View style={styles.panel} testID={`review-assignment-${assignment.id}`}>
      <View style={styles.texts}>
        <View style={styles.titleRow}>
          <Text variant="sectionTitle" accessibilityRole="header" numberOfLines={2} style={styles.title}>
            {summary.title}
          </Text>
          {summary.completed && !folded ? <Badge label={dict.students.review.completed} tone="GREEN" /> : null}
        </View>
        {summary.meta ? (
          <Text variant="small" color="textMuted">
            {unbrokenFacts(summary.meta)}
          </Text>
        ) : null}
        <HomeworkDeadline summary={summary} testID={`review-deadline-${assignment.id}`} />
      </View>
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
        inline
        explained
      />
      <HomeworkAiEditStatus aiEdit={aiEdit} testID={`review-ai-edit-status-${assignment.id}`} />
      <ReviewHomework assignment={assignment} now={now} {...review} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  panel: { gap: t.space.lg },
  texts: { gap: t.space.xxs },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.sm },
  title: { flexShrink: 1 },
}));
