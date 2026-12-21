import { View } from 'react-native';

import type { TeacherHomeworkAssignment } from '@/api/types';
import { useI18n } from '@/i18n';
import { makeStyles } from '@/theme';
import { Badge, ProgressBar, Text } from '@/ui';

import { HomeworkActions, HomeworkAiEditStatus, HomeworkDeadline, HomeworkStats } from './homework-head';
import { ReviewHomework, type ReviewHomeworkProps } from './review-homework';
import { reviewSummary } from './review-summary';
import { useHomeworkAiEdit } from './use-homework-ai-edit';
import { useHomeworkPdf } from './use-homework-pdf';

export type ReviewAssignmentPanelProps = ReviewHomeworkProps & {
  assignment: TeacherHomeworkAssignment;
  now: number;
  aiEditAvailable: boolean;
  onCancel: () => void;
  /** Called right before a homework PDF opens in the file viewer. */
  onOpenViewer: () => void;
};

/**
 * The selected homework in the second panel of a tablet: the site's 2×2 head — the label with the topics
 * opposite the deadline, the status boxes opposite the actions («PDF ▾», «Изменить с ИИ», «⋯») — then the
 * progress bar, the state of the last AI edit and the review itself (`ReviewHomework`).
 */
export function ReviewAssignmentPanel({ assignment, now, aiEditAvailable, onCancel, onOpenViewer, ...review }: ReviewAssignmentPanelProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  const summary = reviewSummary(assignment, now, locale, dict, m, zone);
  const aiEdit = useHomeworkAiEdit(assignment.id, assignment.aiEdit);
  const pdf = useHomeworkPdf(assignment.id, summary.title, onOpenViewer);

  return (
    <View style={styles.panel} testID={`review-assignment-${assignment.id}`}>
      <View style={styles.row}>
        <View style={styles.texts}>
          <View style={styles.titleRow}>
            <Text variant="sectionTitle" accessibilityRole="header" numberOfLines={2} style={styles.title}>
              {summary.title}
            </Text>
            {summary.completed ? <Badge label={dict.students.review.completed} tone="GREEN" /> : null}
          </View>
          {summary.meta ? (
            <Text variant="small" color="textMuted">
              {summary.meta}
            </Text>
          ) : null}
        </View>
        <HomeworkDeadline summary={summary} testID={`review-deadline-${assignment.id}`} />
      </View>
      <View style={styles.row}>
        <HomeworkStats stats={summary.stats} testID={`review-stats-${assignment.id}`} />
        <HomeworkActions
          assignmentId={assignment.id}
          label={summary.title}
          canCancel={assignment.canCancel}
          aiEditAvailable={aiEditAvailable}
          aiEdit={aiEdit}
          pdf={pdf}
          onCancel={onCancel}
        />
      </View>
      <ProgressBar value={assignment.solvedPercent} size="sm" accessibilityLabel={summary.done} />
      <HomeworkAiEditStatus aiEdit={aiEdit} testID={`review-ai-edit-status-${assignment.id}`} />
      <ReviewHomework assignment={assignment} {...review} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  panel: { gap: t.space.lg },
  row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap', gap: t.space.md },
  texts: { flex: 1, minWidth: 200, gap: t.space.xxxs },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.sm },
  title: { flexShrink: 1 },
}));
