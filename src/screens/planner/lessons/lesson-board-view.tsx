import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, type ScrollViewInstance } from 'react-native';

import { errorText } from '@/api';
import type { LessonBoardItem, LessonBoardModel, LessonBoardParticipant } from '@/api/types';
import { ActionSheet, MoreButton, type SheetAction } from '@/components/action-sheet';
import { planRequestedAtOf, useHandout } from '@/components/lessons';
import { ProgressHistorySheet } from '@/components/progress-history';
import { RetryWaitLine } from '@/components/retry-wait';
import { keepNames, keepTimes, keepTogether } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { useCurrentUser } from '@/providers';
import { DetailAppBar } from '@/screens/shell';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import {
  BottomSheet,
  Card,
  Dialog,
  ListCard,
  Notice,
  Panel,
  Panels,
  Screen,
  Text,
  TextButton,
  useNavigationFocused,
} from '@/ui';

import { planStateOf } from '../shared/plan-state';
import { useLatched } from '../shared/use-latched';
import { AiPickSheet } from './ai-pick-sheet';
import { AttendanceChip } from './attendance-chip';
import {
  boardSignal,
  canAddToParticipant,
  canAiPick,
  canMove,
  classOverviewOf,
  leadersLine,
  lessonStateAction,
  needsTeacherNow,
  pickBoardItemId,
  presenceLine,
  seatsLine,
  showsAttendance,
  showsJoinRequests,
  showsResultToggle,
  spentByItem,
  type BoardSignal,
} from './board-logic';
import { BoardAnswers, BoardStanding } from './board-notices';
import { FinishDialog } from './finish-dialog';
import { ItemResultBar } from './item-result-bar';
import { JoinRequests } from './join-requests';
import { LeadersSheet } from './leaders-sheet';
import { LessonClock } from './lesson-clock';
import { ManualAddSheet } from './manual-add-sheet';
import { MoveSheet } from './move-sheet';
import { ParticipantDetail } from './participant-detail';
import { ParticipantRow } from './participant-row';
import { SubmissionReviewSheet } from './submission-review-sheet';
import { useBoardSignals } from './use-board-signal';
import { useHeldRows } from './use-held-rows';
import { useLessonBoardActions } from './use-lesson-board-actions';
import { useLessonClock } from './use-lesson-clock';
import { useLessonWhen } from './use-lesson-when';
import type { LessonBoardController } from './use-lesson-board';

export type LessonBoardViewProps = { lesson: LessonBoardModel; controller: LessonBoardController };

/** After a sheet this screen does not own has been told to close: its exit animation plus a margin. */
const REOPEN_MARGIN_MS = 140;

// Stable empties: the add sheet memoises its topics on these.
const NO_IDS: readonly string[] = [];
const NO_HOMEWORK: Readonly<Record<string, string>> = {};

/** The signals repeated in the student's sheet and panel (the site's header chip); the others are plain in the sheet itself. */
const isPersonal = (signal: BoardSignal): boolean => signal?.kind === 'idleAlert' || signal?.kind === 'idleWarn' || signal?.kind === 'awaiting';

/**
 * The lesson board (docs/design/glass-over-paper.md §7 «The class on the lesson board»; 95-sync-lessons §2.3, §2.4;
 * owner 22 – 23.12.2026): in the header «Доска» and «Видеозвонок»; then the requests of late students; then one phrase
 * about the time with its bar and the class — a row per student with his own topic, the scale of his numbers and one
 * signal when the teacher is needed; under it the one action of the moment. A row opens the student's numbers with the
 * result buttons: a sheet on a phone, the panel next to the class on a tablet; a lesson for one student shows them right
 * on the page. Everything rare is in «⋯». The board explains nothing in sentences (§1a).
 */
