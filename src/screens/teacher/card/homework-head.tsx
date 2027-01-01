import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { TeacherHomeworkAssignment } from '@/api/types';
import { ActionSheet, MoreButton } from '@/components/action-sheet';
import { RetryWaitLine, useWaitText } from '@/components/retry-wait';
import { keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { makeStyles, useTheme } from '@/theme';
import { Button, Chip, FactLine, Notice, PressableScale, Text, useStatusAnnouncement, useTextScale } from '@/ui';

import { HomeworkAiEditSheet } from './homework-ai-edit-sheet';
import type { ReviewAside, ReviewSummary } from './review-summary';
import { roomForMarks, useBeside } from './use-beside';
import type { HomeworkAiEditState } from './use-homework-ai-edit';
import type { HomeworkPdf } from './use-homework-pdf';

const DOT_SIZE = 8;
/** A tabular digit of Onest against the size of the text. */
const DIGIT_WIDTH = 0.65;

/**
 * The status figures of a homework (the site's `.shbz-stat-box`): a coloured dot and a number — solved of all, with mistakes, not
 * solved, unmarked; all but the first only when there are any (98 §3.4: a zero is not written, but «0/3» is the size of the
 * homework). Every number stands under one dot, so the figures by the dots add up to the homework: with yellow ones among the
 * solved «3/5» has no dot, and the green ones are a figure of their own. The words are for screen readers (the site's `sr-only`
 * and tooltips): those of the marks. `unmarkedSaid` — the chip «без отметки · 2 номера» is on the card: the grey «2» beside it was
 * the same number twice, so it is only spoken.
 */
function HomeworkStats({ stats, unmarkedSaid, testID }: { stats: ReviewSummary['stats']; unmarkedSaid: boolean; testID?: string }) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const { statuses } = m.common;
  const mixed = stats.yellow > 0;
  const boxes = [
    { key: 'solved', label: statuses.GREEN.label, value: `${stats.solved}/${stats.total}`, color: mixed ? null : theme.colors.greenSolid },
    // Seen only: «решено 3/5, с ошибками 1» says it.
    { key: 'green', label: null, value: String(mixed ? stats.green : 0), color: theme.colors.greenSolid },
    { key: 'yellow', label: statuses.YELLOW.label, value: String(stats.yellow), color: theme.colors.yellowSolid },
    { key: 'red', label: statuses.RED.label, value: String(stats.red), color: theme.colors.redSolid },
    // A neutral grey, as the site's muted dot: `cardBorder` is clear in the light palette, so the dot vanished.
    { key: 'unmarked', label: statuses.none.label, value: String(stats.unmarked), color: theme.status.neutral.solid },
  ].filter((box) => box.value !== '0');
  return (
    <View
      style={styles.stats}
      accessible
      accessibilityLabel={`${dict.students.review.statusAria}: ${boxes.flatMap((box) => (box.label ? [`${box.label} ${box.value}`] : [])).join(', ')}`}
      testID={testID}
    >
      {boxes.filter((box) => !(unmarkedSaid && box.key === 'unmarked')).map((box) => (
        <View key={box.key} style={styles.box}>
          {box.color ? <View style={[styles.dot, { backgroundColor: box.color }]} /> : null}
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
    <FactLine
      facts={[
        <Text key="date" variant="smallStrong" color="textStrong">
          {keepTogether(format(t.deadlineUntil, { date: deadline.date }))}
        </Text>,
        deadline.relative ? (
          <Text key="left" variant="smallStrong" color={tone}>
            {keepTogether(deadline.relative)}
          </Text>
        ) : null,
      ]}
      accessibilityLabel={summary.caption}
      testID={testID}
      style={styles.deadline}
    />
  );
}

export type HomeworkActionsProps = {
  assignment: TeacherHomeworkAssignment;
  /** The homework's label: titles of the sheets and of the PDF viewer. */
  label: string;
  stats: ReviewSummary['stats'];
  /** The chip «без отметки · 2 номера» stands on the card, here or by the deadline (`ReviewAside`): the grey figure is not drawn. */
  unmarkedSaid: boolean;
  /** The progress bar: it draws the figures of `stats`, so it stands right under them and never under the buttons. */
  bar: ReactNode;
  /** `aiEnabled && homeworkPlanEnabled`. */
  aiEditAvailable: boolean;
  /** The AI may not read about this student: the edit goes by the wish alone. */
  aiByNoteOnly: boolean;
  aiEdit: HomeworkAiEditState;
  pdf: HomeworkPdf;
  onCancel: () => void;
  /**
   * One row for everything where there is room for it (a tablet's panel, `useBeside`); a phone gives «Изменить с ИИ» a row of its
   * own, and so does a panel too narrow for all the figures: none of them is cut.
   */
  inline?: boolean;
  /** The homework is open: why its grey «Изменить с ИИ» cannot be used is written under it. A list of folded cards would only repeat it. */
  explained?: boolean;
  /**
   * The one thing beside the figures (`ReviewAside`): the yellow chip of the homework that waits for the teacher, in the words
   * of «Требует внимания», the grey one of what is not marked, or when the photos came. It stands at the end of the row of
   * figures, which is always there: with a line of its own it came and went with a mark, and the numbers under it moved from
   * under the finger. Where four figures leave no room for it, it goes to the next line and the figures stay whole. A
   * tablet's panel has it by the deadline.
   */
  aside?: ReviewAside | null;
  /** «фото сегодня, 16:41» under it (`ReviewSummary.arrived`): of a folded card, an open one shows the photos themselves. */
  arrived?: string | null;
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
 * «Отменить может только выдавший», and one line under the buttons says the same of the edit — in an open homework always
 * (99 O7), in a folded one from the first press on the grey button until the card is opened or left. The menus are bottom
 * sheets; a chosen row runs after the sheet has left (two modals never overlap).
 */
export function HomeworkActions({ assignment, label, stats, unmarkedSaid, bar, aiEditAvailable, aiByNoteOnly, aiEdit, pdf, onCancel, inline = false, explained = false, aside = null, arrived = null }: HomeworkActionsProps) {
  const styles = useStyles();
  const theme = useTheme();
  const { dict, m } = useI18n();
  const { id: assignmentId, canCancel } = assignment;
  const { scale } = useTextScale();
  const dot = DOT_SIZE + theme.space.xxs;
  const digit = theme.typography.smallStrong.fontSize * DIGIT_WIDTH * scale;
  const beside = useBeside(theme.sizes.minTouch + 2 * theme.space.sm + roomForMarks(unmarkedSaid ? { ...stats, unmarked: 0 } : stats, { figure: dot + digit + theme.space.md, dot }));
  const t = dict.students.review;
  // The grey button of a folded card was pressed. Opened, the card says it by itself; folded again it says nothing.
  const [asked, setAsked] = useState(false);
  if (explained && asked) setAsked(false);
  useStatusAnnouncement(asked ? t.aiEdit.onlyIssuer : null);
  const waitText = useWaitText();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const close = () => setSheet(null);
  const waiting = pdf.waitSeconds > 0;
  const blocked = { disabled: waiting, reason: waitText.retryIn(pdf.waitSeconds) };

  const boxes = (
    // Other figures are another view: measured before they are drawn.
    <View key={[...Object.values(stats), unmarkedSaid].join('-')} {...beside.figures} style={styles.whole}>
      <HomeworkStats stats={stats} unmarkedSaid={unmarkedSaid} testID={`review-stats-${assignmentId}`} />
    </View>
  );
  const button = aiEditAvailable ? (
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
  // A disabled button takes no press, and on the web it swallows it: the press is taken by what lies over it. A screen reader
  // has the button itself, whose hint says why.
  const edit = button ? (
    <View {...beside.button} style={styles.whole}>
      {button}
      {!canCancel && !explained ? (
        <PressableScale
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          tabIndex={-1}
          scaleTo={1}
          onPress={() => setAsked(true)}
          testID={`review-ai-edit-ask-${assignmentId}`}
          style={styles.over}
        />
      ) : null}
    </View>
  ) : null;
  const chip = arrived ? (
    <View style={styles.asides}>
      <HomeworkAside aside={aside} assignmentId={assignmentId} />
      <HomeworkArrived text={arrived} assignmentId={assignmentId} />
    </View>
  ) : (
    <HomeworkAside aside={aside} assignmentId={assignmentId} />
  );
  const why =
    edit && !canCancel && (explained || asked) ? (
      <Text variant="small" color="textMuted" testID={`review-ai-edit-why-${assignmentId}`}>
        {t.aiEdit.onlyIssuer}
      </Text>
    ) : null;
  const more = <MoreButton label={t.moreActions} busy={pdf.pending !== null} onPress={() => setSheet('more')} testID={`review-more-actions-${assignmentId}`} />;

  return (
    <View {...beside.row} style={styles.actionsBlock}>
      {edit && !(inline && beside.fits) ? (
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
            <View style={styles.actionsStart}>
              <View style={styles.figures}>
                {boxes}
                {chip}
              </View>
            </View>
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
      <HomeworkAiEditSheet visible={sheet === 'aiEdit'} title={label} assignment={assignment} byNoteOnly={aiByNoteOnly} state={aiEdit} onClose={close} />
    </View>
  );
}

/** What stands beside the figures: a chip where marks were not saved, a number or a photo is not looked at yet or not all of them are marked, else quiet words. */
export function HomeworkAside({ aside, assignmentId }: { aside: ReviewAside | null; assignmentId: string }) {
  const styles = useStyles();
  if (!aside) return null;
  if (aside.kind === 'photos' || aside.kind === 'checking') {
    return (
      <Text variant="small" color="textMuted" testID={`review-photos-state-${assignmentId}`} style={styles.photos}>
        {keepTogether(aside.text)}
      </Text>
    );
  }
  return <Chip tone={aside.kind === 'lost' ? 'red' : aside.kind === 'waiting' || aside.begun ? 'yellow' : 'muted'} label={aside.text} testID={`review-${aside.kind}-${assignmentId}`} style={styles.chip} />;
}

/** Photos came today, whatever else is to be said of the homework. */
export function HomeworkArrived({ text, assignmentId }: { text: string | null; assignmentId: string }) {
  if (!text) return null;
  return (
    <Text variant="smallStrong" color="label" testID={`review-arrived-${assignmentId}`}>
      {keepTogether(text)}
    </Text>
  );
}

const useStyles = makeStyles((t) => ({
  // Four figures are one thing: what stands beside them gives way.
  stats: { flexDirection: 'row', flexShrink: 0, gap: t.space.md },
  figures: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: t.space.md, rowGap: t.space.sm },
  // The row keeps the height of its figures.
  chip: { flexShrink: 1, marginVertical: -t.space.xxs },
  photos: { flexShrink: 1 },
  asides: { flexShrink: 1, alignItems: 'flex-end', gap: t.space.xs },
  // Of its own width in any row: it is measured, not squeezed.
  whole: { flexShrink: 0 },
  over: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  // No box around a figure: its edge is clear in the light theme, and the first dot stood off the card's left edge.
  box: { flexDirection: 'row', alignItems: 'center', gap: t.space.xxs },
  dot: { width: DOT_SIZE, height: DOT_SIZE, borderRadius: DOT_SIZE / 2 },
  deadline: { flexShrink: 1 },
  actionsBlock: { gap: t.space.sm },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  // The bar belongs to the figures above it: the buttons keep the card's own distance from it.
  actionsUnderBar: { marginTop: t.space.xxs },
  // Under the buttons, which stand at the right edge of a tablet's row.
  whyInline: { alignItems: 'flex-end' },
  // Takes the room the buttons leave, so «⋯» stands at the right edge.
  actionsStart: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
}));
