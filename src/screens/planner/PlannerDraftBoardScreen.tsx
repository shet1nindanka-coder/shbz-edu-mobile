import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorText } from '@/api';
import type { HomeworkPlanItem, HomeworkPlanParticipant } from '@/api/types';
import { ActionSheet, MoreButton, SheetActionRow, type SheetAction } from '@/components/action-sheet';
import { useHandout } from '@/components/lessons';
import { LoadFailure, isWaitingForNetwork } from '@/components/load-failure';
import { RetryWaitLine, useWaitText } from '@/components/retry-wait';
import { useStudentNumberFacts } from '@/components/student-number-facts';
import { UndoToast } from '@/components/undo-toast';
import { capitalized, uncapitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, type ScreenParams } from '@/navigation';
import { DetailAppBar, NotFoundScreen, useBackTitle } from '@/screens/shell';
import { handDraftSeed } from '@/services/homework-memory';
import { useForegroundTimeout } from '@/services/clock';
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
import { draftAddTopic, draftChoice, draftCreatedAt, draftMade, draftStateText, isIssued, noticeIsAbout, sameDraftSeed } from './drafts/drafts-logic';
import { useDraftBoard } from './drafts/use-draft-board';
import { useDraftCaptionText } from './drafts/use-draft-caption';
import { useDraftDeadline } from './drafts/use-draft-deadline';
import { AiPickSheet, type AiPickDraft } from './lessons/ai-pick-sheet';
import { useSteadyBody } from './lessons/use-steady-body';
import { DeletedLessonToast } from './shared/deleted-lesson';
import { useClosedPlanAnswers } from './shared/edit-answer';
import { neighbourOf, shownNumber, type NumberPick } from './shared/number-pick';
import { NOBODY, leftForWindow, openedByHand, openedByItself, sheetClosed, studentInPanel, studentInSheet, windowLeft } from './shared/open-student';
import { planStateOf } from './shared/plan-state';
import { QuestionRefusal } from './shared/question-refusal';
import { closesQuestion, refusalText } from './shared/refusal';
import { REMOVED_MS, RemovedNotice } from './shared/removed-notice';
import { useAnswerReveal } from './shared/use-answer-reveal';
import { useLatched } from './shared/use-latched';
import { useWindowGone } from './shared/use-window-gone';

/** Route params of `planner.draftBoard` (docs/spec/00-unified-contract.md §3; `ScreenParams` in src/navigation/routes.ts). */
export type PlannerDraftBoardScreenProps = ScreenParams['planner.draftBoard'];

/** In a narrower tablet the main button and the deadline have a row of their own, or the title would be left a word of width. */
const ASIDE_MIN_WINDOW = 1180;

const NO_IDS: readonly string[] = [];

/**
 * `planner.draftBoard` (98 R17, 97-sync-staff §2.7; owner 23.12.2026: «из частей занятия»): a prepared homework before the
 * student sees it. In the header its state, the ONE button that issues it and the deadline, changed in place; everything
 * rare is under «⋯». The draft of one student lies right on the page — his set as tiles and one card of the picked number;
 * of several — rows, and the tapped one in a sheet of one height (a phone) or in the panel next to the list (a tablet). After an issue
 * «Отменить» stands beside the answer for 20 seconds. The windows are siblings of `Screen`, as on the lesson board: a tablet that is turned
 * or split draws another page, and what was typed and picked in them stays.
 */
