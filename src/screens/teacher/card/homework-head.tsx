import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { ActionSheet, MoreButton } from '@/components/action-sheet';
import { RetryWaitLine, useWaitText } from '@/components/retry-wait';
import { planErrorText, planErrorValue, type PlanErrorCode } from '@/domain/plan-error';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, Chip, Notice, Spinner, Text } from '@/ui';

import { HomeworkAiEditSheet } from './homework-ai-edit-sheet';
import type { ReviewSummary } from './review-summary';
import type { HomeworkAiEditState } from './use-homework-ai-edit';
import type { HomeworkPdf } from './use-homework-pdf';

/**
 * The status figures of a homework (the site's `.shbz-stat-box`): a coloured dot and a number — solved of all,
 * red, unmarked; the last two only when there are any (98 §3.4: a zero is not written, but «0/3» is the size of the
 * homework). The words are for screen readers (the site's `sr-only` and tooltips).
 */
function HomeworkStats({ stats, testID }: { stats: ReviewSummary['stats']; testID?: string }) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict } = useI18n();
  const t = dict.students.review;
  const boxes = [
    { key: 'solved', label: t.statusSolved, value: `${stats.solved}/${stats.total}`, color: theme.colors.greenSolid },
    ...(stats.red > 0 ? [{ key: 'red', label: t.statusRed, value: String(stats.red), color: theme.colors.redSolid }] : []),
    // A neutral grey, as the site's muted dot: `cardBorder` is clear in the light palette, so the dot vanished.
    ...(stats.unmarked > 0 ? [{ key: 'unmarked', label: t.statusUnmarked, value: String(stats.unmarked), color: theme.status.neutral.solid }] : []),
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
      <Text variant="smallStrong" color="textStrong">
        {format(t.deadlineUntil, { date: deadline.date })}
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
  stats: ReviewSummary['stats'];
  /** The progress bar: it draws the figures of `stats`, so it stands right under them and never under the buttons. */
  bar: ReactNode;
  /** DEVELOPER, or the teacher who issued it: only they edit and cancel, for the others both stand disabled. */
  canCancel: boolean;
  /** `aiEnabled && homeworkPlanEnabled`. */
  aiEditAvailable: boolean;
  aiEdit: HomeworkAiEditState;
  pdf: HomeworkPdf;
  onCancel: () => void;
  /** One row for everything (a tablet's panel); a phone gives «Изменить с ИИ» a row of its own. */
  inline?: boolean;
  /** The homework is open: why its grey «Изменить с ИИ» cannot be used is written under it. A list of folded cards would only repeat it. */
  explained?: boolean;
  /**
   * «на проверку · 1 номер»: the one of nine homeworks that is waited for, in the words and the colour of «Требует внимания».
   * It stands at the end of the row of figures, which is always there: with a line of its own it came and went with a mark,
   * and the numbers under it moved from under the finger.
   */
  waiting?: string | null;
};

type Sheet = 'more' | 'aiEdit';

/**
 * The status boxes and the actions of a homework (the site's `.shbz-hw-actions`; owner 22 – 23.12.2026): «Изменить с
 * ИИ» is the one button, everything rare is under «⋯» — the two PDFs (tasks, answers) and, last and under a hairline,
 * «Отменить ДЗ». «⋯» stands at the right edge of the row and never falls onto one of its own: without «Изменить с
 * ИИ» it is in the row of the boxes. Both are 44 high: buttons of one row have one height. It is always there (93 §2.8.2: a vanished button read as a breakage), a spinner
 * while a PDF is being built; what failed is said under the row, not in the menu.
 *
 * Editing and cancelling are the issuer's right. Another teacher sees and checks the homework; both actions stay in their
 * places, disabled (owner 24.12.2026: in one list a button of some cards only is irritating): the cancel row reads
 * «Отменить может только выдавший», and in an open homework one line under the buttons says the same of the edit (99 O7). The menus are bottom sheets; a chosen row runs after the sheet has left (two modals never overlap).
 */
