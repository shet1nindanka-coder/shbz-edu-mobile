import { View } from 'react-native';

import type { TeacherHomeworkAssignment } from '@/api/types';
import { factsOf } from '@/domain/keep-together';
import { useI18n } from '@/i18n';
import { useScreenFocused } from '@/navigation';
import { useReadHomeworkNews } from '@/screens/shell';
import { makeStyles } from '@/theme';
import { Badge, FactLine, ProgressBar, Text } from '@/ui';

import { unbrokenFacts } from '../facts-line';
import { HomeworkAiEditStatus } from './homework-ai-edit-status';
import { HomeworkActions, HomeworkAside, HomeworkDeadline } from './homework-head';
import { ReviewHomework, type ReviewHomeworkProps } from './review-homework';
import { ReviewQuestionLink } from './review-question-link';
import { reviewSummary } from './review-summary';
import { useHomeworkAiEdit } from './use-homework-ai-edit';
import { useHomeworkPdf } from './use-homework-pdf';

export type ReviewAssignmentPanelProps = ReviewHomeworkProps & {
  studentId: string;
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
 * ИИ», «⋯»), then the progress bar with the way to a question of the student, the state of the last AI edit and the review
 * itself (`ReviewHomework`). The bell's rows about the selected homework go out, as on an open card of a phone.
 */
export function ReviewAssignmentPanel({ studentId, assignment, folded, now, aiEditAvailable, onCancel, onOpenViewer, ...review }: ReviewAssignmentPanelProps) {
  const styles = useStyles();
  const { dict, m, locale, zone } = useI18n();
  useReadHomeworkNews(assignment.id, useScreenFocused());
  const summary = reviewSummary(assignment, now, locale, dict, m, zone, { doubts: review.doubts, marked: review.marked, read: review.read, lost: review.lost.size, notSent: review.unfound.notSent, aiConsent: review.aiConsent });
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
        {summary.meta ? <FactLine facts={factsOf(unbrokenFacts(summary.meta))} accessibilityLabel={summary.meta} /> : null}
        {/* Beside the deadline, not the figures: an upright iPad has no room for it there, between them and the two buttons. */}
        <View style={styles.deadline}>
          <HomeworkDeadline summary={summary} testID={`review-deadline-${assignment.id}`} />
          <HomeworkAside aside={summary.aside} assignmentId={assignment.id} />
        </View>
      </View>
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
        inline
        explained
      />
      <HomeworkAiEditStatus studentId={studentId} assignment={assignment} aiEdit={aiEdit} testID={`review-ai-edit-status-${assignment.id}`} />
      <ReviewHomework studentId={studentId} assignment={assignment} now={now} {...review} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  panel: { gap: t.space.lg },
  texts: { gap: t.space.xxs },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.sm },
  title: { flexShrink: 1 },
  deadline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: t.space.md, rowGap: t.space.sm },
}));