export function PlannerDraftBoardScreen({ planId }: PlannerDraftBoardScreenProps) {
  const styles = useStyles();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useAppNavigation();
  const backTitle = useBackTitle();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.homeworkPlans.board;
  const confirm = dict.topics.widgets.confirm;

  const controller = useDraftBoard(planId);
  const { data: plan, board, now, notice, issueFailures } = controller;
  const handout = useHandout();
  const waitText = useWaitText();
  const captionOf = useDraftCaptionText();
  const closedAnswers = useClosedPlanAnswers(planId);
  const steady = useSteadyBody();
  const deadline = useDraftDeadline(plan?.deadlineAt, now);

  const [menuOpen, setMenuOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deadlineOpen, setDeadlineOpen] = useState(false);
  /** The student whose set is shown, in the sheet of a phone and in the panel of a tablet alike. */
  const [openStudent, setOpenStudent] = useState(NOBODY);
  // The number picked in each student's grid; without a pick the draft chooses (`draftChoice`).
  const [picks, setPicks] = useState<Record<string, NumberPick>>({});
  const pick = (participantId: string, id: string, otherwise: string | null = null) => setPicks((current) => ({ ...current, [participantId]: { id, otherwise } }));
  /** The number that is being added: its tile is brought into sight once it is there. */
  const [revealed, setRevealed] = useState<string | null>(null);
  /** An answer that came, or was read, while a student's sheet was open: it stands under the list. */
  const [belowList, setBelowList] = useState<typeof notice>(null);
  const [addFor, setAddFor] = useState<string | null>(null);
  const [aiFor, setAiFor] = useState<string | null>(null);
  /** The words the set of that student was asked for: what the AI is asked begins with them, and the picker opens on their topic. */
  const [askedNote, setAskedNote] = useState('');
  /** What was typed for the AI and not sent, by student: it waits for him until the page is left. */
  const [aiDrafts, setAiDrafts] = useState<Readonly<Record<string, AiPickDraft | null>>>({});

  // Two modals must never overlap (iOS refuses the second one): «Добавить номер» and the AI open when the student's sheet
  // has left, and that sheet comes back when they have left in their turn.
  const afterSheet = useRef<(() => void) | null>(null);
  const reopenSheet = () => setOpenStudent((current) => windowLeft(current, true));
  const windowGone = useWindowGone(menuOpen || deleting || deadlineOpen);
  const ids = plan?.participants.map((participant) => participant.id) ?? NO_IDS;
  // A narrow window with several students: rows, and a sheet for the tapped one.
  const sheetMode = !theme.tablet && ids.length !== 1;
  const openId = sheetMode && windowGone ? studentInSheet(openStudent, ids) : null;
  /** What was asked for in the student's sheet and waits for it to leave. */
  const runAfterSheet = () => {
    const next = afterSheet.current;
    afterSheet.current = null;
    next?.();
  };
  // The window has become wide while the sheet was leaving: nothing reports then that it has left.
  useEffect(() => {
    if (!sheetMode) runAfterSheet();
  }, [sheetMode]);

  // The answer to an action is shown at the top of the board; the row that caused it may be far below.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const sheetScrollRef = useRef<ScrollViewInstance>(null);
  const panelScrollRef = useRef<ScrollViewInstance>(null);
  const handoutFailure = handout.failure;
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (notice || issueFailures.length > 0 || handoutFailure) scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion });
  }, [notice, issueFailures, handoutFailure, reducedMotion]);

  const { refreshing, refresh } = usePullRefresh([board]);
  const { scrollRef: listScrollRef, rowRef, answerRef, onAnswerLayout } = useAnswerReveal(notice);

  // As on the lesson board: while the numbers of a student are open the line about the one that has left waits for the next step; once the
  // sheet is closed it stands under the list for a while.
  const inList = sheetMode && openStudent.sheet === 'closed';
  useForegroundTimeout(controller.undo !== null && inList, REMOVED_MS, controller.dismissUndo);

  // The sheets keep their student while they slide away: the content must not collapse mid-animation.
  const participantBy = (id: string | null) => plan?.participants.find((participant) => participant.id === id) ?? null;
  const sheetParticipant = useLatched(participantBy(openId));
  const aiParticipant = useLatched(participantBy(aiFor));
  const addParticipant = useLatched(participantBy(addFor));
  // Where else his numbers are already is said on the card of each, whoever has put it into the set. Of a draft for several — of the one
  // whose set is open; of a homework that is given nothing is asked.
  const [first] = plan?.participants ?? [];
  const worked = ids.length === 1 ? (first ?? null) : participantBy(openStudent.id);
  const facts = useStudentNumberFacts(worked && !isIssued(worked) ? worked.studentId : null, true);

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
  // An answer there is while a sheet is open waits under the list, one about somebody else too: the sheet does not show that (`sheetTop`).
  if (sheetMode && openId !== null && notice && notice !== belowList) setBelowList(notice);
  // On a tablet always: over the panels it took the rows down by its height, and the next press opened another student.
  const answerBelow = notice !== null && (sheetMode ? notice === belowList : theme.tablet && only === null);
  const { allIssued } = controller;
  const deadlinePassed = deadline.passed && !allIssued;

  const views = new Map(
    participants.map((participant) => {
      const planState = planStateOf(participant, now, participant.planRequestedAt);
      return [participant.id, { planState, caption: captionOf(participant, planState, plan.deadlineAt, closedAnswers.isClosed(participant)) }] as const;
    }),
  );
  const currentOf = (participant: HomeworkPlanParticipant) => shownNumber(participant.items, picks[participant.id], draftChoice);

  /** The bin: the next number stands in the place of the one that leaves, and that one again when it is put back. */
  const removeNumber = (participant: HomeworkPlanParticipant, item: HomeworkPlanItem) => {
    pick(participant.id, item.homeworkNumberId, neighbourOf(participant.items.map((entry) => entry.homeworkNumberId), item.homeworkNumberId));
    controller.removeItem(participant, item);
  };
  const undoRemoval = () => {
    const undone = controller.undo;
    const participant = participants.find((entry) => entry.id === undone?.participantId);
    if (undone && participant) pick(participant.id, undone.homeworkNumberId, currentOf(participant)?.homeworkNumberId ?? null);
    controller.undoRemoval();
  };
  /** «Добавить номер»: the first of the added is the picked one as soon as it is in the set — the answer to the press. */
  const addNumbers = async (participant: HomeworkPlanParticipant, homeworkNumberIds: readonly string[]): Promise<string | null> => {
    const [first] = homeworkNumberIds;
    if (first === undefined) return null;
    pick(participant.id, first, currentOf(participant)?.homeworkNumberId ?? null);
    setRevealed(first);
    const refused = await controller.addNumbers(participant, homeworkNumberIds);
    if (refused !== null) setRevealed(null);
    return refused;
  };
  const reveal =
    revealed === null
      ? null
      : {
          homeworkNumberId: revealed,
          scrollRef: theme.tablet ? panelScrollRef : sheetMode ? sheetScrollRef : scrollRef,
          coveredTop: theme.tablet || sheetMode ? 0 : insets.top,
          onShown: () => setRevealed(null),
        };

  // Tablet: the student looked at last, else the first one whose plan failed, else the first of the list.
  const firstId = (participants.find((participant) => views.get(participant.id)?.caption.attention) ?? participants[0])?.id ?? null;
  const panelParticipant = theme.tablet && only === null ? participantBy(studentInPanel(openStudent, ids, firstId)) : null;
  // The board's own choice is pinned as soon as it is shown: a plan that arrives or fails meanwhile must
  // not move the panel to another student under the teacher's hands.
  if (panelParticipant && panelParticipant.id !== openStudent.id) setOpenStudent(openedByItself(panelParticipant.id));

  /** Opens another window from his numbers: once his sheet has left, at once where there is none. He is under it when it closes. */
  const leaveSheetFor = (participantId: string, action: () => void) => {
    setOpenStudent(leftForWindow(participantId));
    if (openId === null) action();
    else afterSheet.current = action;
  };

  const recallNote = (participantId: string) => setAskedNote(controller.wishFor(participantId)?.note ?? '');

  const removedNotice = controller.undo ? (
    <RemovedNotice text={controller.undo.label} onUndo={undoRemoval} testID="draft-removed" undoTestID="draft-undo-remove" />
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
        note={participant.id === worked?.id ? facts.noteOf(current.homeworkNumberId) : null}
        issued={isIssued(participant)}
        busy={controller.anyBusy || controller.waits.items.waiting || views.get(participant.id)?.planState.pending === true}
        removed={removed}
        onRemove={() => removeNumber(participant, current)}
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
        answerClosed={closedAnswers.isClosed(participant)}
        onCloseAnswer={() => closedAnswers.close(participant)}
        reveal={reveal}
        top={top}
        card={split ? undefined : cardOf(participant)}
        split={split}
        onSelect={(item) => {
          setRevealed(null);
          controller.dismissUndo();
          // Work in the numbers a tablet has opened by itself is as good as a press on his row.
          setOpenStudent(openedByHand(participant.id));
          pick(participant.id, item.homeworkNumberId);
        }}
        onRetry={() => controller.regenerate(participant.id)}
        onAdd={() =>
          leaveSheetFor(participant.id, () => {
            recallNote(participant.id);
            setAddFor(participant.id);
          })
        }
        onAi={() =>
          leaveSheetFor(participant.id, () => {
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
    const selected = panelParticipant?.id === participant.id;
    return (
      <View key={participant.id} ref={selected ? rowRef : undefined} collapsable={false}>
        <DraftParticipantRow
          participant={participant}
          caption={view.caption}
          planPending={view.planState.pending}
          selected={selected}
          divider={index < participants.length - 1}
          onPress={() => {
            if (controller.undo && controller.undo.participantId !== participant.id) controller.dismissUndo();
            setOpenStudent(openedByHand(participant.id));
          }}
        />
      </View>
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
      onPress: () => {
        controller.remove.reset();
        setDeleting(true);
      },
    },
  ];

  // The sheet covers the board: the answer to an action taken in it (issued, not saved, not restarted),
  // the cool-down and this student's issue failure are repeated inside it.
  const sheetTop = (participant: HomeworkPlanParticipant) => {
    const failure = issueFailures.find((entry) => entry.participantId === participant.id);
    return (
      <>
        {notice && noticeIsAbout(notice, participant.id) ? <DraftAnswer controller={controller} testID="draft-sheet-notice" /> : null}
        {failure ? <Notice tone="error" title={t.issueFailures} text={failure.message} testID="draft-sheet-issue-failure" /> : null}
        <RetryWaitLine
          seconds={Math.max(controller.waits.plan.seconds, controller.waits.items.seconds, controller.waits.draft.seconds)}
          testID="draft-sheet-wait"
        />
      </>
    );
  };

  const openDeadline = () => {
    controller.deadline.reset();
    setDeadlineOpen(true);
  };
  const deadlineError = refusalText(controller.deadline.error, t.deadlineFailed);
  // Only the answer was lost: the draft that has been read again has the deadline that was asked for.
  if (deadlineOpen && deadlineError !== null && plan.deadlineAt !== null && Date.parse(plan.deadlineAt) === Date.parse(controller.deadline.variables ?? '')) setDeadlineOpen(false);

  const state = draftStateText({ issued: controller.issuedCount, total: participants.length }, dict.planner.homeworkPlans.detail);
  const made = draftMade({ createdAt: draftCreatedAt(plan), issuedCount: controller.issuedCount, participantsCount: participants.length }, now, m.planner.drafts.made, locale, zone);
  /** The right half of a tablet draft for one student: it keeps its place while there is no number to show yet. */
  const numberPanelOf = (participant: HomeworkPlanParticipant) => (
    <Panel>
      {participant.items.length > 0 ? null : views.get(participant.id)?.planState.pending ? (
        <DraftItemSkeleton testID={`draft-item-loading-${participant.id}`} />
      ) : (
        <EmptyState variant="plain" title={capitalized(m.common.lesson.noNumbers)} testID={`draft-participant-empty-${participant.id}`} />
      )}
      {cardOf(participant)}
    </Panel>
  );
  const sheetActions = sheetParticipant ? actionsOf(sheetParticipant) : undefined;
  const cardLink = sheetParticipant ? ({ screen: 'teacher.student.about', studentId: sheetParticipant.studentId } as const) : null;

  // Over the dock: under the list of a small phone nobody saw it before it had gone.
  const removedToast =
    controller.undo && sheetMode && openId === null ? (
      <UndoToast key={controller.undo.label} text={controller.undo.label} undoLabel={dict.planner.common.undo} onUndo={undoRemoval} stays testID="draft-removed" />
    ) : null;

  return (
    <>
      <Screen
        testID="planner-draft-board-screen"
        header={
          <DetailAppBar
            title={plan.title}
            // Issued to everybody: the homework lives on its own, and its deadline is no longer changed here.
            subtitle={[state, allIssued ? uncapitalized(deadline.text) : made?.shown ? made.text : null].filter(Boolean).join(' · ')}
            subtitleSpoken={made && !made.shown ? [state, made.text].join(', ') : undefined}
            backTitle={backTitle}
            right={<MoreButton variant="glass" label={m.planner.draftBoard.actions} onPress={() => setMenuOpen(true)} testID="draft-board-menu" />}
            aside={allIssued ? undefined : <DraftHeaderActions controller={controller} single={only !== null} deadline={deadline} onDeadline={openDeadline} />}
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
        <DraftBoardNotices
          plan={plan}
          controller={controller}
          handout={handout}
          deadlinePassed={deadlinePassed}
          onDeadline={openDeadline}
          answerBelow={answerBelow}
        />

        {theme.tablet ? (
          <Panels testID="draft-board-list">
            {only ? (
              // One student: his set on the left, the picked number on the right — a list of one row would leave a panel empty.
              <>
                <Panel header={<DraftStudentHead participant={only} />} footer={actionsOf(only)} scrollRef={panelScrollRef}>
                  {detailOf(only, { split: true })}
                </Panel>
                {numberPanelOf(only)}
              </>
            ) : (
              <>
                <Panel padded={false} contentStyle={styles.listPanel} scrollRef={listScrollRef} accessibilityLabel={dict.planner.homeworkPlans.createForm.studentsLabel}>
                  {rows}
                  {answerBelow ? (
                    <View ref={answerRef} collapsable={false} onLayout={onAnswerLayout} style={styles.listAnswer}>
                      <DraftAnswer controller={controller} testID="draft-notice" />
                    </View>
                  ) : null}
                </Panel>
                <Panel
                  header={panelParticipant ? <DraftStudentHead participant={panelParticipant} lifted /> : undefined}
                  footer={panelParticipant ? actionsOf(panelParticipant) : undefined}
                  scrollRef={panelScrollRef}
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

        {/* What was done in a student's sheet — the homework issued — is answered there; once the sheet is closed, here, under the list, so
            that no name moves when the line comes and goes. */}
        {answerBelow && sheetMode && openId === null ? <DraftAnswer controller={controller} testID="draft-notice" /> : null}

      </Screen>

      {sheetMode ? (
        <BottomSheet
          visible={openId !== null}
          onClose={() => setOpenStudent(sheetClosed)}
          onClosed={runAfterSheet}
          closeLabel={m.common.actions.close}
          title={sheetParticipant?.studentName}
          footer={sheetActions ? <View onLayout={steady.onFooter}>{sheetActions}</View> : undefined}
          scrollRef={sheetScrollRef}
          testID="draft-participant-sheet"
        >
          {/* One height for every student and every number, as on the lesson (`useSteadyBody`). */}
          <View style={{ minHeight: steady.minHeight(sheetActions !== undefined) }}>
            {sheetParticipant ? detailOf(sheetParticipant, { top: sheetTop(sheetParticipant) }) : null}
            {cardLink && navigation.canOpen(cardLink) ? (
              <SheetActionRow label={m.planner.draftBoard.studentCard} icon="user" onPress={() => navigation.open(cardLink)} testID="draft-sheet-student" />
            ) : null}
          </View>
        </BottomSheet>
      ) : null}

      <ActionSheet visible={menuOpen} title={m.planner.draftBoard.actions} actions={menuActions} onClose={() => setMenuOpen(false)} testID="draft-board-actions" />

      <DraftDeadlineSheet
        visible={deadlineOpen}
        deadlineAt={plan.deadlineAt}
        pending={controller.deadline.isPending}
        error={deadlineError}
        waitSeconds={controller.waits.draft.seconds}
        onClose={() => setDeadlineOpen(false)}
        onSubmit={(deadlineAt) => controller.deadline.mutate(deadlineAt, closesQuestion(() => setDeadlineOpen(false)))}
      />

      <DraftAddSheet
        visible={addFor !== null}
        participant={addParticipant}
        topicIds={plan.topicIds ?? NO_IDS}
        topicOf={(bank) => draftAddTopic(bank, addParticipant?.items ?? [], askedNote)}
        onClose={() => setAddFor(null)}
        onClosed={reopenSheet}
        waitSeconds={controller.waits.items.seconds}
        onAdd={(homeworkNumberIds) => (addParticipant ? addNumbers(addParticipant, homeworkNumberIds) : Promise.resolve(null))}
      />

      {aiParticipant ? (
        <AiPickSheet
          visible={aiFor !== null}
          hasItems={aiParticipant.items.length > 0}
          target="draft"
          byNoteOnly={aiParticipant.aiByNoteOnly}
          initialNote={askedNote}
          studentName={aiParticipant.studentName}
          waitSeconds={controller.waits.plan.seconds}
          draft={aiDrafts[aiParticipant.id] ?? null}
          onDraftChange={(draft) => setAiDrafts((current) => ({ ...current, [aiParticipant.id]: draft }))}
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
        confirmDisabled={controller.waits.draft.waiting}
        onConfirm={() => controller.remove.mutate(undefined, closesQuestion(() => setDeleting(false)))}
        onCancel={() => setDeleting(false)}
        testID="draft-delete-dialog"
      >
        <QuestionRefusal error={refusalText(controller.remove.error, t.deleteFailed)} seconds={controller.waits.draft.seconds} testID="draft-delete" />
      </Dialog>
      {removedToast ?? <DeletedLessonToast />}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  onlyCard: { gap: t.space.md },
  listPanel: { gap: 0, paddingVertical: t.space.sm },
  listAnswer: { paddingHorizontal: t.space.card, paddingVertical: t.space.md },
}));
