import { useState } from 'react';
import { View } from 'react-native';

import { ActionSheet } from '@/components/action-sheet';
import { planErrorText, planErrorValue, type PlanErrorCode } from '@/domain/plan-error';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, IconButton, Notice, Spinner, Text } from '@/ui';

import { HomeworkAiEditSheet } from './homework-ai-edit-sheet';
import type { ReviewSummary } from './review-summary';
import type { HomeworkAiEditState } from './use-homework-ai-edit';
import type { HomeworkPdf } from './use-homework-pdf';

/**
 * The status boxes of a homework (the site's `.shbz-stat-box`): a coloured dot and a number — solved of all,
 * red, unmarked. The words are for screen readers (the site's `sr-only` and tooltips).
 */
export function HomeworkStats({ stats, testID }: { stats: ReviewSummary['stats']; testID?: string }) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict } = useI18n();
  const t = dict.students.review;
  const boxes = [
    { key: 'solved', label: t.statusSolved, value: `${stats.solved}/${stats.total}`, color: theme.colors.greenSolid },
    { key: 'red', label: t.statusRed, value: String(stats.red), color: theme.colors.redSolid },
    // A neutral grey, as the site's muted dot: `cardBorder` is clear in the light palette, so the dot vanished.
    { key: 'unmarked', label: t.statusUnmarked, value: String(stats.unmarked), color: theme.status.neutral.solid },
  ];
  return (
    <View
      style={styles.stats}
      accessible
      accessibilityLabel={`${t.statusAria}: ${boxes.map((box) => `${box.label} ${box.value}`).join(', ')}`}
      testID={testID}
    >
      {boxes.map((box) => (
        <View key={box.key} style={styles.box}>
          <View style={[styles.dot, { backgroundColor: box.color }]} />
          <Text variant="smallStrong" tabular>
            {box.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The deadline of the head: the date, and in its tone how much is left (the site's `.shbz-hw-deadline`). */
export function HomeworkDeadline({ summary, testID }: { summary: ReviewSummary; testID?: string }) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.students.review;
  const deadline = summary.deadline;
  if (!deadline) {
    return (
      <Text variant="small" color="textMuted" testID={testID}>
        {m.common.deadline.none}
      </Text>
    );
  }
  // Red only when it is overdue (the attention case). The site's yellow «soon» is not one of the sanctioned
  // colour exceptions (94 R25: yellow outside number statuses is the student's urgent deadline only).
  const tone = deadline.tone === 'overdue' ? 'redText' : 'textMuted';
  return (
    <Text variant="small" color="textMuted" style={styles.deadline} testID={testID}>
      {`${t.deadlineLabel} `}
      <Text variant="smallStrong" color="textStrong">
        {deadline.date}
      </Text>
      {deadline.relative ? (
        <Text variant="smallStrong" color={tone}>
          {` · ${deadline.relative}`}
        </Text>
      ) : null}
    </Text>
  );
}

export type HomeworkActionsProps = {
  assignmentId: string;
  /** The homework's label: titles of the sheets and of the PDF viewer. */
  label: string;
  /** DEVELOPER, or the teacher who issued it: «Изменить с ИИ» and the cancel are theirs. */
  canCancel: boolean;
  /** `aiEnabled && homeworkPlanEnabled`. */
  aiEditAvailable: boolean;
  aiEdit: HomeworkAiEditState;
  pdf: HomeworkPdf;
  onCancel: () => void;
};

type Sheet = 'pdf' | 'more' | 'aiEdit';

/**
 * The actions of a homework card (the site's `.shbz-hw-actions`): «PDF ▾» with the tasks and the answers,
 * «Изменить с ИИ», and «⋯» with «Отменить ДЗ». Editing and cancelling are the issuer's right: another
 * teacher sees and checks the homework, has no «Изменить с ИИ», and finds the cancel item disabled with
 * «Отменить может только выдавший». The menus are bottom sheets; a chosen row runs after the sheet has left
 * (two modals never overlap).
 */
export function HomeworkActions({ assignmentId, label, canCancel, aiEditAvailable, aiEdit, pdf, onCancel }: HomeworkActionsProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.students.review;
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const close = () => setSheet(null);

  return (
    <View style={styles.actionsBlock}>
      <View style={styles.actions}>
        <Button
          label={t.pdfMenu}
          accessibilityLabel={t.pdfAria}
          leftIcon="fileDown"
          rightIcon="chevronDown"
          variant="outline"
          size="sm"
          loading={pdf.pending !== null}
          disabled={pdf.pending !== null}
          onPress={() => setSheet('pdf')}
          testID={`review-pdf-${assignmentId}`}
        />
        {aiEditAvailable && canCancel ? (
          <Button
            label={t.aiEdit.open}
            leftIcon="sparkles"
            variant="outline"
            size="sm"
            disabled={aiEdit.busy}
            onPress={() => setSheet('aiEdit')}
            testID={`review-ai-edit-${assignmentId}`}
          />
        ) : null}
        {/* The «⋯» is always there (owner 09.12.2026, 93 §2.8.2): a vanished button read as a breakage. */}
        <IconButton icon="more" accessibilityLabel={t.moreActions} onPress={() => setSheet('more')} testID={`review-more-actions-${assignmentId}`} />
      </View>
      {pdf.error ? <Notice tone="error" text={pdf.error} onDismiss={pdf.dismissError} dismissLabel={m.common.actions.close} testID={`review-pdf-error-${assignmentId}`} /> : null}

      <ActionSheet
        visible={sheet === 'pdf'}
        title={t.pdfAria}
        actions={[
          { key: 'tasks', label: t.pdfTasks, icon: 'fileDown', onPress: () => pdf.open('tasks') },
          { key: 'answers', label: t.pdfAnswers, icon: 'fileDown', onPress: () => pdf.open('answers') },
        ]}
        onClose={close}
        testID={`review-pdf-sheet-${assignmentId}`}
      />
      <ActionSheet
        visible={sheet === 'more'}
        title={t.moreActions}
        actions={[
          // Only the issuer may cancel: for anyone else the item stays, disabled, with the reason as its text.
          canCancel
            ? { key: 'cancel', label: t.cancelLabel, icon: 'trash', tone: 'danger', onPress: onCancel }
            : { key: 'cancel', label: t.cancelOnlyIssuer, icon: 'trash', disabled: true, onPress: () => undefined },
        ]}
        onClose={close}
        testID={`review-more-sheet-${assignmentId}`}
      />
      <HomeworkAiEditSheet visible={sheet === 'aiEdit'} title={label} state={aiEdit} onClose={close} />
    </View>
  );
}

/** The state of the last AI edit under the head (the site's status line): running, done or failed. */
export function HomeworkAiEditStatus({ aiEdit, testID }: { aiEdit: HomeworkAiEditState; testID?: string }) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict } = useI18n();
  const t = dict.students.review.aiEdit;
  const edit = aiEdit.edit;
  if (!edit) return null;
  if (edit.status === 'pending') {
    return (
      <View style={styles.pending} accessibilityLiveRegion="polite" testID={testID}>
        <Spinner size={theme.sizes.icon.sm} color="accentSolid" />
        <Text variant="small" color="label" style={styles.shrink}>
          {format(t.pending, { instruction: edit.instruction })}
        </Text>
      </View>
    );
  }
  if (edit.status === 'failed') {
    const reason = planErrorText(planErrorValue((edit.error ?? 'failed') as PlanErrorCode), dict.planner.planErrors);
    return <Notice tone="error" text={`${t.failedPrefix} ${reason}`} testID={testID} />;
  }
  return (
    <Notice
      tone="success"
      title={format(t.done, { added: edit.added, removed: edit.removed })}
      text={edit.summary ?? undefined}
      testID={testID}
    />
  );
}

const useStyles = makeStyles((t) => ({
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xs,
    paddingHorizontal: t.space.sm,
    minHeight: t.sizes.control.sm,
    borderRadius: t.radii.md,
    borderWidth: t.borders.hairline,
    borderColor: t.colors.cardBorder,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  deadline: { flexShrink: 1 },
  actionsBlock: { gap: t.space.sm },
  pending: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  shrink: { flexShrink: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.space.sm },
}));
