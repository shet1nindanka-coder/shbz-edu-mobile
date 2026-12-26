import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorText } from '@/api';
import type { LessonBoardItem, LessonBoardModel, LessonBoardParticipant } from '@/api/types';
import { ActionSheet, MoreButton, type SheetAction } from '@/components/action-sheet';
import { FileViewerModal, type ViewerFile } from '@/components/files';
import { lastPlanRequest, useHandout, useResultNames } from '@/components/lessons';
import { ProgressHistorySheet } from '@/components/progress-history';
import { RetryWaitLine, useWaitText } from '@/components/retry-wait';
import { formatClockTime } from '@/domain/dates';
import { keepNames, keepTogether } from '@/domain/keep-together';
import { topicOfSet } from '@/domain/topic-of-set';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint, useCurrentUser } from '@/providers';
import { DetailAppBar } from '@/screens/shell';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import {
  BottomSheet,
  Card,
  EmptyState,
  ListCard,
  Notice,
  Panel,
  Panels,
  Screen,
  Text,
  useNavigationFocused,
} from '@/ui';

import { DraftItemSkeleton } from '../drafts/draft-item-skeleton';
import { givenHomework } from '../drafts/drafts-logic';
import { useLessonHomework } from '../drafts/lesson-homework';
import { useClosedPlanAnswers } from '../shared/edit-answer';
import { menuLessonOfBoard, withBoardRows } from '../shared/lesson-menu';
import { neighbourOf, shownNumber, type NumberPick } from '../shared/number-pick';
import { planStateOf } from '../shared/plan-state';
import { RemovedNotice } from '../shared/removed-notice';
import { toldLine } from '../shared/told';
import { useLatched } from '../shared/use-latched';
import { useLessonMenu } from '../shared/use-lesson-menu';
import { AiPickSheet } from './ai-pick-sheet';
import { AttendanceChip } from './attendance-chip';
import { AttendanceSheet } from './attendance-sheet';
import { BoardItemCard } from './board-item-card';
import {
  boardChoice,
  boardSignal,
  canAddToParticipant,
  canAiPick,
  canMove,
  classOverviewOf,
  classTopic,
  homeworkTooEarly,
  leadersLine,
  lessonStateAction,
  needsTeacherNow,
  nextToMark,
  presenceLine,
  seatsLine,
  showsAttendance,
  showsJoinRequests,
  showsResultToggle,
  spentByItem,
  splitParts,
  withAttendance,
  type BoardSignal,
} from './board-logic';
import { BoardAnswers, BoardStanding } from './board-notices';
import { FinishDialog } from './finish-dialog';
import { ItemResultBar } from './item-result-bar';
import { JoinRequests } from './join-requests';
import { LeadersSheet } from './leaders-sheet';
import { LessonClock } from './lesson-clock';
import { LessonHomeworkRows } from './lesson-homework-rows';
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
import { useSteadyBody } from './use-steady-body';
import type { LessonBoardController } from './use-lesson-board';

export type LessonBoardViewProps = {
  lesson: LessonBoardModel;
  controller: LessonBoardController;
  /** Where «back» leads (`useBackTitle`): asked by the screen when it opens, not by the board that appears after the data. */
  backTitle: string;
};

/** After a sheet this screen does not own has been told to close: its exit animation plus a margin. */
const REOPEN_MARGIN_MS = 140;

// Stable empties: the add sheet memoises its topics on these.
const NO_IDS: readonly string[] = [];
const NO_HOMEWORK: Readonly<Record<string, string>> = {};
const NO_FILES: ViewerFile[] = [];

/** A solution photo open over a sheet: which sheet it lies on — the student's or «Решение и ответ» — and what it shows. */
type SheetPhotos = { over: 'student' | 'review'; files: ViewerFile[]; index: number; title: string };

/** The signals repeated in the student's sheet and panel (the site's header chip); the others are plain in the sheet itself. */
const isPersonal = (signal: BoardSignal): boolean => signal?.kind === 'idleAlert' || signal?.kind === 'idleWarn' || signal?.kind === 'awaiting';