export function LessonBoardView({ lesson, controller }: LessonBoardViewProps) {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { dict, m, locale } = useI18n();
  const viewer = useCurrentUser();
  const t = dict.planner.lessonBoard;
  const confirm = dict.topics.widgets.confirm;
  const { board, now, notice } = controller;
  const handout = useHandout();
  const signals = useBoardSignals();
  const whenOf = useLessonWhen(now);

  const [menuOpen, setMenuOpen] = useState(false);
  const [confirming, setConfirming] = useState<'finish' | 'delete' | 'leave' | null>(null);
  const [moveOpen, setMoveOpen] = useState(false);
  // The student whose numbers are shown: in the sheet of a phone (`openId`), in the panel of a tablet
  // (`panelId`). Two states, so a window that becomes narrow does not pop a sheet up by itself.
  const [openId, setOpenId] = useState<string | null>(null);
  const [panelId, setPanelId] = useState<string | null>(null);
  // The number picked in each student's grid; without a pick the board chooses (`pickBoardItemId`).
  const [pickedItems, setPickedItems] = useState<Record<string, string>>({});
  const [addFor, setAddFor] = useState<string | null>(null);
  const [aiFor, setAiFor] = useState<string | null>(null);
  const [leadersOpen, setLeadersOpen] = useState(false);
  const [historyFor, setHistoryFor] = useState<{ studentId: string; homeworkNumberId: string } | null>(null);
  const [reviewFor, setReviewFor] = useState<{ participantId: string; itemId: string } | null>(null);
  /** The one student of a phone lesson, once the teacher has worked in his card right on the page. */
  const [workedInline, setWorkedInline] = useState<string | null>(null);

  // Two modals must never overlap (iOS refuses the second one): what the student's sheet asked for runs
  // when the sheet has left, and the sheet comes back when the next one — "add a problem", the status
  // history, «Решение» — has left in its turn.
  const afterSheet = useRef<(() => void) | null>(null);
  const [returnTo, setReturnTo] = useState<string | null>(null);
  const returnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const focused = useNavigationFocused();
  const reopen = useRef<() => void>(() => undefined);
  useEffect(() => {
    reopen.current = () => {
      setReturnTo(null);
      // Only on the board itself: a teacher who has left it meanwhile (a link of the history) is not followed.
      if (returnTo && focused) setOpenId(returnTo);
    };
  }, [returnTo, focused]);
  useEffect(
    () => () => {
      if (returnTimer.current) clearTimeout(returnTimer.current);
    },
    [],
  );
  const reopenSheet = () => reopen.current();

  // The answer to an action is shown at the top of the board; the row that caused it may be far below.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const handoutFailure = handout.failure;
  useEffect(() => {
    if (notice || handoutFailure) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [notice, handoutFailure]);

  const { refreshing, refresh } = usePullRefresh([board]);

  // A fresh click on the attendance chip counts at once: the row of a student marked «был» stops calling for him.
  const participants = lesson.participants.map((participant) => {
    const attendance = controller.attendanceOf(participant);
    return attendance === participant.attendance ? participant : { ...participant, attendance };
  });
  const byId = new Map(participants.map((participant) => [participant.id, participant] as const));
  // One student is shown right on the page: no list to pick from, nothing to fold (93-sync-lessons §2.7.4).
  const single = participants.length === 1;
  const nobody = participants.length === 0;
  // A phone with a class: rows, and a sheet for the tapped student.
  const sheetMode = !theme.tablet && !single;

  // A second student was let in while the teacher worked with the first one on the page: the card he works in does not
  // fold by itself — it goes on in the student's sheet, after the sheet that is open now, if there is one.
  if (sheetMode && workedInline !== null) {
    setWorkedInline(null);
    if (byId.has(workedInline)) {
      if (addFor || aiFor || historyFor || reviewFor || menuOpen || moveOpen || confirming) setReturnTo(workedInline);
      else setOpenId(workedInline);
    }
  }

  // The sheet keeps its student while it slides away: its content must not collapse mid-animation.
  const sheetParticipant = useLatched(openId === null ? null : (byId.get(openId) ?? null));
  // The AI pick sheet keeps its student while it slides away, for the same reason.
  const aiParticipant = useLatched(aiFor === null ? null : (byId.get(aiFor) ?? null));
  const reviewed = reviewFor ? byId.get(reviewFor.participantId) : undefined;
  const reviewedItem = reviewed?.items.find((item) => item.id === reviewFor?.itemId);
  const review = useLatched(reviewed && reviewedItem ? { participant: reviewed, item: reviewedItem } : null, sameReview);

  // ───────────────────────────── the class ─────────────────────────────

  const overview = classOverviewOf(participants, lesson, now);
  const clock = useLessonClock(lesson, overview, now);
  const rowsById = new Map(
    overview.rows.map((row) => {
      const participant = byId.get(row.id)!;
      const planState = planStateOf(participant, now, planRequestedAtOf(participant.id));
      const signal = boardSignal(participant, planState, lesson, now);
      return [row.id, { row, planState, signal, view: signals.rowView(row, signal, lesson.status) }] as const;
    }),
  );
  const { order, hold } = useHeldRows(
    overview.rows.map((row) => row.id),
    openId !== null,
  );

  const currentOf = (participant: LessonBoardParticipant) => {
    const id = pickBoardItemId(participant.items, pickedItems[participant.id]);
    return participant.items.find((item) => item.id === id) ?? null;
  };

  // Tablet: the tapped student, else the first one who needs the teacher, else the first of the class.
  const firstId = order.find((id) => needsTeacherNow(rowsById.get(id)?.signal ?? null)) ?? order[0];
  const panelParticipant = theme.tablet ? (byId.get(panelId ?? '') ?? byId.get(firstId ?? '') ?? null) : null;
  // The board's own choices are pinned as soon as they are shown: the next re-read (a check that ended, a
  // result that was marked) must not move the panel to another student, or the card to another number,
  // under the teacher's hands.
  if (panelParticipant && panelParticipant.id !== panelId) setPanelId(panelParticipant.id);
  const pinned = panelParticipant ?? (single && !theme.tablet ? (participants[0] ?? null) : null);
  if (pinned) {
    const picked = pickedItems[pinned.id];
    const auto = pickBoardItemId(pinned.items);
    if (auto !== null && !pinned.items.some((item) => item.id === picked)) setPickedItems((current) => ({ ...current, [pinned.id]: auto }));
  }
  /** A tap on a student's row. The sheet opens on the number that needs the teacher now. */
  const showParticipant = (participant: LessonBoardParticipant) => {
    hold();
    if (theme.tablet) {
      setPanelId(participant.id);
      return;
    }
    const auto = pickBoardItemId(participant.items);
    if (auto !== null) setPickedItems((current) => ({ ...current, [participant.id]: auto }));
    setOpenId(participant.id);
  };

  const openPhotos = (item: LessonBoardItem, index: number) => {
    const photos = item.submission?.photoFileIds ?? [];
    navigation.openFiles(
      photos.map((fileId, position) => ({ id: fileId, originalName: `${format(t.photo, { n: position + 1 })}.jpg`, mimeType: 'image/jpeg' })),
      { initialIndex: index, title: format(dict.planner.common.numberSign, { n: item.number }) },
    );
  };

  /** Runs `action` once the student's sheet has left (at once where there is no sheet). */
  const leaveSheetFor = (action: () => void) => {
    if (!sheetMode || openId === null) {
      action();
      return;
    }
    afterSheet.current = action;
    setReturnTo(openId);
    setOpenId(null);
  };

  const detailOf = (participant: LessonBoardParticipant, slots: { top?: ReactNode; results?: ReactNode } = {}) => {
    const view = rowsById.get(participant.id);
    if (!view) return null;
    const undo = controller.undo && controller.undo.participantId === participant.id ? controller.undo : null;
    // About him and not about his plan: a failed plan has its own notice in the sheet and must not hide «не в классе 12 мин».
    const signal = lesson.status === 'ACTIVE' && isPersonal(view.row.signal) ? signals.signalView(view.row.signal, view.row) : null;
    return (
      <ParticipantDetail
        participant={participant}
        current={currentOf(participant)}
        lessonStatus={lesson.status}
        planState={view.planState}
        spentByItemId={spentByItem(participant, lesson.startsAt)}
        presence={signals.presenceText(presenceLine(participant, lesson.status, signal !== null))}
        signal={signal}
        aiAvailable={lesson.aiAvailable}
        busy={controller.busy[participant.id]}
        planBlocked={controller.waits.plan.waiting}
        itemsBlocked={controller.waits.items.waiting}
        itemErrors={controller.itemErrors}
        now={now}
        undoText={undo ? undo.label : null}
        top={slots.top}
        results={slots.results}
        attendance={
          showsAttendance(lesson) ? (
            <AttendanceChip
              value={participant.attendance}
              studentName={participant.studentName}
              disabled={controller.attendance.isPending}
              onChange={(value) => controller.attendance.mutate({ participantId: participant.id, value, previous: participant.attendance })}
              testID={`lesson-attendance-${participant.id}`}
            />
          ) : undefined
        }
        aiPick={
          canAiPick(lesson, view.planState.pending) && canAddToParticipant(lesson, participant)
            ? {
                label: participant.items.length > 0 ? t.aiPick.reopen : t.aiPick.open,
                prominent: participant.items.length === 0,
                onPress: () => leaveSheetFor(() => setAiFor(participant.id)),
              }
            : undefined
        }
        canAdd={canAddToParticipant(lesson, participant)}
        onUndo={controller.undoRemoval}
        onSelect={(item) => setPickedItems((picked) => ({ ...picked, [participant.id]: item.id }))}
        onRetry={() => controller.regenerate(participant.id)}
        onAdd={() => leaveSheetFor(() => setAddFor(participant.id))}
        onRemove={(item) => controller.removeItem(participant, item)}
        onHistory={(item) => leaveSheetFor(() => setHistoryFor({ studentId: participant.studentId, homeworkNumberId: item.homeworkNumberId }))}
        onOpenPhoto={openPhotos}
        onReview={(item) => leaveSheetFor(() => setReviewFor({ participantId: participant.id, itemId: item.id }))}
      />
    );
  };

  const resultBarOf = (participant: LessonBoardParticipant, item: LessonBoardItem | null = currentOf(participant)) => {
    // Before the start a result cannot be set; one set earlier can still be cleared (93-sync-lessons §2.7.2).
    if (!item || !showsResultToggle(lesson, item)) return undefined;
    const resultWait = controller.waits.result.seconds;
    return (
      <ItemResultBar
        item={item}
        participantId={participant.id}
        disabled={
          controller.busy[participant.id] !== undefined ||
          controller.waits.items.waiting ||
          controller.savingItemIds.includes(item.id) ||
          resultWait > 0
        }
        waitSeconds={resultWait}
        onResult={(result) => {
          // The marked number stays the shown one: without a pick the board would jump to the next number
          // that waits for the teacher, and the mark just made could not be seen or corrected.
          setPickedItems((picked) => ({ ...picked, [participant.id]: item.id }));
          controller.markResult(participant.id, item.id, result);
        }}
      />
    );
  };

  const rows = order.flatMap((id, index) => {
    const entry = rowsById.get(id);
    const participant = byId.get(id);
    if (!entry || !participant) return [];
    return [
      <ParticipantRow
        key={id}
        row={entry.row}
        view={entry.view}
        lessonStatus={lesson.status}
        planPending={entry.planState.pending}
        selected={panelParticipant?.id === id}
        divider={index < order.length - 1}
        onPress={() => showParticipant(participant)}
      />,
    ];
  });

  // ───────────────────────────── the actions of the lesson ─────────────────────────────

  /** The sheet carries the day of the lesson, not the day it was created (95-sync-lessons §2.10). */
  const handoutInfo = {
    lessonId: lesson.id,
    kind: 'LESSON',
    date: lesson.startsAt ?? lesson.createdAt,
    title: lesson.title,
    studentNames: lesson.participants.map((participant) => participant.studentName),
  } as const;
  const openHandout = () => handout.open(handoutInfo);
  const actions = useLessonBoardActions(lesson, controller, { handout, openHandout, onFinish: () => setConfirming('finish') });
  const stateAction = lessonStateAction(lesson, now);
  // The PDFs are inactive while nobody has a number, and say why (owner 18.12.2026). Every PDF has the same mark here as
  // on the student card and in a homework: a check would read as an option that is switched on.
  const noNumbers = participants.every((participant) => participant.items.length === 0);
  const pdf = { disabled: noNumbers || handout.wait.waiting, reason: noNumbers ? t.pdfNoNumbers : undefined };
  const primaryName = lesson.manage.primaryName;

  // Everything rare, delete last (owner 22.12.2026). What the lesson's own button already does is not repeated.
  const menuActions: SheetAction[] = [
    ...(stateAction === 'handout' ? [] : [{ key: 'handout', label: t.downloadPdf, icon: 'fileDown' as const, ...pdf, onPress: openHandout }]),
    { key: 'answers', label: t.answersPdf, icon: 'fileDown', ...pdf, onPress: () => handout.open({ ...handoutInfo, answers: true }) },
    ...(lesson.boardPdfUntil
      ? [{ key: 'board-pdf', label: dict.whiteboard.pdf, icon: 'fileDown' as const, onPress: () => navigation.open({ screen: 'board.pdf', lessonId: lesson.id }) }]
      : []),
    ...(stateAction === 'homework'
      ? []
      : [
          {
            key: 'homework',
            label: t.issueHomework,
            icon: 'send' as const,
            onPress: () => navigation.open({ screen: 'planner.draftNew', lessonId: lesson.id }),
          },
        ]),
    ...(canMove(lesson)
      ? [{ key: 'move', label: t.move, icon: 'calendar' as const, disabled: controller.waits.lesson.waiting, onPress: () => setMoveOpen(true) }]
      : []),
    ...(lesson.leaderControl
      ? [{ key: 'leaders', label: dict.schedule.board.leaderLabel, icon: 'users' as const, onPress: () => setLeadersOpen(true) }]
      : []),
    ...(lesson.manage.canLeave
      ? [
          {
            // A co-leader steps down before the start: the lesson stays with the other leaders.
            key: 'leave',
            label: t.manage.leave,
            icon: 'logout' as const,
            disabled: controller.waits.lesson.waiting,
            onPress: () => setConfirming('leave'),
          },
        ]
      : []),
    {
      // For a co-leader the action stays and says who may: a vanished one reads as a breakage.
      key: 'delete',
      label: t.delete,
      icon: 'trash',
      tone: 'danger',
      disabled: !lesson.manage.canDelete || controller.waits.lesson.waiting,
      reason: lesson.manage.canDelete ? undefined : primaryName ? format(t.manage.deleteOnlyPrimary, { name: primaryName }) : t.manage.deleteOnlyPrimaryNoName,
      onPress: () => setConfirming('delete'),
    },
  ];

  const addParticipant = byId.get(addFor ?? '') ?? null;
  const addExistingIds = addParticipant ? addParticipant.items.map((item) => item.homeworkNumberId) : NO_IDS;
  const decidingJoin = controller.decideJoin.isPending && controller.decideJoin.variables ? controller.decideJoin.variables : null;
  // «Ведут: Анна Петрова, вы» — the header's caption on a phone, the class panel's meta on a tablet.
  const leaders = leadersLine(lesson.leaders, viewer.id, dict.planner.lessonDetail);
  // Before the lesson there is no line above the class: the places of an open one stand with its time.
  const seats = lesson.status === 'PLANNED' ? seatsLine(lesson, dict.schedule.card) : null;
  const leaderNames = lesson.leaders.map((leader) => leader.name);
  const subtitle = [
    whenOf(lesson),
    seats ? keepTogether(seats.charAt(0).toLocaleLowerCase(locale) + seats.slice(1)) : null,
    theme.tablet || !leaders ? null : keepNames(leaders, leaderNames),
  ]
    .filter(Boolean)
    .join('\u00a0· ');
  // The sheet covers the board: the answer to an action taken in it (a set that was not saved, a plan
  // that was not restarted) and the cool-down are repeated inside it.
  const sheetTop = (
    <>
      {notice ? (
        <Notice tone={notice.tone} text={notice.text} onDismiss={controller.dismissNotice} dismissLabel={m.common.actions.close} testID="lesson-sheet-notice" />
      ) : null}
      <RetryWaitLine seconds={Math.max(controller.waits.plan.seconds, controller.waits.items.seconds)} testID="lesson-sheet-wait" />
    </>
  );

  return (
    <Screen
      testID="planner-lesson-board-screen"
      header={
        <DetailAppBar
          // Without its day and time: they stand right under it (98 R7, R27).
          title={keepTimes(lesson.nameNearTime)}
          subtitle={subtitle || undefined}
          backTitle={m.shell.tabs.lessons}
          right={<MoreButton variant="glass" label={t.manage.more} onPress={() => setMenuOpen(true)} testID="lesson-board-menu" />}
          aside={actions.header ?? undefined}
          testID="lesson-board-app-bar"
        />
      }
      scroll={!theme.tablet}
      scrollRef={scrollRef}
      maxWidth="full"
      onRefresh={refresh}
      refreshing={refreshing}
    >
      {actions.underHeader ? <View style={styles.headerRow}>{actions.underHeader}</View> : null}

      <BoardAnswers controller={controller} handout={handout} />

      {/* The late students wait at the door: their requests are the first block of a running lesson. */}
      {showsJoinRequests(lesson) ? (
        <JoinRequests
          requests={lesson.joinRequests}
          deciding={decidingJoin}
          disabled={controller.waits.lesson.waiting}
          onDecide={(requestId, decision) => controller.decideJoin.mutate({ requestId, decision })}
        />
      ) : null}

      <BoardStanding lesson={lesson} controller={controller} />

      {/* A number removed in a student's sheet can be put back there; once the sheet is closed, here. */}
      {controller.undo && sheetMode && openId === null ? (
        <Notice
          tone="success"
          text={controller.undo.label}
          action={<TextButton label={dict.planner.common.undo} onPress={controller.undoRemoval} testID="lesson-undo-toast-undo" />}
          testID="lesson-undo-toast"
        />
      ) : null}

      {theme.tablet ? (
        <Panels testID="lesson-board-list">
          <Panel
            padded={false}
            edges
            contentStyle={styles.classPanel}
            header={
              clock || leaders ? (
                <View style={styles.panelHead}>
                  {clock ? <LessonClock clock={clock} /> : null}
                  {leaders ? (
                    <Text variant="small" color="textMuted" testID="lesson-board-leaders">
                      {keepNames(leaders, leaderNames)}
                    </Text>
                  ) : null}
                </View>
              ) : undefined
            }
            footer={actions.underClass ?? undefined}
          >
            {nobody ? (
              <Text variant="small" color="textMuted" style={styles.nobodyInPanel} testID="lesson-board-nobody">
                {dict.schedule.board.noParticipants}
              </Text>
            ) : (
              rows
            )}
          </Panel>
          {/* Equal panels: the student's numbers, statement, photos and result buttons need the width. */}
          <Panel
            header={
              panelParticipant ? (
                <Text variant="sectionTitle" accessibilityRole="header" numberOfLines={2}>
                  {panelParticipant.studentName}
                </Text>
              ) : undefined
            }
            footer={panelParticipant ? resultBarOf(panelParticipant) : undefined}
          >
            {panelParticipant ? detailOf(panelParticipant) : null}
          </Panel>
        </Panels>
      ) : (
        <>
          <View style={styles.section}>
            {clock ? <LessonClock clock={clock} /> : null}
            {nobody ? (
              // An open lesson nobody has signed up for yet.
              <Card testID="lesson-board-nobody">
                <Text variant="small" color="textMuted">
                  {dict.schedule.board.noParticipants}
                </Text>
              </Card>
            ) : single && participants[0] ? (
              // A lesson for one student: no list to pick from, the numbers are right on the page.
              <View onStartShouldSetResponderCapture={() => noteInlineWork(participants[0]?.id ?? null)}>
                <Card style={styles.singleCard}>
                  <Text variant="sectionTitle" accessibilityRole="header">
                    {participants[0].studentName}
                  </Text>
                  {detailOf(participants[0], { results: resultBarOf(participants[0]) })}
                </Card>
              </View>
            ) : (
              <ListCard accessibilityLabel={dict.planner.homeworkPlans.createForm.studentsLabel} testID="lesson-board-list">
                {rows}
              </ListCard>
            )}
          </View>
          {actions.underClass}
        </>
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
          footer={sheetParticipant ? resultBarOf(sheetParticipant) : undefined}
          testID="lesson-participant-sheet"
        >
          {sheetParticipant ? detailOf(sheetParticipant, { top: sheetTop }) : null}
        </BottomSheet>
      ) : null}

      {review ? (
        <SubmissionReviewSheet
          visible={reviewFor !== null && reviewedItem !== undefined}
          item={review.item}
          studentName={review.participant.studentName}
          results={resultBarOf(review.participant, review.item)}
          error={controller.itemErrors[review.item.id]}
          announceError={sheetMode}
          onOpenPhoto={(index) => openPhotos(review.item, index)}
          onClose={() => setReviewFor(null)}
          onClosed={reopenSheet}
        />
      ) : null}

      <ActionSheet visible={menuOpen} title={t.manage.more} actions={menuActions} onClose={() => setMenuOpen(false)} testID="lesson-board-actions" />

      <MoveSheet
        visible={moveOpen}
        currentStartsAt={lesson.startsAt}
        pending={controller.schedule.isPending}
        disabled={controller.waits.lesson.waiting}
        onClose={() => setMoveOpen(false)}
        // A refusal (the lesson has begun, the time is over) is told on the board, which the sheet would cover.
        onSubmit={(iso) => controller.schedule.mutate(iso, { onSettled: () => setMoveOpen(false) })}
      />

      <ManualAddSheet
        visible={addParticipant !== null}
        existingIds={addExistingIds}
        mainCount={addParticipant ? addParticipant.items.filter((item) => !item.isExtra).length : 0}
        extraCount={addParticipant ? addParticipant.items.filter((item) => item.isExtra).length : 0}
        inHomeworkUntil={addParticipant?.inHomeworkUntil ?? NO_HOMEWORK}
        onClose={() => setAddFor(null)}
        onClosed={reopenSheet}
        onAdd={(homeworkNumberIds, toExtra) => {
          if (addParticipant) controller.addNumbers(addParticipant, homeworkNumberIds, toExtra);
        }}
      />

      {aiParticipant ? (
        <AiPickSheet
          visible={aiFor !== null}
          hasItems={aiParticipant.items.length > 0}
          target={lesson.isOpen ? 'open' : 'solo'}
          studentName={aiParticipant.studentName}
          onClose={() => setAiFor(null)}
          onClosed={reopenSheet}
          onSubmit={(params) => controller.regenerate(aiParticipant.id, params)}
        />
      ) : null}

      {lesson.leaderControl ? (
        <LeadersSheet
          visible={leadersOpen}
          control={lesson.leaderControl}
          saving={controller.leaders.isPending}
          error={controller.leaders.isError ? errorText(controller.leaders.error, dict.schedule.board.leaderFailed) : null}
          onClose={() => setLeadersOpen(false)}
          onSave={(teacherIds) => controller.leaders.mutate(teacherIds)}
        />
      ) : null}

      <ProgressHistorySheet
        visible={historyFor !== null}
        studentId={historyFor?.studentId ?? ''}
        homeworkNumberId={historyFor?.homeworkNumberId ?? ''}
        currentLessonId={lesson.id}
        onClose={() => {
          setHistoryFor(null);
          // The history sheet reports no "closed": the student's sheet returns once its exit has played.
          if (returnTo) {
            if (returnTimer.current) clearTimeout(returnTimer.current);
            returnTimer.current = setTimeout(reopenSheet, theme.motion.duration.sheetOut + REOPEN_MARGIN_MS);
          }
        }}
      />

      <FinishDialog
        visible={confirming === 'finish' && (stateAction === 'finish' || controller.finish.isPending)}
        lesson={{ ...lesson, participants }}
        now={now}
        pending={controller.finish.isPending}
        onConfirm={() => controller.finish.mutate(undefined, { onSettled: () => setConfirming(null) })}
        onCancel={() => setConfirming(null)}
      />

      <Dialog
        visible={confirming === 'leave'}
        title={t.manage.leaveTitle}
        description={t.manage.leaveDescription}
        confirmLabel={t.manage.leave}
        pendingLabel={confirm.pending}
        cancelLabel={confirm.cancel}
        pending={controller.leave.isPending}
        // Stepping down destroys nothing: the lesson stays with the others (98 R28).
        tone="neutral"
        onConfirm={() => controller.leave.mutate(undefined, { onSettled: () => setConfirming(null) })}
        onCancel={() => setConfirming(null)}
        testID="lesson-leave-dialog"
      />

      <Dialog
        visible={confirming === 'delete'}
        title={t.deleteTitle}
        description={t.deleteDescription}
        confirmLabel={confirm.confirm}
        pendingLabel={confirm.pending}
        cancelLabel={confirm.cancel}
        pending={controller.remove.isPending}
        onConfirm={() => controller.remove.mutate(undefined, { onSettled: () => setConfirming(null) })}
        onCancel={() => setConfirming(null)}
        testID="lesson-delete-dialog"
      />
    </Screen>
  );

  /** A touch anywhere in the inline card, never taken from what is under it. */
  function noteInlineWork(participantId: string | null): false {
    if (participantId !== workedInline) setWorkedInline(participantId);
    return false;
  }
}

function sameReview(left: { participant: LessonBoardParticipant; item: LessonBoardItem }, right: { participant: LessonBoardParticipant; item: LessonBoardItem }): boolean {
  return left.item === right.item && left.participant.id === right.participant.id;
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space.sm },
  singleCard: { gap: t.space.md },
  panelHead: { gap: t.space.sm },
  headerRow: { alignSelf: 'flex-start' },
  // A gap between the head and the soft fill of the selected first row.
  classPanel: { gap: 0, paddingTop: t.space.md, paddingBottom: t.space.sm },
  nobodyInPanel: { paddingHorizontal: t.space.card, paddingVertical: t.space.md },
}));
