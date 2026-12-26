import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ScrollViewInstance } from 'react-native';

import { errorText } from '@/api';
import type { HomeworkPlanParticipant } from '@/api/types';
import { ActionSheet, MoreButton, SheetActionRow, type SheetAction } from '@/components/action-sheet';
import { useHandout } from '@/components/lessons';
import { LoadFailure, isWaitingForNetwork } from '@/components/load-failure';
import { RetryWaitLine, useWaitText } from '@/components/retry-wait';
import { uncapitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, type ScreenParams } from '@/navigation';
import { DetailAppBar, NotFoundScreen, useBackTitle } from '@/screens/shell';
import { handDraftSeed } from '@/services/homework-memory';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, Card, Dialog, EmptyState, ListCard, LoadingState, Notice, Panel, Panels, Screen } from '@/ui';

import { DraftAddSheet } from './drafts/draft-add-sheet';
import { DraftAnswer, DraftBoardNotices } from './drafts/draft-board-notices';
import { DraftDeadlineSheet } from './drafts/draft-deadline-sheet';
import { DraftHeaderActions } from './drafts/draft-header-actions';
import { DraftItemCard } from './drafts/draft-item-card';
import { DraftItemSkeleton } from './drafts/draft-item-skeleton';
import { DraftParticipantActions } from './drafts/draft-participant-actions';
import { DraftParticipantDetail } from './drafts/draft-participant-detail';
import { DraftParticipantRow } from './drafts/draft-participant-row';
import { DraftStudentHead } from './drafts/draft-student-head';
import { draftAddTopic, draftCreatedAt, draftStateText, isIssued, sameDraftSeed, shownDraftItem } from './drafts/drafts-logic';
import { useDraftBoard } from './drafts/use-draft-board';
import { useDraftCaptionText } from './drafts/use-draft-caption';
import { useDraftDeadline } from './drafts/use-draft-deadline';
import { AiPickSheet } from './lessons/ai-pick-sheet';
import { planStateOf } from './shared/plan-state';
import { RemovedNotice } from './shared/removed-notice';
import { useLatched } from './shared/use-latched';

/** Route params of `planner.draftBoard` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type PlannerDraftBoardScreenProps = ScreenParams['planner.draftBoard'];

/** In a narrower tablet the main button and the deadline have a row of their own, or the title would be left a word of width. */
const ASIDE_MIN_WINDOW = 1180;

const NO_IDS: readonly string[] = [];

/**
 * `planner.draftBoard` (98 R17, 97-sync-staff §2.7; owner 23.12.2026: «из частей занятия»): a prepared homework before the
 * student sees it. In the header its state, the ONE button that issues it and the deadline, changed in place; everything
 * rare is under «⋯». The draft of one student lies right on the page — his set as tiles and one card of the picked number;
 * of several — rows, and the tapped one in a sheet (a phone) or in the panel next to the list (a tablet). After an issue
 * «Отменить» stands beside the answer for 20 seconds.
 */