/**
 * The lesson board (docs/design/glass-over-paper.md §7 «The class on the lesson board»; 95-sync-lessons §2.3, §2.4;
 * owner 22 – 23.12.2026): in the header «Доска» and «Видеозвонок»; then the requests of late students; then one phrase
 * about the time with its bar and the class — a row per student with his own topic, the scale of his numbers and one
 * signal when the teacher is needed; under it the one action of the moment. A row opens the student's numbers with the
 * result buttons: a sheet on a phone, the panel next to the class on a tablet; a lesson for one student shows them right
 * on the page, and on a tablet his numbers take the left panel and the picked one the right — a class of one row left half of
 * the screen empty (§1.7). Everything rare is in «⋯». The board explains nothing in sentences (§1a).
 */
export function LessonBoardView({ lesson, controller, backTitle }: LessonBoardViewProps) {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const viewer = useCurrentUser();
  const t = dict.planner.lessonBoard;
  const { board, now, notice } = controller;
  const insets = useSafeAreaInsets();
  const handout = useHandout();
  const signals = useBoardSignals();
  const namesOf = useResultNames();
  const closedAnswers = useClosedPlanAnswers(lesson.id);
  const whenOf = useLessonWhen(now);
  const waitText = useWaitText();

  const [menuOpen, setMenuOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  // The student whose numbers are shown: in the sheet of a phone (`openId`), in the panel of a tablet
  // (`panelId`). Two states, so a window that becomes narrow does not pop a sheet up by itself.
  const [openId, setOpenId] = useState<string | null>(null);
  const [panelId, setPanelId] = useState<string | null>(null);
  // The number picked in each student's grid; without a pick the board chooses (`boardChoice`).
  const [picks, setPicks] = useState<Record<string, NumberPick>>({});
  const pick = (participantId: string, id: string, otherwise: string | null = null) => setPicks((current) => ({ ...current, [participantId]: { id, otherwise } }));
  /** The number that is being added: its tile is brought into sight once it is there. */
  const [revealed, setRevealed] = useState<string | null>(null);
  /** «Показать ответ»: once for all the numbers, until it is folded or the page is left. */
  const [answersShown, setAnswersShown] = useState(false);
  /** `inSheet` — asked for in the student's sheet and shown over it; else over the page, and it stays there when the page gets a class. */
  const [attendanceFor, setAttendanceFor] = useState<{ participantId: string; inSheet: boolean } | null>(null);
  /** The student who has just been let in, until he is on the board. */
  const [admitted, setAdmitted] = useState<string | null>(null);
  const [addFor, setAddFor] = useState<string | null>(null);
  const [aiFor, setAiFor] = useState<string | null>(null);
  const [leadersOpen, setLeadersOpen] = useState(false);
  const [historyFor, setHistoryFor] = useState<{ studentId: string; homeworkNumberId: string } | null>(null);
  const [reviewFor, setReviewFor] = useState<{ participantId: string; itemId: string } | null>(null);
  const [photos, setPhotos] = useState<SheetPhotos | null>(null);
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
  const steady = useSteadyBody();

  const { refreshing, refresh } = usePullRefresh([board]);

  // The rows every list has for a lesson (99 §6.3); here the answer also leads away from a board that is gone.
  const menu = useLessonMenu({
    now,
    handout,
    leave: { run: (_lesson, done) => controller.leave.mutate(undefined, { onSettled: done }), pending: controller.leave.isPending, wait: controller.waits.lesson },
    remove: { run: (_lesson, done) => controller.remove.mutate(undefined, { onSettled: done }), pending: controller.remove.isPending, wait: controller.waits.lesson },
  });

  // The answer to an action is shown at the top of the board; the row that caused it may be far below. After a question the
  // page moves once it has left.
  const scrollRef = useRef<ScrollViewInstance>(null);
  const sheetScrollRef = useRef<ScrollViewInstance>(null);
  const panelScrollRef = useRef<ScrollViewInstance>(null);
  const handoutFailure = handout.failure;
  const { asking } = menu;
  useEffect(() => {
    if ((notice || handoutFailure) && !asking) scrollRef.current?.scrollTo({ y: 0, animated: true });
  }, [notice, handoutFailure, asking]);

  // A fresh mark of attendance counts at once: the row of a student marked «был» stops calling for him.
  const participants = lesson.participants.map((participant) => withAttendance(participant, controller.attendanceOf(participant)));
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
      if (addFor || aiFor || historyFor || reviewFor || attendanceFor || menuOpen || moveOpen || finishing || menu.asking) setReturnTo(workedInline);
      else setOpenId(workedInline);
    }
  }

  // He asked, the teacher answered, his numbers are the next step: on a tablet the panel turns to him. On a phone nothing opens by itself.
  const newcomer = admitted === null ? undefined : participants.find((participant) => participant.studentId === admitted);
  if (newcomer) {
    setAdmitted(null);
    if (theme.tablet) setPanelId(newcomer.id);
  }

  // The sheet keeps its student while it slides away: its content must not collapse mid-animation.
  const sheetParticipant = useLatched(openId === null ? null : (byId.get(openId) ?? null));
  // The AI pick sheet keeps its student while it slides away, for the same reason.
  const aiParticipant = useLatched(aiFor === null ? null : (byId.get(aiFor) ?? null));
  const attendanceParticipant = useLatched(attendanceFor === null ? null : (byId.get(attendanceFor.participantId) ?? null));
  const attendanceInSheet = useLatched(attendanceFor)?.inSheet ?? false;
  const reviewed = reviewFor ? byId.get(reviewFor.participantId) : undefined;
  const reviewedItem = reviewed?.items.find((item) => item.id === reviewFor?.itemId);
  const review = useLatched(reviewed && reviewedItem ? { participant: reviewed, item: reviewedItem } : null, sameReview);

  // Kept while the sheet slides away: «Дальше» must not turn into «Готово» under the eye.
  const nextReview = useLatched(reviewed && reviewedItem ? { item: nextToMark(reviewed.items, reviewedItem.id) } : null, sameNext)?.item ?? null;
  /** «Решение и ответ» goes on to another number; the student's sheet comes back on the last one looked at. */
  const reviewNumber = (participantId: string, item: LessonBoardItem) => {
    setPhotos(null);
    pick(participantId, item.homeworkNumberId);
    setReviewFor({ participantId, itemId: item.id });
  };

  // ───────────────────────────── the class ─────────────────────────────

  const overview = classOverviewOf(participants, lesson, now);
  const clock = useLessonClock(lesson, overview, now);
  const rowsById = new Map(
    overview.rows.map((row) => {
      const participant = byId.get(row.id)!;
      const planState = planStateOf(participant, now, lastPlanRequest(participant));
      const signal = boardSignal(participant, planState, lesson, now);
      return [row.id, { row, planState, signal, view: signals.rowView(row, signal, lesson) }] as const;
    }),
  );
  const { order, hold } = useHeldRows(
    overview.rows.map((row) => row.id),
    openId !== null,
  );

  const currentOf = (participant: LessonBoardParticipant) => shownNumber(participant.items, picks[participant.id], boardChoice);

  // Tablet: the tapped student, else the first one who needs the teacher, else the first of the class.
  const firstId = order.find((id) => needsTeacherNow(rowsById.get(id)?.signal ?? null)) ?? order[0];
  const panelParticipant = theme.tablet ? (byId.get(panelId ?? '') ?? byId.get(firstId ?? '') ?? null) : null;
  // The board's own choices are pinned as soon as they are shown: the next re-read (a check that ended, a
  // result that was marked) must not move the panel to another student, or the card to another number,
  // under the teacher's hands.
  if (panelParticipant && panelParticipant.id !== panelId) setPanelId(panelParticipant.id);
  const pinned = panelParticipant ?? (single && !theme.tablet ? (participants[0] ?? null) : null);
  if (pinned) {
    const picked = picks[pinned.id];
    const shown = currentOf(pinned)?.homeworkNumberId;
    if (shown !== undefined && shown !== picked?.id && shown !== picked?.otherwise) pick(pinned.id, shown);
  }
  /** A tap on a student's row. The sheet opens on the number that needs the teacher now. */
  const showParticipant = (participant: LessonBoardParticipant) => {
    hold();
    setRevealed(null);
    if (theme.tablet) {
      setPanelId(participant.id);
      return;
    }
    const auto = boardChoice(participant.items);
    if (auto) pick(participant.id, auto.homeworkNumberId);
    setOpenId(participant.id);
  };

  /** The bin: the next number stands in the place of the one that leaves, and that one again when it is put back. */
  const removeNumber = (participant: LessonBoardParticipant, item: LessonBoardItem) => {
    const { main, extra } = splitParts(participant.items);
    pick(participant.id, item.homeworkNumberId, neighbourOf([...main, ...extra].map((entry) => entry.homeworkNumberId), item.homeworkNumberId));
    controller.removeItem(participant, item);
  };
  const undoRemoval = () => {
    const undone = controller.undo;
    const participant = byId.get(undone?.participantId ?? '');
    if (undone && participant) pick(participant.id, undone.homeworkNumberId, currentOf(participant)?.homeworkNumberId ?? null);
    controller.undoRemoval();
  };
  /** «Добавить номер»: the first of the added is the picked one as soon as it is in the set — the answer to the press. */
  const addNumbers = (participant: LessonBoardParticipant, homeworkNumberIds: readonly string[], toExtra: boolean) => {
    const [first] = homeworkNumberIds;
    if (first === undefined) return;
    pick(participant.id, first, currentOf(participant)?.homeworkNumberId ?? null);
    setRevealed(first);
    controller.addNumbers(participant, homeworkNumberIds, toExtra);
  };

  /**
   * From a sheet the photo opens in a window over it: a page would take the focus of the board, its sheets would close, and
   * the teacher would come back to a class instead of the number he was checking. From the page it is a page of its own — the
   * board stays under it as it was, and the window of a running call stays in sight.
   */
  const openPhotos = (item: LessonBoardItem, index: number, over: SheetPhotos['over'] | null) => {
    const files = (item.submission?.photoFileIds ?? []).map((fileId, position) => ({
      id: fileId,
      originalName: `${format(t.photo, { n: position + 1 })}.jpg`,
      mimeType: 'image/jpeg',
    }));
    const title = format(dict.planner.common.numberSign, { n: item.number });
    if (over) setPhotos({ over, files, index, title });
    else navigation.openFiles(files, { initialIndex: index, title });
  };
  const photosOver = (over: SheetPhotos['over']) => (
    <FileViewerModal
      visible={photos?.over === over}
      files={photos?.files ?? NO_FILES}
      initialIndex={photos?.index}
      title={photos?.title}
      onClose={() => setPhotos(null)}
      testID={`lesson-photos-${over}`}
    />
  );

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

  const removedNotice = controller.undo ? (
    <RemovedNotice text={controller.undo.label} onUndo={undoRemoval} testID="lesson-undo-toast" undoTestID="lesson-undo-toast-undo" />
  ) : null;

  /** The card of the picked number, with «№ 12 убран из набора» under its bin; of an emptied set only that. */
  const cardOf = (participant: LessonBoardParticipant) => {
    const current = currentOf(participant);
    const removed = controller.undo?.participantId === participant.id ? removedNotice : null;
    if (!current) return removed;
    return (
      <BoardItemCard
        // Another number must not carry this one's announcements.
        key={current.id}
        item={current}
        busy={controller.busy[participant.id] !== undefined || controller.waits.items.waiting}
        error={controller.itemErrors[current.id]}
        spentMinutes={spentByItem(participant, lesson.startsAt)[current.id]}
        now={now}
        live={lesson.status === 'ACTIVE'}
        answerShown={answersShown}
        onToggleAnswer={() => setAnswersShown((shown) => !shown)}
        removed={removed}
        onRemove={() => removeNumber(participant, current)}
        onHistory={() => leaveSheetFor(() => setHistoryFor({ studentId: participant.studentId, homeworkNumberId: current.homeworkNumberId }))}
        onOpenPhoto={(index) => openPhotos(current, index, sheetMode ? 'student' : null)}
        onReview={() => leaveSheetFor(() => setReviewFor({ participantId: participant.id, itemId: current.id }))}
      />
    );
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

  const detailOf = (participant: LessonBoardParticipant, slots: { top?: ReactNode; results?: ReactNode; split?: boolean } = {}) => {
    const view = rowsById.get(participant.id);
    if (!view) return null;
    // About him and not about his plan: a failed plan has its own notice in the sheet and must not hide «не в классе 12 мин».
    const signal = lesson.status === 'ACTIVE' && isPersonal(view.row.signal) ? signals.signalView(view.row.signal, view.row) : null;
    return (
      <ParticipantDetail
        participant={participant}
        current={currentOf(participant)}
        lessonStatus={lesson.status}
        planState={view.planState}
        names={namesOf(participant.studentName)}
        presence={signals.presenceText(presenceLine(participant, lesson.status, signal !== null))}
        signal={signal}
        aiAvailable={lesson.aiAvailable}
        busy={controller.busy[participant.id]}
        planBlocked={controller.waits.plan.waiting}
        itemsBlocked={controller.waits.items.waiting}
        answerClosed={closedAnswers.isClosed(participant)}
        onCloseAnswer={() => closedAnswers.close(participant)}
        top={slots.top}
        card={slots.split ? undefined : cardOf(participant)}
        split={slots.split}
        results={slots.results}
        attendance={
          showsAttendance(lesson) ? (
            <AttendanceChip
              value={participant.attendance}
              studentName={participant.studentName}
              disabled={controller.attendance.isPending}
              onPress={() => {
                if (single && !theme.tablet) noteInlineWork(participant.id);
                setAttendanceFor({ participantId: participant.id, inSheet: sheetMode });
              }}
              testID={`lesson-attendance-${participant.id}`}
            />
          ) : undefined
        }
        reveal={reveal}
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
        onSelect={(item) => {
          setRevealed(null);
          pick(participant.id, item.homeworkNumberId);
        }}
        onRetry={() => controller.regenerate(participant.id)}
        onAdd={() => leaveSheetFor(() => setAddFor(participant.id))}
      />
    );
  };

  // Over the window it was asked for from: iOS presents a sheet only from the one on top.
  const attendanceSheet = attendanceParticipant ? (
    <AttendanceSheet
      visible={attendanceFor !== null}
      studentName={attendanceParticipant.studentName}
      value={attendanceParticipant.attendance}
      onChange={(value) => {
        hold();
        controller.attendance.mutate({ participantId: attendanceParticipant.id, value, previous: attendanceParticipant.attendance });
      }}
      onClose={() => setAttendanceFor(null)}
      // From the page: a second student has come meanwhile, and the card it was asked for in is a sheet now.
      onClosed={attendanceInSheet ? undefined : reopenSheet}
    />
  ) : null;

  const resultBarOf = (participant: LessonBoardParticipant, item: LessonBoardItem | null = currentOf(participant), { pinned = true, meaning = true } = {}) => {
    // Before the start a result cannot be set; one set earlier can still be cleared (93-sync-lessons §2.7.2).
    if (!item || !showsResultToggle(lesson, item)) return undefined;
    const resultWait = controller.waits.result.seconds;
    return (
      <ItemResultBar
        item={item}
        names={namesOf(participant.studentName)}
        participantId={participant.id}
        pinned={pinned}
        meaning={meaning}
        silent={reviewFor !== null}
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
          pick(participant.id, item.homeworkNumberId);
          // Nor does the class: a mark changes who comes first, and the rows wait for the finger to leave.
          hold();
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

  const menuLesson = menuLessonOfBoard(lesson, viewer.id);
  const stateAction = lessonStateAction(lesson, now);
  // Before the lesson there are no results to give homework from, and nothing is asked for.
  const homework = useLessonHomework(lesson.status === 'PLANNED' ? null : lesson.id);
  const actions = useLessonBoardActions(lesson, controller, {
    handout,
    openHandout: () => menu.openHandout(menuLesson),
    onFinish: () => setFinishing(true),
    homeworkGiven: homework.some((plan) => givenHomework(plan).issued.length > 0),
  });

  // «⋯» is the one lesson menu with the board's own rows in it. What the lesson's own button already does is not repeated.
  const lessonWait = controller.waits.lesson.waiting ? { disabled: true, reason: waitText.retryIn(controller.waits.lesson.seconds) } : {};
  const ownRows: SheetAction[] = [
    ...(stateAction === 'homework'
      ? []
      : [
          {
            key: 'homework',
            label: t.issueHomework,
            icon: 'send' as const,
            ...(homeworkTooEarly(lesson, now) ? { disabled: true, disabledLabel: m.planner.lessonBoard.homeworkLater } : {}),
            onPress: () => navigation.open({ screen: 'planner.draftNew', lessonId: lesson.id }),
          },
        ]),
    ...(canMove(lesson)
      ? [{ key: 'move', label: t.move, icon: 'calendar' as const, ...lessonWait, onPress: () => setMoveOpen(true) }]
      : []),
    ...(lesson.leaderControl
      ? [{ key: 'leaders', label: dict.schedule.board.leaderLabel, icon: 'users' as const, onPress: () => setLeadersOpen(true) }]
      : []),
  ];
  const menuActions = withBoardRows<SheetAction>(menu.actionsOf(menuLesson), ownRows, stateAction === 'handout');

  const sheetResults = sheetMode && sheetParticipant ? resultBarOf(sheetParticipant) : undefined;
  const addParticipant = byId.get(addFor ?? '') ?? null;
  const addName = useLatched(addParticipant?.studentName ?? null);
  const addExistingIds = addParticipant ? addParticipant.items.map((item) => item.homeworkNumberId) : NO_IDS;
  const decidingJoin = controller.decideJoin.isPending && controller.decideJoin.variables ? controller.decideJoin.variables : null;
  // «Ведут: Анна Петрова, вы» — the header's caption on a phone, the class panel's meta on a tablet.
  const leaders = leadersLine(lesson.leaders, viewer.id, dict.planner.lessonDetail);
  // Before the lesson there is no line above the class: the places of an open one stand with its time.
  const seats = lesson.status === 'PLANNED' ? seatsLine(lesson, dict.schedule.card) : null;
  const leaderNames = lesson.leaders.map((leader) => leader.name);
  // «Кирилл Зайцев получит уведомление»; of several their number: their names are the class under the sheet.
  const names = participants.map((participant) => participant.studentName);
  const toldText = toldLine({ names, count: names.length }, m.planner.told, locale, 1);
  const told = toldText === null ? null : keepNames(toldText, names);
  const subtitle = [
    whenOf(lesson),
    seats ? keepTogether(seats.charAt(0).toLocaleLowerCase(locale) + seats.slice(1)) : null,
    theme.tablet || !leaders ? null : keepNames(leaders, leaderNames),
  ]
    .filter(Boolean)
    .join(' · ');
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

  const homeworkRows = homework.length > 0 ? <LessonHomeworkRows plans={homework} flat={theme.tablet} now={now} /> : null;
  const classFooter =
    homeworkRows || actions.underClass ? (
      <View style={styles.classFooter}>
        {homeworkRows}
        {actions.underClass}
      </View>
    ) : undefined;
  const panelHead = (name?: string) =>
    clock || leaders || name ? (
      <View style={styles.panelHead}>
        {clock ? <LessonClock clock={clock} /> : null}
        {leaders ? (
          <Text variant="small" color="textMuted" testID="lesson-board-leaders">
            {keepNames(leaders, leaderNames)}
          </Text>
        ) : null}
        {name ? (
          <Text variant="sectionTitle" accessibilityRole="header" numberOfLines={2}>
            {name}
          </Text>
        ) : null}
      </View>
    ) : undefined;
  // Before its start students come into an open lesson and leave it by themselves: a teacher looked for «добавить» and «убрать» through
  // the whole app. Said on the page, not in a hint.
  const signsUpByItself = lesson.isOpen && lesson.status === 'PLANNED';
  const nobodyText = signsUpByItself ? m.planner.lessonBoard.openNobody : dict.schedule.board.noParticipants;
  const selfSignUp =
    signsUpByItself && !nobody ? (
      <Text variant="small" color="textMuted" testID="lesson-board-self-sign-up">
        {m.planner.lessonBoard.selfSignUp}
      </Text>
    ) : null;
  const startsBy = lesson.status === 'PLANNED' && lesson.startsAt ? formatClockTime(lesson.startsAt, locale, zone) : null;

  return (
    <Screen
      testID="planner-lesson-board-screen"
      header={
        <DetailAppBar
          // Without its day and time: they stand right under it (98 R7, R27).
          title={lesson.nameNearTime}
          subtitle={subtitle || undefined}
          backTitle={backTitle}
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

      {startsBy ? (
        <Hint>
          <Text variant="small" color="textMuted" testID="lesson-board-starts">
            {keepTogether(format(m.planner.lessonBoard.startsByItself, { time: startsBy }))}
          </Text>
        </Hint>
      ) : null}

      <BoardAnswers controller={controller} handout={handout} />

      {/* The late students wait at the door: their requests are the first block of a running lesson. */}
      {showsJoinRequests(lesson) ? (
        <JoinRequests
          requests={lesson.joinRequests}
          deciding={decidingJoin}
          disabled={controller.waits.lesson.waiting}
          onDecide={(requestId, decision) => {
            if (decision === 'approve') setAdmitted(lesson.joinRequests.find((request) => request.id === requestId)?.studentId ?? null);
            controller.decideJoin.mutate({ requestId, decision }, { onError: () => setAdmitted(null) });
          }}
        />
      ) : null}

      <BoardStanding lesson={lesson} told={told} controller={controller} />

      {theme.tablet ? (
        <Panels testID="lesson-board-list">
          {single && panelParticipant ? (
            // One student: his numbers on the left, the picked one on the right — a class of one row would leave a panel empty.
            <>
              <Panel header={panelHead(panelParticipant.studentName)} footer={classFooter} scrollRef={panelScrollRef}>
                {detailOf(panelParticipant, { split: true })}
                {selfSignUp}
              </Panel>
              <Panel footer={resultBarOf(panelParticipant)}>
                {panelParticipant.items.length > 0 ? null : rowsById.get(panelParticipant.id)?.planState.pending ? (
                  <DraftItemSkeleton testID={`lesson-item-loading-${panelParticipant.id}`} />
                ) : (
                  <EmptyState
                    variant="plain"
                    title={lesson.status === 'FINISHED' ? dict.planner.common.noTasksFinished : dict.planner.common.noTasksYet}
                    testID={`lesson-participant-empty-${panelParticipant.id}`}
                  />
                )}
                {cardOf(panelParticipant)}
              </Panel>
            </>
          ) : (
            <>
              <Panel padded={false} edges contentStyle={styles.classPanel} header={panelHead()} footer={classFooter}>
                {nobody ? (
                  <Text variant="small" color="textMuted" style={styles.nobodyInPanel} testID="lesson-board-nobody">
                    {nobodyText}
                  </Text>
                ) : (
                  rows
                )}
                {selfSignUp ? <View style={styles.selfSignUpInPanel}>{selfSignUp}</View> : null}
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
                scrollRef={panelScrollRef}
              >
                {panelParticipant ? detailOf(panelParticipant) : null}
              </Panel>
            </>
          )}
        </Panels>
      ) : (
        <>
          <View style={styles.section}>
            {clock ? <LessonClock clock={clock} /> : null}
            {nobody ? (
              // An open lesson nobody has signed up for yet.
              <Card testID="lesson-board-nobody">
                <Text variant="small" color="textMuted">
                  {nobodyText}
                </Text>
              </Card>
            ) : single && participants[0] ? (
              // A lesson for one student: no list to pick from, the numbers are right on the page.
              <View onStartShouldSetResponderCapture={() => noteInlineWork(participants[0]?.id ?? null)}>
                <Card style={styles.singleCard}>
                  <Text variant="sectionTitle" accessibilityRole="header">
                    {participants[0].studentName}
                  </Text>
                  {detailOf(participants[0], { results: resultBarOf(participants[0], undefined, { pinned: false }) })}
                </Card>
              </View>
            ) : (
              <ListCard accessibilityLabel={dict.planner.homeworkPlans.createForm.studentsLabel} testID="lesson-board-list">
                {rows}
              </ListCard>
            )}
            {selfSignUp}
          </View>
          {homeworkRows}
          {/* Apart from the class: a tap meant for the last student does not reach «Завершить занятие». */}
          {actions.underClass ? <View style={homeworkRows ? undefined : styles.apart}>{actions.underClass}</View> : null}
          {/* A number removed in a student's sheet can be put back there; once the sheet is closed, here — under everything, so that
              nothing moves when the line comes and goes. */}
          {sheetMode && openId === null ? removedNotice : null}
        </>
      )}

      {sheetMode ? (
        <BottomSheet
          visible={openId !== null}
          onClose={() => setOpenId(null)}
          onClosed={() => {
            setPhotos(null);
            setAttendanceFor(null);
            const next = afterSheet.current;
            afterSheet.current = null;
            next?.();
          }}
          closeLabel={m.common.actions.close}
          title={sheetParticipant?.studentName}
          footer={sheetResults ? <View onLayout={steady.onFooter}>{sheetResults}</View> : undefined}
          scrollRef={sheetScrollRef}
          testID="lesson-participant-sheet"
        >
          {/* One height for every student and every number (`useSteadyBody`). */}
          <View style={{ minHeight: steady.minHeight(sheetResults !== undefined) }}>{sheetParticipant ? detailOf(sheetParticipant, { top: sheetTop }) : null}</View>
          {photosOver('student')}
          {attendanceInSheet ? attendanceSheet : null}
        </BottomSheet>
      ) : null}

      {review ? (
        <SubmissionReviewSheet
          visible={reviewFor !== null && reviewedItem !== undefined}
          item={review.item}
          studentName={review.participant.studentName}
          redo={namesOf(review.participant.studentName).NOT_SOLVED}
          results={resultBarOf(review.participant, review.item, { meaning: false })}
          next={nextReview?.number}
          onNext={() => {
            if (nextReview) reviewNumber(review.participant.id, nextReview);
          }}
          error={controller.itemErrors[review.item.id]}
          announceError={sheetMode}
          onOpenPhoto={(index) => openPhotos(review.item, index, 'review')}
          overlay={photosOver('review')}
          onClose={() => setReviewFor(null)}
          onClosed={() => {
            setPhotos(null);
            reopenSheet();
          }}
        />
      ) : null}

      {attendanceInSheet ? null : attendanceSheet}

      <ActionSheet visible={menuOpen} title={t.manage.more} actions={menuActions} onClose={() => setMenuOpen(false)} testID="lesson-board-actions" />

      <MoveSheet
        visible={moveOpen}
        lessonId={lesson.id}
        durationMinutes={lesson.durationMinutes}
        currentStartsAt={lesson.startsAt}
        told={told}
        student={single && participants[0] ? { id: participants[0].studentId, name: participants[0].studentName } : null}
        pending={controller.schedule.isPending}
        disabled={controller.waits.lesson.waiting}
        onClose={() => setMoveOpen(false)}
        // A refusal (the lesson has begun, the time is over) is told on the board, which the sheet would cover.
        onSubmit={(iso) => controller.schedule.mutate(iso, { onSettled: () => setMoveOpen(false) })}
      />

      <ManualAddSheet
        visible={addParticipant !== null}
        studentName={addName}
        existingIds={addExistingIds}
        mainCount={addParticipant ? addParticipant.items.filter((item) => !item.isExtra).length : 0}
        extraCount={addParticipant ? addParticipant.items.filter((item) => item.isExtra).length : 0}
        inHomeworkUntil={addParticipant?.inHomeworkUntil ?? NO_HOMEWORK}
        topicOf={(bank) => topicOfSet(bank, addExistingIds, lesson.participants.flatMap((participant) => participant.items.map((item) => item.homeworkNumberId)))}
        onClose={() => setAddFor(null)}
        onClosed={reopenSheet}
        onAdd={(homeworkNumberIds, toExtra) => {
          if (addParticipant) addNumbers(addParticipant, homeworkNumberIds, toExtra);
        }}
      />

      {aiParticipant ? (
        <AiPickSheet
          visible={aiFor !== null}
          hasItems={aiParticipant.items.length > 0}
          target={lesson.isOpen ? 'open' : 'solo'}
          studentName={aiParticipant.studentName}
          initialNote={aiParticipant.items.length === 0 ? (classTopic(participants, aiParticipant.id) ?? '') : ''}
          waitSeconds={controller.waits.plan.seconds}
          onClose={() => setAiFor(null)}
          onClosed={reopenSheet}
          onSubmit={(params) => controller.askAi(aiParticipant.id, params)}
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
        visible={finishing && (stateAction === 'finish' || controller.finish.isPending)}
        lesson={{ ...lesson, participants }}
        now={now}
        pending={controller.finish.isPending}
        onConfirm={() => controller.finish.mutate(undefined, { onSettled: () => setFinishing(false) })}
        onCancel={() => setFinishing(false)}
      />

      {menu.questions}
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

function sameNext(left: { item: LessonBoardItem | null }, right: { item: LessonBoardItem | null }): boolean {
  return left.item === right.item;
}

const useStyles = makeStyles((t) => ({
  section: { gap: t.space.sm },
  singleCard: { gap: t.space.md },
  panelHead: { gap: t.space.sm },
  classFooter: { gap: t.space.md },
  apart: { paddingTop: t.space.xl - t.space.block },
  headerRow: { alignSelf: 'flex-start' },
  // A gap between the head and the soft fill of the selected first row.
  classPanel: { gap: 0, paddingTop: t.space.md, paddingBottom: t.space.sm },
  nobodyInPanel: { paddingHorizontal: t.space.card, paddingVertical: t.space.md },
  selfSignUpInPanel: { paddingHorizontal: t.space.card, paddingTop: t.space.sm },
}));