export function HomeworkActions({ assignmentId, label, stats, bar, canCancel, aiEditAvailable, aiEdit, pdf, onCancel, inline = false, explained = false, waiting: waits = null }: HomeworkActionsProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.students.review;
  const waitText = useWaitText();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const close = () => setSheet(null);
  const waiting = pdf.waitSeconds > 0;
  const blocked = { disabled: waiting, reason: waitText.retryIn(pdf.waitSeconds) };

  const boxes = <HomeworkStats stats={stats} testID={`review-stats-${assignmentId}`} />;
  const edit = aiEditAvailable ? (
    <Button
      label={t.aiEdit.open}
      leftIcon="sparkles"
      variant="outline"
      disabled={!canCancel || aiEdit.busy}
      // In a folded card nothing else says why.
      accessibilityHint={canCancel || explained ? undefined : t.aiEdit.onlyIssuer}
      onPress={() => setSheet('aiEdit')}
      testID={`review-ai-edit-${assignmentId}`}
    />
  ) : null;
  const chip = waits ? <Chip tone="yellow" label={waits} testID={`review-waiting-${assignmentId}`} style={styles.chip} /> : null;
  const why =
    edit && !canCancel && explained ? (
      <Text variant="small" color="textMuted" numberOfLines={1} testID={`review-ai-edit-why-${assignmentId}`}>
        {t.aiEdit.onlyIssuer}
      </Text>
    ) : null;
  const more = <MoreButton label={t.moreActions} busy={pdf.pending !== null} onPress={() => setSheet('more')} testID={`review-more-actions-${assignmentId}`} />;

  return (
    <View style={styles.actionsBlock}>
      {edit && !inline ? (
        <>
          <View style={styles.figures}>
            {boxes}
            {chip}
          </View>
          {bar}
          <View style={[styles.actions, styles.actionsUnderBar]}>
            <View style={styles.actionsStart}>{edit}</View>
            {more}
          </View>
          {why}
        </>
      ) : (
        <>
          <View style={styles.actions}>
            <View style={styles.actionsStart}>{boxes}</View>
            {chip}
            {edit}
            {more}
          </View>
          {why ? <View style={styles.whyInline}>{why}</View> : null}
          {bar}
        </>
      )}
      {pdf.failure ? (
        <Notice
          tone="error"
          text={pdf.failure.text}
          onDismiss={pdf.dismissError}
          dismissLabel={m.common.actions.close}
          action={
            <Button
              label={m.common.actions.retry}
              size="sm"
              variant="outline"
              leftIcon="refresh"
              disabled={waiting}
              onPress={() => (pdf.failure ? pdf.open(pdf.failure.part) : undefined)}
              testID={`review-pdf-retry-${assignmentId}`}
            />
          }
          testID={`review-pdf-error-${assignmentId}`}
        />
      ) : null}
      <RetryWaitLine seconds={pdf.waitSeconds} testID={`review-pdf-wait-${assignmentId}`} />

      <ActionSheet
        visible={sheet === 'more'}
        title={label}
        actions={[
          { key: 'tasks', label: t.pdfTasks, icon: 'fileDown', ...blocked, onPress: () => pdf.open('tasks') },
          { key: 'answers', label: t.pdfAnswers, icon: 'fileDown', ...blocked, onPress: () => pdf.open('answers') },
          // Only the issuer may cancel: for anyone else the row stays, disabled, and reads why.
          { key: 'cancel', label: t.cancelLabel, icon: 'trash', tone: 'danger', disabled: !canCancel, disabledLabel: t.cancelOnlyIssuer, onPress: onCancel },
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
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.lg },
  figures: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space.md },
  // The row keeps the height of its figures.
  chip: { flexShrink: 1, marginVertical: -t.space.xxs },
  // No box around a figure: its edge is clear in the light theme, and the first dot stood off the card's left edge.
  box: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  deadline: { flexShrink: 1 },
  actionsBlock: { gap: t.space.sm },
  pending: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  shrink: { flexShrink: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  // The bar belongs to the figures above it: the buttons keep the card's own distance from it.
  actionsUnderBar: { marginTop: t.space.xxs },
  // Under the buttons, which stand at the right edge of a tablet's row.
  whyInline: { alignItems: 'flex-end' },
  // Takes the room the buttons leave, so «⋯» stands at the right edge.
  actionsStart: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
}));