export function PlannerDraftBoardScreen({ planId }: PlannerDraftBoardScreenProps) {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const backTitle = useBackTitle();
  const { dict, m } = useI18n();
  const t = dict.planner.homeworkPlans.board;
  const confirm = dict.topics.widgets.confirm;

  const controller = useDraftBoard(planId);
  const { data: plan, board, now, notice, issueFailures } = controller;
  const handout = useHandout();
  const waitText = useWaitText();
  const captionOf = useDraftCaptionText();
  const deadline = useDraftDeadline(plan?.deadlineAt, now);

  const [menuOpen, setMenuOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deadlineOpen, setDeadlineOpen] = useState(false);
  // The student whose set is shown: in the sheet of a phone (`openId`), in the panel of a tablet
  // (`panelId`). Two states, so a window that becomes narrow does not pop a sheet up by itself.
  const [openId, setOpenId] = useState<string | null>(null);
  const [panelId, setPanelId] = useState<string | null>(null);
  // The number picked in each student's grid, by the number itself: one that is put back is shown again.
  const [pickedNumbers, setPickedNumbers] = useState<Record<string, string>>({});
  const [addFor, setAddFor] = useState<string | null>(null);
  const [aiFor, setAiFor] = useState<string | null>(null);
  /** The words the set of that student was asked for: what the AI is asked begins with them, and the picker opens on their topic. */
  const [askedNote, setAskedNote] = useState('');

  // Two modals must never overlap (iOS refuses the second one): «Добавить номер» and the AI open when the student's sheet
  // has left, and that sheet comes back when they have left in their turn.
  const afterSheet = useRef<(() => void) | null>(null);
  const returnTo = useRef<string | null>(null);
  const reopenSheet = () => {
    const id = returnTo.current;
    returnTo.current = null;
    if (id) setOpenId(id);
  };

  // The answer to an action is shown at the top of the board; the row that caused it may be far below.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const handoutFailure = handout.failure;
  useEffect(() => {
    if (notice || issueFailures.length > 0 || handoutFailure) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [notice, issueFailures, handoutFailure]);

  const { refreshing, refresh } = usePullRefresh([board]);

  // The sheets keep their student while they slide away: the content must not collapse mid-animation.
  const participantBy = (id: string | null) => plan?.participants.find((participant) => participant.id === id) ?? null;
  const sheetParticipant = useLatched(participantBy(openId));
  const aiParticipant = useLatched(participantBy(aiFor));
  const addParticipant = useLatched(participantBy(addFor));

  if (controller.notFound) return <NotFoundScreen description={errorText(board.error, dict.shells.notFoundDescription)} />;

  if (!plan) {
    return (
      <Screen
        testID="planner-draft-board-screen"
        header={<DetailAppBar title={dict.planner.lessonsSection.drafts} backTitle={backTitle} />}
        // As wide as the loaded board: its header must not move when the draft arrives.
        maxWidth="full"
      >
        {board.isError || isWaitingForNetwork(board) ? (
          <LoadFailure query={board} testID="draft-board-error" />
        ) : (
          <LoadingState variant="list" count={5} accessibilityLabel={m.common.a11y.loading} testID="draft-board-loading" />
        )}
      </Screen>
    );
  }

  const participants = plan.participants;
  const only = participants.length === 1 ? (participants[0] ?? null) : null;
  // A phone with several students: rows, and a sheet for the tapped one.
  const sheetMode = !theme.tablet && only === null;
  const { allIssued } = controller;
  const deadlinePassed = deadline.passed && !allIssued;

  const views = new Map(
    participants.map((participant) => {
      const planState = planStateOf(participant, now, participant.planRequestedAt);
      return [participant.id, { planState, caption: captionOf(participant, planState, plan.deadlineAt) }] as const;
    }),
  );
  const currentOf = (participant: HomeworkPlanParticipant) => shownDraftItem(participant.items, pickedNumbers[participant.id]);

  // Tablet: the tapped student, else the first one whose plan failed, else the first of the list.
  const panelParticipant =
    theme.tablet && only === null
      ? (participants.find((participant) => participant.id === panelId) ??
        participants.find((participant) => views.get(participant.id)?.caption.attention) ??
        participants[0] ??
        null)
      : null;
  // The board's own choice is pinned as soon as it is shown: a plan that arrives or fails meanwhile must
  // not move the panel to another student under the teacher's hands.
  if (panelParticipant && panelParticipant.id !== panelId) setPanelId(panelParticipant.id);

  /** Runs `action` once the student's sheet has left (at once where there is no sheet). */
  const leaveSheetFor = (action: () => void) => {
    if (!sheetMode || openId === null) {
      action();
      return;
    }
    afterSheet.current = action;
    returnTo.current = openId;
    setOpenId(null);
  };

  const recallNote = (participantId: string) => setAskedNote(controller.wishFor(participantId)?.note ?? '');

  const removedNotice = controller.undo ? (
    <RemovedNotice text={controller.undo.label} onUndo={controller.undoRemoval} testID="draft-removed" undoTestID="draft-undo-remove" />
  ) : null;

  const cardOf = (participant: HomeworkPlanParticipant) => {
    const current = currentOf(participant);
    const removed = controller.undo?.participantId === participant.id ? removedNotice : null;
    if (!current) return removed;
    return (
      <DraftItemCard
        // Another number must not keep this one's scroll and rendering.
        key={current.homeworkNumberId}
        item={current}
        inHomeworkUntil={participant.inHomeworkUntil[current.homeworkNumberId] ?? null}
        issued={isIssued(participant)}
        busy={controller.anyBusy || controller.waits.items.waiting || views.get(participant.id)?.planState.pending === true}
        removed={removed}
        onRemove={() => controller.removeItem(participant, current)}
      />
    );
  };

  const detailOf = (participant: HomeworkPlanParticipant, { top, split = false }: { top?: ReactNode; split?: boolean } = {}) => {
    const view = views.get(participant.id);
    if (!view) return null;
    return (
      <DraftParticipantDetail
        planId={planId}
        participant={participant}
        current={currentOf(participant)}
        planState={view.planState}
        aiAvailable={plan.aiAvailable}
        busy={controller.busy[participant.id]}
        draftBusy={controller.draftBusy !== null}
        planBlocked={controller.waits.plan.waiting}
        itemsBlocked={controller.waits.items.waiting}
        deadlineAt={plan.deadlineAt}
        deadlinePassed={deadlinePassed}
        top={top}
        card={split ? undefined : cardOf(participant)}
        split={split}
        onSelect={(item) => setPickedNumbers((picked) => ({ ...picked, [participant.id]: item.homeworkNumberId }))}
        onRetry={() => controller.regenerate(participant.id)}
        onAdd={() =>
          leaveSheetFor(() => {
            recallNote(participant.id);
            setAddFor(participant.id);
          })
        }
        onAi={() =>
          leaveSheetFor(() => {
            recallNote(participant.id);
            setAiFor(participant.id);
          })
        }
      />
    );
  };

  /** «Новое ДЗ» on the choice of the student, begun as this draft was. */
  const sameForAnother = (participant: HomeworkPlanParticipant) => {
    handDraftSeed(sameDraftSeed(plan, participant.items, controller.wishFor(participant.id)));
    navigation.open({ screen: 'planner.draftNew' });
  };

  const actionsOf = (participant: HomeworkPlanParticipant) =>
    only !== null && !isIssued(participant) ? undefined : (
      <DraftParticipantActions
        participant={participant}
        controller={controller}
        planPending={views.get(participant.id)?.planState.pending === true}
        deadlinePassed={deadlinePassed}
        single={only !== null}
        primaryIssue={sheetMode}
        onSame={only !== null ? () => sameForAnother(only) : undefined}
      />
    );

  const rows = participants.map((participant, index) => {
    const view = views.get(participant.id);
    if (!view) return null;
    return (
      <DraftParticipantRow
        key={participant.id}
        participant={participant}
        caption={view.caption}
        planPending={view.planState.pending}
        selected={panelParticipant?.id === participant.id}
        divider={index < participants.length - 1}
        onPress={() => (theme.tablet ? setPanelId(participant.id) : setOpenId(participant.id))}
      />
    );
  });

  // A row that cannot be used now says why (99 §6.1): nobody has a number yet (owner 18.12.2026), or its limit cools down.
  const noNumbers = participants.every((participant) => participant.items.length === 0);
  const coolingDown = (wait: { waiting: boolean; seconds: number }) => (wait.waiting ? { disabled: true, reason: waitText.retryIn(wait.seconds) } : {});
  const sourceLesson = plan.sourceLesson;
  const sourceLink = sourceLesson ? ({ screen: 'planner.lessonBoard', lessonId: sourceLesson.id } as const) : null;
  const menuActions: SheetAction[] = [
    {
      key: 'answers',
      label: t.answersPdf,
      icon: 'fileDown',
      ...(noNumbers ? { disabled: true, reason: dict.planner.lessonBoard.pdfNoNumbers } : coolingDown(handout.wait)),
      // A draft has no printable handout — only the answer sheet.
      onPress: () =>
        handout.open({
          lessonId: plan.id,
          kind: 'HOMEWORK',
          date: draftCreatedAt(plan),
          title: plan.title,
          studentNames: participants.map((participant) => participant.studentName),
          answers: true,
        }),
    },
    ...(sourceLesson && sourceLink && navigation.canOpen(sourceLink)
      ? [{ key: 'lesson', label: format(t.openLesson, { title: sourceLesson.title }), icon: 'presentation' as const, onPress: () => navigation.open(sourceLink) }]
      : []),
    ...(only !== null ? [{ key: 'same', label: m.planner.draftBoard.sameForAnother, icon: 'copy' as const, onPress: () => sameForAnother(only) }] : []),
    {
      key: 'delete',
      label: t.delete,
      icon: 'trash',
      tone: 'danger',
      ...coolingDown(controller.waits.draft),
      onPress: () => setDeleting(true),
    },
  ];

  // The sheet covers the board: the answer to an action taken in it (issued, not saved, not restarted),
  // the cool-down and this student's issue failure are repeated inside it.
  const sheetTop = (participant: HomeworkPlanParticipant) => {
    const failure = issueFailures.find((entry) => entry.participantId === participant.id);
    return (
      <>
        <DraftAnswer controller={controller} testID="draft-sheet-notice" />
        {failure ? <Notice tone="error" title={t.issueFailures} text={failure.message} testID="draft-sheet-issue-failure" /> : null}
        <RetryWaitLine
          seconds={Math.max(controller.waits.plan.seconds, controller.waits.items.seconds, controller.waits.draft.seconds)}
          testID="draft-sheet-wait"
        />
      </>
    );
  };

  const state = draftStateText({ issued: controller.issuedCount, total: participants.length }, dict.planner.homeworkPlans.detail);
  /** The right half of a tablet draft for one student: it keeps its place while there is no number to show yet. */
  const numberPanelOf = (participant: HomeworkPlanParticipant) => (
    <Panel>
      {participant.items.length > 0 ? null : views.get(participant.id)?.planState.pending ? (
        <DraftItemSkeleton testID={`draft-item-loading-${participant.id}`} />
      ) : (
        <EmptyState variant="plain" title={dict.planner.common.noTasksYet} testID={`draft-participant-empty-${participant.id}`} />
      )}
      {cardOf(participant)}
    </Panel>
  );
  const cardLink = sheetParticipant ? ({ screen: 'teacher.student.about', studentId: sheetParticipant.studentId } as const) : null;

  return (
    <Screen
      testID="planner-draft-board-screen"
      header={
        <DetailAppBar
          title={plan.title}
          // Issued to everybody: the homework lives on its own, and its deadline is no longer changed here.
          subtitle={allIssued ? `${state} · ${uncapitalized(deadline.text)}` : state}
          backTitle={backTitle}
          right={<MoreButton variant="glass" label={m.planner.draftBoard.actions} onPress={() => setMenuOpen(true)} testID="draft-board-menu" />}
          aside={allIssued ? undefined : <DraftHeaderActions controller={controller} single={only !== null} deadline={deadline} onDeadline={() => setDeadlineOpen(true)} />}
          asideMinWindow={ASIDE_MIN_WINDOW}
          testID="draft-board-app-bar"
        />
      }
      scroll={!theme.tablet}
      scrollRef={scrollRef}
      maxWidth="full"
      onRefresh={refresh}
      refreshing={refreshing}
    >
      <DraftBoardNotices plan={plan} controller={controller} handout={handout} deadlinePassed={deadlinePassed} onDeadline={() => setDeadlineOpen(true)} />

      {/* A number removed in a student's sheet can be put back there; once the sheet is closed, here. */}
      {sheetMode && openId === null ? removedNotice : null}

      {theme.tablet ? (
        <Panels testID="draft-board-list">
          {only ? (
            // One student: his set on the left, the picked number on the right — a list of one row would leave a panel empty.
            <>
              <Panel header={<DraftStudentHead participant={only} />} footer={actionsOf(only)}>
                {detailOf(only, { split: true })}
              </Panel>
              {numberPanelOf(only)}
            </>
          ) : (
            <>
              <Panel padded={false} contentStyle={styles.listPanel} accessibilityLabel={dict.planner.homeworkPlans.createForm.studentsLabel}>
                {rows}
              </Panel>
              <Panel
                header={panelParticipant ? <DraftStudentHead participant={panelParticipant} lifted /> : undefined}
                footer={panelParticipant ? actionsOf(panelParticipant) : undefined}
              >
                {panelParticipant ? detailOf(panelParticipant) : null}
              </Panel>
            </>
          )}
        </Panels>
      ) : only ? (
        // A draft for one student: no list to pick from, the set is right on the page.
        <Card style={styles.onlyCard}>
          <DraftStudentHead participant={only} />
          {detailOf(only)}
          {actionsOf(only)}
        </Card>
      ) : (
        <ListCard accessibilityLabel={dict.planner.homeworkPlans.createForm.studentsLabel} testID="draft-board-list">
          {rows}
        </ListCard>
      )}

      {sheetMode ? (
        <BottomSheet
          visible={openId !== null}
          onClose={() => setOpenId(null)}
          onClosed={() => {
            const next = afterSheet.current;
            afterSheet.current = null;
            next?.();
          }}
          closeLabel={m.common.actions.close}
          title={sheetParticipant?.studentName}
          footer={sheetParticipant ? actionsOf(sheetParticipant) : undefined}
          testID="draft-participant-sheet"
        >
          {sheetParticipant ? detailOf(sheetParticipant, { top: sheetTop(sheetParticipant) }) : null}
          {cardLink && navigation.canOpen(cardLink) ? (
            <SheetActionRow label={m.planner.draftBoard.studentCard} icon="user" onPress={() => navigation.open(cardLink)} testID="draft-sheet-student" />
          ) : null}
        </BottomSheet>
      ) : null}

      <ActionSheet visible={menuOpen} title={m.planner.draftBoard.actions} actions={menuActions} onClose={() => setMenuOpen(false)} testID="draft-board-actions" />

      <DraftDeadlineSheet
        visible={deadlineOpen}
        deadlineAt={plan.deadlineAt}
        pending={controller.deadline.isPending}
        disabled={controller.waits.draft.waiting}
        onClose={() => setDeadlineOpen(false)}
        // A refusal (the time has passed meanwhile) is told on the board, which the sheet would cover.
        onSubmit={(deadlineAt) => controller.deadline.mutate(deadlineAt, { onSettled: () => setDeadlineOpen(false) })}
      />

      <DraftAddSheet
        visible={addFor !== null}
        participant={addParticipant}
        topicIds={plan.topicIds ?? NO_IDS}
        topicOf={(bank) => draftAddTopic(bank, addParticipant?.items ?? [], askedNote)}
        onClose={() => setAddFor(null)}
        onClosed={reopenSheet}
        onAdd={(homeworkNumberIds) => {
          if (addParticipant) controller.addNumbers(addParticipant, homeworkNumberIds);
        }}
      />

      {aiParticipant ? (
        <AiPickSheet
          visible={aiFor !== null}
          hasItems={aiParticipant.items.length > 0}
          target="draft"
          initialNote={askedNote}
          studentName={aiParticipant.studentName}
          waitSeconds={controller.waits.plan.seconds}
          onClose={() => setAiFor(null)}
          onClosed={reopenSheet}
          onSubmit={(params) => controller.askAi(aiParticipant.id, params)}
        />
      ) : null}

      <Dialog
        visible={deleting}
        title={t.deleteTitle}
        description={t.deleteDescription}
        confirmLabel={confirm.confirm}
        pendingLabel={confirm.pending}
        cancelLabel={confirm.cancel}
        pending={controller.remove.isPending}
        onConfirm={() => controller.remove.mutate(undefined, { onSettled: () => setDeleting(false) })}
        onCancel={() => setDeleting(false)}
        testID="draft-delete-dialog"
      />
    </Screen>
  );
}

const useStyles = makeStyles((t) => ({
  onlyCard: { gap: t.space.md },
  listPanel: { gap: 0, paddingVertical: t.space.sm },
}));
