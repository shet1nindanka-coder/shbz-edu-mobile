import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';

import { qk, useApi } from '@/api';
import type { HomeworkAiEditView, TeacherHomeworkAssignment } from '@/api/types';
import { planErrorText, planErrorValue, type PlanErrorCode } from '@/domain/plan-error';
import { format, useI18n, type MobileDictionary } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Notice, Spinner, Text } from '@/ui';

import { asksForDeadline, editRefusalReasons, refusalNeedsBoard, type EditRefusalReason } from './ai-edit-logic';
import type { HomeworkAiEditState } from './use-homework-ai-edit';

export type HomeworkAiEditStatusProps = {
  studentId: string;
  assignment: TeacherHomeworkAssignment;
  aiEdit: HomeworkAiEditState;
  testID?: string;
};

type EditTexts = MobileDictionary['teacher']['aiEdit'];

function reasonText(reason: EditRefusalReason, t: EditTexts['reasons']): string {
  return format(t[reason.kind], { n: 'n' in reason ? reason.n : '', found: 'found' in reason ? reason.found : '' });
}

/** «Убран № 310, добавлен № 121» as the AI put it, else the figures without zeros. A deadline in the wish was passed over: said. */
function doneText(edit: HomeworkAiEditView, t: EditTexts): string {
  const figures = [edit.added > 0 ? format(t.addedCount, { n: edit.added }) : null, edit.removed > 0 ? format(t.removedCount, { n: edit.removed }) : null];
  return [edit.summary?.trim() || figures.filter(Boolean).join(', '), asksForDeadline(edit.instruction) ? t.reasons.deadline : null].filter(Boolean).join('\n');
}

/**
 * The state of the last AI edit under the head of a homework (the site's status line): running, done or failed. One notice, with
 * a cross. A refusal names the wish — it may be read half an hour later. When nothing has changed it is a quiet notice, as on a lesson and in a
 * draft — nothing has gone wrong —, and says why, number by number (`editRefusalReasons`): the site's sentence for every case sends the teacher to «поправьте набор вручную», and an issued
 * homework has no such place. The marks of the bank, which some of the reasons need, are read for this notice alone; it comes
 * with them.
 */
export function HomeworkAiEditStatus({ studentId, assignment, aiEdit, testID }: HomeworkAiEditStatusProps) {
  const styles = useStyles();
  const theme = useTheme();
  const api = useApi();
  const { dict, m } = useI18n();
  const t = m.teacher.aiEdit;
  const edit = aiEdit.edit;
  const unchanged = edit?.status === 'failed' && edit.error === 'editNoChanges';
  const asksBoard = unchanged && refusalNeedsBoard(edit.instruction, assignment);
  const board = useQuery({
    queryKey: qk('teacherStudents', 'getAssignBoard', studentId),
    queryFn: () => api.teacherStudents.getAssignBoard(studentId),
    enabled: asksBoard,
  });

  if (!edit) return null;
  if (edit.status === 'pending' || (asksBoard && board.isLoading)) {
    return (
      <View style={styles.pending} accessibilityLiveRegion="polite" testID={testID}>
        <Spinner size={theme.sizes.icon.sm} color="accentSolid" />
        <Text variant="small" color="label" style={styles.shrink}>
          {format(dict.students.review.aiEdit.pending, { instruction: edit.instruction })}
        </Text>
      </View>
    );
  }
  const close = { onDismiss: aiEdit.dismissResult, dismissLabel: m.common.actions.close, testID };
  if (edit.status === 'done') return <Notice tone="success" title={t.done} text={doneText(edit, t)} {...close} />;
  if (unchanged) {
    const reasons = editRefusalReasons(edit.instruction, assignment, board.data ?? null).map((reason) => reasonText(reason, t.reasons));
    return <Notice tone="neutral" title={format(t.refused, { instruction: edit.instruction })} text={reasons.join('\n') || undefined} {...close} />;
  }
  const title = format(t.notDone, { instruction: edit.instruction });
  const code = edit.error ?? 'failed';
  if (code === 'editWhileChecking') {
    // The refusal stays for an hour and a check takes a minute: «Дождитесь результата» stood over the result.
    const running = assignment.latestCheck?.status === 'PENDING' || assignment.latestCheck?.status === 'CHECKING';
    return <Notice tone={running ? 'error' : 'neutral'} title={title} text={running ? t.whileChecking : t.whileCheckingOver} {...close} />;
  }
  const own: Partial<Record<PlanErrorCode, string>> = t.errors;
  return <Notice tone="error" title={title} text={own[code] ?? planErrorText(planErrorValue(code), dict.planner.planErrors)} {...close} />;
}

const useStyles = makeStyles((t) => ({
  pending: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  shrink: { flexShrink: 1 },
}));
