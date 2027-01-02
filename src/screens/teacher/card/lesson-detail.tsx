import { View } from 'react-native';

import type { LessonItemResult, TeacherStudentLesson } from '@/api/types';
import { HandoutNotice, useResultNames } from '@/components/lessons';
import type { Handout } from '@/components/lessons';
import { refusalText } from '@/components/lost-marks';
import { RetryWaitLine } from '@/components/retry-wait';
import { homeworkTooEarly } from '@/domain/lesson-status';
import { planErrorText, planRetryHelps } from '@/domain/plan-error';
import { capitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { Hint } from '@/providers';
import { useLostMarks } from '@/services/lost-marks';
import { makeStyles } from '@/theme';
import { Button, IconButton, Notice, Spinner, Text } from '@/ui';

import { LessonItemRow } from './lesson-item-row';
import { lessonSetInOrder, showsItemResult, type LessonItem, type LessonPlanState } from './lessons-logic';
import type { LessonBusy } from './use-student-lessons';

export type LessonDetailProps = {
  /** The lesson with the in-flight results applied. */
  lesson: TeacherStudentLesson;
  studentName: string;
  /** «пт, 18 декабря, 18:30 · до 19:30 · Завершено»: part of the accessible name of «Открыть». */
  meta: string;
  /** The clock of the card. */
  now: number;
  planState: LessonPlanState;
  busy: LessonBusy | undefined;
  savingItemIds: readonly string[];
  /** Why the last action of this lesson failed; what the server said of a mark stands with the mark. */
  error?: string;
  /** Longest wait of the three rate-limit buckets, shown under the error. */
  waitSeconds: number;
  itemsBlocked: boolean;
  resultsBlocked: boolean;
  planBlocked: boolean;
  /** The handout hook of the screen; its failure is shown in the lesson it was asked for. */
  handout: Handout;
  onDismissError: () => void;
  onOpen: () => void;
  onRetry: () => void;
  onOpenItem: (item: LessonItem) => void;
  onResult: (item: LessonItem, result: LessonItemResult | null) => void;
  onRemove: (item: LessonItem) => void;
  onAdd: () => void;
  onAssignFromResults: () => void;
  onDownloadPdf: () => void;
};

/**
 * What a lesson of the student holds (docs/spec/04-teacher-students.md S6 "lesson card", expanded): one row of
 * actions — «Открыть» (the lesson board), «Выдать ДЗ» (a homework from the results), «+» (a problem by hand) and,
 * at the right edge, the PDF handout — a button of its own: a «⋯» with one action is not made (owner 24.12.2026, 99 O5) —, then the
 * state of the AI selection and the set as one list with the "how did it go" marks (an extra number says so itself). The actions
 * stand first: under nine numbers «Открыть» was two screens down (test people, round 4). What there is nothing for yet is grey, in
 * its place: a homework before the lesson has begun, a sheet without numbers.
 * «Как решил на занятии?» is a hint, once over the list. A phone shows it inside the unfolded lesson card, a tablet in the
 * panel next to the list.
 */
export function LessonDetail({
  lesson,
  studentName,
  meta,
  now,
  planState,
  busy,
  savingItemIds,
  error: failure,
  waitSeconds,
  itemsBlocked,
  resultsBlocked,
  planBlocked,
  handout,
  onDismissError,
  onOpen,
  onRetry,
  onOpenItem,
  onResult,
  onRemove,
  onAdd,
  onAssignFromResults,
  onDownloadPdf,
}: LessonDetailProps) {
  const styles = useStyles();
  const { dict, m } = useI18n();
  const t = dict.students.lessons;
  const items = lessonSetInOrder(lesson.items);
  const lostMarks = useLostMarks(`lesson:${lesson.id}`);
  // Of this student: the marks of the others of the lesson are on its own page.
  const refusals = lostMarks.flatMap((mark) => (mark.who?.id === lesson.participantId ? (refusalText(mark, t.errors.saveResult) ?? []) : []));
  const error = failure ?? refusals.at(-1);
  const names = useResultNames()(studentName);
  const marksShown = items.some((item) => showsItemResult(lesson, item));
  const noNumbers = items.length === 0;
  const early = homeworkTooEarly(lesson, now);
  const pending = planState === 'pending';
  // The words of the lesson's page. A set with numbers is as it was: the AI has only not changed it, and nothing is broken. Why it
  // failed is said when it is known: of a lost pick there is nothing to say.
  const lost = planState === 'stale';
  const missed = lost || lesson.planError !== null ? (noNumbers ? m.planner.planState.pickFailed : m.planner.planState.editFailed) : null;
  const reason = lost || lesson.planError === null ? null : planErrorText(lesson.planError, dict.planner.planErrors);
  const retryHelps = lost || (lesson.planError !== null && planRetryHelps(lesson.planError));
  const editingPaused = busy !== undefined || itemsBlocked;

  const retry = (
    <Button
      label={t.retry}
      size="sm"
      variant="outline"
      loading={busy === 'regenerate'}
      disabled={busy !== undefined || planBlocked}
      onPress={onRetry}
      testID={`student-lesson-retry-${lesson.id}`}
    />
  );

  return (
    <View style={styles.body}>
      {error ? (
        <Notice tone="error" text={error} onDismiss={onDismissError} dismissLabel={m.common.actions.close} testID={`student-lesson-error-${lesson.id}`} />
      ) : null}
      {/* Outside the error: the notice can be closed while the buckets stay locked for every lesson. */}
      <RetryWaitLine seconds={waitSeconds} testID={`student-lesson-wait-${lesson.id}`} />

      <View style={styles.actionsBlock}>
        <View style={styles.actions}>
          <Button
            label={dict.planner.common.open}
            accessibilityLabel={format(m.teacher.card.openLessonOf, { title: lesson.title, meta })}
            variant="outline"
            onPress={onOpen}
            testID={`student-lesson-open-${lesson.id}`}
            style={styles.action}
          />
          <Button
            label={m.teacher.lessons.giveHomework}
            accessibilityLabel={t.assignFromResults}
            accessibilityHint={early ? m.planner.lessonBoard.homeworkLater : undefined}
            variant="outline"
            disabled={early}
            onPress={onAssignFromResults}
            testID={`student-lesson-homework-${lesson.id}`}
            style={styles.action}
          />
          <IconButton icon="plus" accessibilityLabel={t.addNumber} disabled={editingPaused} onPress={onAdd} testID={`student-lesson-add-${lesson.id}`} />
          {/* While the bucket cools down the line under the row says for how long. */}
          <IconButton
            icon="fileDown"
            accessibilityLabel={format(m.teacher.lessons.pdfOf, { title: lesson.title })}
            accessibilityHint={noNumbers ? dict.planner.lessonBoard.pdfNoNumbers : undefined}
            disabled={noNumbers || handout.wait.waiting}
            onPress={onDownloadPdf}
            testID={`student-lesson-pdf-${lesson.id}`}
          />
        </View>
        {early ? (
          <Text variant="small" color="textMuted" testID={`student-lesson-homework-later-${lesson.id}`}>
            {m.planner.lessonBoard.homeworkLater}
          </Text>
        ) : null}
      </View>

      {handout.failure?.request.lessonId === lesson.id ? (
        <HandoutNotice handout={handout} testID={`student-lesson-handout-error-${lesson.id}`} />
      ) : (
        // The PDF bucket is shared by every lesson: a dismissed notice, or one on another lesson, still
        // leaves this lesson's «Задания (PDF)» locked — say for how long.
        <RetryWaitLine wait={handout.wait} testID={`student-lesson-pdf-wait-${lesson.id}`} />
      )}

      {pending ? (
        <View accessibilityRole="progressbar" accessibilityLabel={t.aiPicking} accessibilityLiveRegion="polite" style={styles.pending} testID={`student-lesson-pending-${lesson.id}`}>
          <Spinner color="accentSolid" />
          <Text variant="small" color="textMuted" style={styles.pendingText}>
            {t.aiPicking}
          </Text>
        </View>
      ) : missed ? (
        <Notice
          tone={noNumbers ? 'error' : 'neutral'}
          title={reason ? missed : undefined}
          text={reason ?? missed}
          action={retryHelps ? retry : undefined}
          testID={`student-lesson-${lost ? 'stale' : 'plan-error'}-${lesson.id}`}
        />
      ) : null}

      {items.length > 0 ? (
        <View>
          {marksShown ? (
            <Hint>
              <Text variant="small" color="textMuted">
                {t.howSolved}
              </Text>
            </Hint>
          ) : null}
          {items.map((item, index) => (
            <LessonItemRow
              key={item.id}
              item={item}
              names={names}
              busy={editingPaused}
              saving={savingItemIds.includes(item.id)}
              lost={lostMarks.find((mark) => mark.key === item.id)?.value}
              resultsBlocked={resultsBlocked}
              divider={index < items.length - 1}
              showResult={showsItemResult(lesson, item)}
              onOpen={() => onOpenItem(item)}
              onResult={(result) => onResult(item, result)}
              onRemove={() => onRemove(item)}
            />
          ))}
        </View>
      ) : null}

      {/* The notice of a failed pick says it already. */}
      {noNumbers && !pending && !missed ? (
        // The words of the lesson's page and of the overview; of one that is over there is no «пока».
        <Text variant="small" color="textMuted" testID={`student-lesson-empty-${lesson.id}`}>
          {lesson.status === 'FINISHED' ? dict.planner.common.noTasksFinished : capitalized(m.common.lesson.noNumbers)}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  body: { gap: t.space.md },
  pending: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm, minHeight: t.sizes.control.xs },
  pendingText: { flex: 1 },
  actionsBlock: { gap: t.space.xs },
  // One row: the two worded actions share what the two 44 icon buttons leave, so the PDF stands at the right edge. On a
  // 390 pt phone that is ~105 pt each: they give up half of a button's side padding to keep «Выдать ДЗ» whole.
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  action: { flexGrow: 1, flexShrink: 1, minWidth: 0, paddingHorizontal: t.space.sm },
}));
