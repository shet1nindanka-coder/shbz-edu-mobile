import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { failedActionText, isNetworkError } from '@/api';
import type { LessonBoardItem, LessonBoardModel, LessonBoardParticipant } from '@/api/types';
import { ActionSheet, MoreButton, type SheetAction } from '@/components/action-sheet';
import { FileViewerModal, type ViewerFile } from '@/components/files';
import { HandoutToast, useHandout, useResultNames } from '@/components/lessons';
import { LostMarksToast } from '@/components/lost-marks';
import { ProgressHistorySheet } from '@/components/progress-history';
import { RetryWaitLine, useWaitText } from '@/components/retry-wait';
import { UndoToast } from '@/components/undo-toast';
import { formatClockTime, shortDateTime } from '@/domain/dates';
import { keepEnd, keepNames, keepTogether } from '@/domain/keep-together';
import { formatLessonWhen } from '@/domain/lesson-when';
import { capitalized } from '@/domain/text';
import { topicOfSet } from '@/domain/topic-of-set';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { Hint, useCurrentUser } from '@/providers';
import { DetailAppBar } from '@/screens/shell';
import { useForegroundTimeout } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import {
  BottomSheet,
  Card,
  EmptyState,
  FactLine,
  ListCard,
  LoadingState,
  Notice,
  Panel,
  Panels,
  Screen,
  Text,
  useDockInset,
  useNavigationFocused,
} from '@/ui';

import { DraftItemSkeleton } from '../drafts/draft-item-skeleton';
import { givenHomework } from '../drafts/drafts-logic';
import { useLessonHomework } from '../drafts/lesson-homework';
import { useClosedPlanAnswers } from '../shared/edit-answer';
import { menuLessonOfBoard, withBoardRows } from '../shared/lesson-menu';
import { neighbourOf, shownNumber, type NumberPick } from '../shared/number-pick';
import { NOBODY, leftForWindow, openedByHand, openedByItself, sheetClosed, studentInPanel, studentInSheet, windowLeft } from '../shared/open-student';
import { closesQuestion, refusalText } from '../shared/refusal';
import { REMOVED_MS, RemovedNotice } from '../shared/removed-notice';
import { toldLine } from '../shared/told';
import { useCardReveal } from '../shared/use-card-reveal';
import { useLatched } from '../shared/use-latched';
import { useLessonMenu } from '../shared/use-lesson-menu';
import { useWindowExitMs, useWindowGone } from '../shared/use-window-gone';
import { AiPickSheet, type AiPickDraft } from './ai-pick-sheet';
import { AttendanceChip } from './attendance-chip';
import { AttendanceSheet } from './attendance-sheet';
import { BoardItemCard } from './board-item-card';
import {
  awaitsMark,
  boardChoice,
  canAddToParticipant,
  canAiPick,
  canMove,
  classTopic,
  homeworkTooEarly,
  isSolvedBefore,
  joinRequestRows,
  leadersLine,
  lessonStateAction,
  needsTeacherNow,
  nextToMark,
  numberOnPress,
  opensFacts,
  presenceLine,
  seatsLine,
  showsAttendance,
  showsJoinRequests,
  showsResultToggle,
  spentByItem,
  splitParts,
  withArrivals,
  withAttendance,
  type BoardSignal,
} from './board-logic';
import { BoardAnswers, BoardStanding } from './board-notices';
import { useCallMic } from './call-mic-button';
import { FinishDialog } from './finish-dialog';
import { ItemResultBar } from './item-result-bar';
import { JoinRequests } from './join-requests';
import { LeadersSheet } from './leaders-sheet';
import { LessonClock } from './lesson-clock';
import { LessonHomeworkRows } from './lesson-homework-rows';
import { LostMarksNotice } from './lost-marks-notice';
import { ManualAddSheet } from './manual-add-sheet';
import { MoveSheet } from './move-sheet';
import { ParticipantDetail } from './participant-detail';
import { ParticipantRow } from './participant-row';
import { nobodyLine } from './nobody-line';
import { NO_SCHEDULE_PICK } from './schedule-banner';
import { SubmissionReviewSheet } from './submission-review-sheet';
import { useClassRows } from './use-class-rows';
import { useLessonBoardActions } from './use-lesson-board-actions';
import { useLessonClock } from './use-lesson-clock';
import { useLessonWhen } from './use-lesson-when';
import { useMarkNow } from './use-mark-now';
import { useOpenedForSolution } from './use-opened-for-solution';
import { useNoteSeen } from './use-seen-solutions';
import { useSteadyBody } from './use-steady-body';
import type { LessonBoardController } from './use-lesson-board';

export type LessonBoardViewProps = {
  lesson: LessonBoardModel;
  controller: LessonBoardController;
  /** Where «back» leads (`useBackTitle`): asked by the screen when it opens, not by the board that appears after the data. */
  backTitle: string;
  /** Whose numbers the link asks for; not a participant — the page opens as it is. */
  openStudentId?: string;
  /** On which of them; not in his set any more — as a link without a number. */
  openNumberId?: string;
};

/** After the page has slid in: iOS presents a sheet only over a page that stands. */
const ARRIVED_MS = 450;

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
 *
 * The window changes its width while the page is open (a tablet is turned, or split with another app), and `Screen` is another tree then.
 * Every sheet and dialog is a sibling of it: inside, the time picked in «Перенести» was mounted anew, and lost. The student and his number
 * stay through it too (`shared/open-student`).
 */
export function LessonBoardView({ lesson, controller, backTitle, openStudentId, openNumberId }: LessonBoardViewProps) {
  const styles = useStyles();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const viewer = useCurrentUser();
  const t = dict.planner.lessonBoard;
  const { board, now, notice } = controller;
  const insets = useSafeAreaInsets();
  const dockRoom = useDockInset();
  const handout = useHandout();
  const namesOf = useResultNames();
  const closedAnswers = useClosedPlanAnswers(lesson.id);
  const whenOf = useLessonWhen(now);
  const waitText = useWaitText();
  const mic = useCallMic(lesson.id, 'lesson-call-mic');

  const [menuOpen, setMenuOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [schedulePick, setSchedulePick] = useState(NO_SCHEDULE_PICK);
  /** The student whose numbers are shown, in the sheet of a phone and in the panel of a tablet alike. */
  const [openStudent, setOpenStudent] = useState(NOBODY);
  // The number picked in each student's grid; without a pick the board chooses (`boardChoice`).
  const [picks, setPicks] = useState<Record<string, NumberPick>>({});
  const pick = (participantId: string, id: string, otherwise: string | null = null) => setPicks((current) => ({ ...current, [participantId]: { id, otherwise } }));
  /** The number that is being added: its tile is brought into sight once it is there. */
  const [revealed, setRevealed] = useState<string | null>(null);
  /** «Показать ответ»: once for all the numbers, until it is folded or the page is left. */
  const [answersShown, setAnswersShown] = useState(false);
  /** `inSheet` — asked for in the student's sheet and shown over it; else over the page, and it stays there when the page gets a class. */
  const [attendanceFor, setAttendanceFor] = useState<{ participantId: string; inSheet: boolean } | null>(null);
  const [addFor, setAddFor] = useState<string | null>(null);
  const [aiFor, setAiFor] = useState<string | null>(null);
  /** What was typed for the AI and not sent, by student: it waits for him until the page is left. */
  const [aiDrafts, setAiDrafts] = useState<Readonly<Record<string, AiPickDraft | null>>>({});
  const [leadersOpen, setLeadersOpen] = useState(false);
  const [historyFor, setHistoryFor] = useState<{ studentId: string; homeworkNumberId: string } | null>(null);
  const [reviewFor, setReviewFor] = useState<{ participantId: string; itemId: string } | null>(null);
  const [photos, setPhotos] = useState<SheetPhotos | null>(null);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const sheetScrollRef = useRef<ScrollViewInstance>(null);
  const panelScrollRef = useRef<ScrollViewInstance>(null);
  // A lesson of one student has no sheet: his card lies on the page, under the clock and over the dock.
  const alone = lesson.participants.length === 1;
  const onPage = alone && !theme.tablet;
  const cardReveal = useCardReveal({
    scrollRef: theme.tablet ? panelScrollRef : alone ? scrollRef : sheetScrollRef,
    coveredTop: onPage ? insets.top : 0,
    coveredBottom: onPage ? dockRoom : 0,
  });

  // Two modals must never overlap (iOS refuses the second one): what the student's sheet asked for runs
  // when the sheet has left, and the sheet comes back when the next one — "add a problem", the status
  // history, «Решение» — has left in its turn.
  const afterSheet = useRef<(() => void) | null>(null);
  const returnTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitMs = useWindowExitMs();
  const focused = useNavigationFocused();
  const reopen = useRef<() => void>(() => undefined);
  useEffect(() => {
    reopen.current = () => {
      // The number that has just been added is brought into sight with its tile.
      if (openStudent.sheet === 'away' && focused && revealed === null) cardReveal.ask('opening');
      setOpenStudent((current) => windowLeft(current, focused));
    };
  });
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
    leave: {
      run: (_lesson, done) =>
        controller.leave.mutate(undefined, { onSuccess: () => done(), onError: (error) => done(refusalText(error, t.manage.leaveFailed) ?? undefined) }),
      pending: controller.leave.isPending,
      wait: controller.waits.lesson,
    },
    remove: {
      run: (_lesson, done) =>
        controller.remove.mutate(undefined, { onSuccess: () => done(), onError: (error) => done(refusalText(error, dict.planner.lessonDelete.failed) ?? undefined) }),
      pending: controller.remove.isPending,
      wait: controller.waits.lesson,
    },
  });

  // The answer to an action is shown at the top of the board; the row that caused it may be far below. After a question the
  // page moves once it has left.
  const { asking } = menu;
  const reducedMotion = useReducedMotion();
  useEffect(() => {
    if (notice && !asking) scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion });
  }, [notice, asking, reducedMotion]);

  // A fresh mark of attendance counts at once: the row of a student marked «был» stops calling for him.
  const participants = lesson.participants.map((participant) => withAttendance(participant, controller.attendanceOf(participant)));
  const byId = new Map(participants.map((participant) => [participant.id, participant] as const));
  // One student is shown right on the page: no list to pick from, nothing to fold (93-sync-lessons §2.7.4).
  const single = participants.length === 1;
  const nobody = participants.length === 0;
  // A narrow window with a class: rows, and a sheet for the tapped student.
  const sheetMode = !theme.tablet && !single;
  const ids = participants.map((participant) => participant.id);
  // It comes by itself where the window has become narrow, or a second student was let in while the teacher worked in the card of the
  // first one on the page — after a window of the page that is open now, if there is one.
  const windowGone = useWindowGone(menuOpen || moveOpen || finishing || leadersOpen || menu.asking);
  const sheetId = sheetMode ? studentInSheet(openStudent, ids) : null;
  const openId = windowGone ? sheetId : null;
  const { ask: askReveal } = cardReveal;
  useEffect(() => {
    if (openId !== null && revealed === null) askReveal('opening');
    // Only the coming of the sheet: a press asks by itself, before the sheet is there.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetMode, windowGone]);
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

  // One order by name for the whole lesson; who has just been let in stands last while the class is under the eye.
  const [shownIds, setShownIds] = useState(ids);
  const nextIds = !focused || openId !== null ? ids : withArrivals(shownIds, ids);
  if (nextIds.join() !== shownIds.join()) setShownIds(nextIds);
  // The answered requests go when nobody sees it: under the sheet of a student.
  const { settle: settleJoins } = controller.joins;
  useEffect(() => {
    if (openId !== null) settleJoins();
  }, [openId, settleJoins]);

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

  const lostMarks = new Map(controller.lostMarks.map((mark) => [mark.key, mark] as const));
  const { overview, rowsById, isUnseen, signals } = useClassRows(lesson, participants, now, lostMarks);
  const clock = useLessonClock(lesson, overview, now);
  const choose = (items: readonly LessonBoardItem[]) => (items.some(awaitsMark) ? null : items.find(isUnseen)) ?? boardChoice(items);
  const currentOf = (participant: LessonBoardParticipant) => shownNumber(participant.items, picks[participant.id], choose);
  // Whose numbers are open: in the sheet, also while another window of his stands over it; in the panel; right on the page.
  const workedId = sheetMode ? (openStudent.sheet === 'closed' ? null : openStudent.id) : theme.tablet ? openStudent.id : (participants[0]?.id ?? null);
  const worked = workedId === null ? undefined : byId.get(workedId);
  const markNowOf = useMarkNow(worked);
  const isOpenedForSolution = useOpenedForSolution(worked, isUnseen);
  const noteSeen = useNoteSeen(lesson.id, workedId, worked ? currentOf(worked) : null);

  // Whom a link asks for. A tablet has him in its panel from the first frame: for half a second the board's own choice stood there, with
  // four live marks under somebody else's numbers. A phone opens his sheet once the page stands (`follow`).
  const asked = openStudentId === undefined ? undefined : participants.find((participant) => participant.studentId === openStudentId);
  const askedNumber = asked?.items.find((item) => item.homeworkNumberId === openNumberId);
  /** A board kept from before knows nothing of him: until it is read again nobody else is shown in his place. */
  const awaited = openStudentId !== undefined && asked === undefined && board.isFetching;
  const [seenLink, setSeenLink] = useState<string | null>(null);
  const link = theme.tablet && asked ? `${asked.id} ${askedNumber?.homeworkNumberId ?? ''}` : null;
  const arriving = link !== null && link !== seenLink;
  if (link !== seenLink) setSeenLink(link);

  // Tablet: whom the link asks for, else the student looked at last, else the first one who needs the teacher, else the first of the class.
  const firstId = (overview.rows.find((row) => needsTeacherNow(rowsById.get(row.id)?.signal ?? null)) ?? overview.rows[0])?.id;
  const panelId = awaited ? null : arriving ? asked?.id : studentInPanel(openStudent, ids, firstId ?? null);
  const panelParticipant = theme.tablet ? (byId.get(panelId ?? '') ?? null) : null;
  // The board's own choices are pinned as soon as they are shown: the next re-read (a check that ended, a
  // result that was marked) must not move the panel to another student, or the card to another number,
  // under the teacher's hands.
  if (panelParticipant && panelParticipant.id !== openStudent.id) setOpenStudent(openedByItself(panelParticipant.id));
  // The panel of a lying tablet is low: the number and its statement come into sight as in the sheet of a phone.
  const panelShows = single ? null : (panelParticipant?.id ?? null);
  useEffect(() => {
    if (panelShows !== null) askReveal('now');
    // `ask` is another function in every render and does the same.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panelShows]);
  const pinned = panelParticipant ?? (single && !theme.tablet ? (participants[0] ?? null) : null);
  /** The number a press on his row opens him on, or null — the board chooses (`numberOnPress`). */
  const calledOf = (participant: LessonBoardParticipant, left: string | null) =>
    numberOnPress(participant.items, { left, isLost: (item) => lostMarks.has(item.id), isUnseen }) ?? boardChoice(participant.items);
  if (arriving && asked) {
    const called = askedNumber ?? calledOf(asked, null);
    if (called) pick(asked.id, called.homeworkNumberId);
  } else if (pinned) {
    const picked = picks[pinned.id];
    const shown = currentOf(pinned)?.homeworkNumberId;
    if (shown !== undefined && shown !== picked?.id && shown !== picked?.otherwise) pick(pinned.id, shown);
  }
  /** A tap on a student's row: his numbers open on the one the row speaks of, else on the one he was left on (`numberOnPress`). */
  const showParticipant = (participant: LessonBoardParticipant) => {
    setRevealed(null);
    if (controller.undo && controller.undo.participantId !== participant.id) controller.dismissUndo();
    const left = picks[participant.id] ? (currentOf(participant)?.homeworkNumberId ?? null) : null;
    const called = calledOf(participant, left);
    if (called && called.homeworkNumberId !== left) pick(participant.id, called.homeworkNumberId);
    if (!theme.tablet) cardReveal.ask('opening');
    setOpenStudent(openedByHand(participant.id));
  };
  /** Work in the numbers a tablet has opened by itself, or in the card right on the page, is as good as a press on his row. */
  const workWith = (participantId: string) => {
    if (openStudent.id !== participantId || openStudent.sheet === 'closed') setOpenStudent(openedByHand(participantId));
  };

  /** The number a link asks for: whatever waits elsewhere, this one is open, and what the student has handed in to it is read at once. */
  const showNumber = (participant: LessonBoardParticipant, item: LessonBoardItem) => {
    setRevealed(null);
    pick(participant.id, item.homeworkNumberId);
    if (item.submission?.status === 'DONE' || item.submission?.status === 'FAILED') {
      setOpenStudent(leftForWindow(participant.id));
      setReviewFor({ participantId: participant.id, itemId: item.id });
    } else {
      if (!theme.tablet) cardReveal.ask('opening');
      setOpenStudent(openedByHand(participant.id));
    }
  };

  // The link is followed once, when the page stands in front: what needs a window — the sheet of a phone, «Решение и ответ» — opens then.
  // Its params go after that, so that neither «back» nor a new read opens him again.
  const follow = useRef<() => void>(() => undefined);
  useEffect(() => {
    follow.current = () => {
      // On a tablet he is in the panel already; whoever has been pressed meanwhile is not taken from under the finger.
      const gone = theme.tablet && asked !== undefined && (openStudent.id !== asked.id || (askedNumber !== undefined && currentOf(asked) !== askedNumber));
      if (asked && !gone && openId === null) {
        if (askedNumber) showNumber(asked, askedNumber);
        // A press on the row would choose the number anew, now that the first one has been looked at.
        else if (theme.tablet) workWith(asked.id);
        else if (!single) showParticipant(asked);
      }
      navigation.setParams({ studentId: undefined, homeworkNumberId: undefined });
    };
  });
  useEffect(() => {
    if (openStudentId === undefined || !focused || awaited) return;
    const timer = setTimeout(() => follow.current(), ARRIVED_MS);
    return () => clearTimeout(timer);
  }, [openStudentId, focused, awaited]);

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
  const addNumbers = async (participant: LessonBoardParticipant, homeworkNumberIds: readonly string[], toExtra: boolean): Promise<string | null> => {
    const [first] = homeworkNumberIds;
    if (first === undefined) return null;
    pick(participant.id, first, currentOf(participant)?.homeworkNumberId ?? null);
    setRevealed(first);
    const refused = await controller.addNumbers(participant, homeworkNumberIds, toExtra);
    if (refused !== null) setRevealed(null);
    return refused;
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

  /** Opens another window from his numbers: once his sheet has left, at once where there is none. He is under it when it closes. */
  const leaveSheetFor = (participantId: string, action: () => void) => {
    setOpenStudent(leftForWindow(participantId));
    if (openId === null) action();
    else afterSheet.current = action;
  };

  // While his numbers are open the line about the one that has left waits for the next step, however long the phone lies in the pocket. Once
  // the sheet is closed there is no next step to wait for: it stands under the class for a while.
  useForegroundTimeout(controller.undo !== null && sheetMode && workedId === null, REMOVED_MS, controller.dismissUndo);
  const removedNotice = controller.undo ? (
    <RemovedNotice text={controller.undo.label} onUndo={undoRemoval} testID="lesson-undo-toast" undoTestID="lesson-undo-toast-undo" />
  ) : null;

  /**
   * On a phone, once the numbers of that student are closed: a card over the dock. At the foot of the page the line was under the screen of
   * a small phone and half under the dock of any other, and left after its eight seconds unseen. `stays`: at its end the page can be scrolled on
   * by the height of the card, which lay on «Завершить занятие».
   */
  const removedToast =
    controller.undo && sheetMode && openId === null ? (
      <UndoToast key={controller.undo.label} text={controller.undo.label} undoLabel={dict.planner.common.undo} onUndo={undoRemoval} stays testID="lesson-undo-toast" />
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
        markNow={participant.id === workedId ? markNowOf(current.homeworkNumberId) : null}
        busy={controller.busy[participant.id] !== undefined || controller.waits.items.waiting}
        spentMinutes={spentByItem(participant, lesson.startsAt)[current.id]}
        now={now}
        live={lesson.status === 'ACTIVE'}
        solvedBefore={isSolvedBefore(current, lesson.status)}
        unseen={isUnseen(current)}
        solutionFirst={isOpenedForSolution(current.id)}
        answerShown={answersShown}
        onToggleAnswer={() => setAnswersShown((shown) => !shown)}
        removed={removed}
        // One student of a tablet has a panel of his own for the picked number: it stands at its top.
        reveal={theme.tablet && single ? undefined : cardReveal}
        onRemove={() => removeNumber(participant, current)}
        onHistory={() => leaveSheetFor(participant.id, () => setHistoryFor({ studentId: participant.studentId, homeworkNumberId: current.homeworkNumberId }))}
        onOpenPhoto={(index) => openPhotos(current, index, sheetMode ? 'student' : null)}
        photos={!theme.tablet ? 'thumb' : single ? 'page' : 'compact'}
        onReview={() => leaveSheetFor(participant.id, () => setReviewFor({ participantId: participant.id, itemId: current.id }))}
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
    const own = view.signal?.kind === 'awaiting' ? view.signal : view.row.signal;
    const signal = lesson.status === 'ACTIVE' && isPersonal(own) ? signals.signalView(own, view.row) : null;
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
                if (!sheetMode) setOpenStudent(leftForWindow(participant.id));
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
                onPress: () => leaveSheetFor(participant.id, () => setAiFor(participant.id)),
              }
            : undefined
        }
        canAdd={canAddToParticipant(lesson, participant)}
        isUnseen={isUnseen}
        onSelect={(item) => {
          setRevealed(null);
          controller.dismissUndo();
          cardReveal.ask('now');
          workWith(participant.id);
          pick(participant.id, item.homeworkNumberId);
        }}
        onRetry={() => controller.regenerate(participant.id)}
        onAdd={() => leaveSheetFor(participant.id, () => setAddFor(participant.id))}
      />
    );
  };

  // Over the window it was asked for from: iOS presents a sheet only from the one on top.
  const attendanceSheet = attendanceParticipant ? (
    <AttendanceSheet
      visible={attendanceFor !== null}
      studentName={attendanceParticipant.studentName}
      value={attendanceParticipant.attendance}
      onChange={(value) => controller.attendance.mutate({ participantId: attendanceParticipant.id, value, previous: attendanceParticipant.attendance })}
      onClose={() => setAttendanceFor(null)}
      // From the page: a second student has come meanwhile, and the card it was asked for in is a sheet now.
      onClosed={attendanceInSheet ? undefined : reopenSheet}
    />
  ) : null;

  const resultBarOf = (
    participant: LessonBoardParticipant,
    item: LessonBoardItem | null = currentOf(participant),
    { pinned = true, inReview = false }: { pinned?: boolean; inReview?: boolean } = {},
  ) => {
    // Before the start a result cannot be set; one set earlier can still be cleared (93-sync-lessons §2.7.2).
    if (!item || !showsResultToggle(lesson, item)) return undefined;
    const resultWait = controller.waits.result.seconds;
    const lost = lostMarks.get(item.id);
    const saving = controller.savingItemIds.includes(item.id);
    return (
      <ItemResultBar
        item={item}
        names={namesOf(participant.studentName)}
        participantId={participant.id}
        pinned={pinned}
        // «Решение и ответ» says it in its own foot, and speaks for the bar under it.
        meaning={!inReview}
        silent={reviewFor !== null && !inReview}
        lost={lost ? { text: controller.lostText(lost), onRetry: () => controller.retryMarks([lost]) } : null}
        disabled={
          controller.busy[participant.id] !== undefined ||
          controller.waits.items.waiting ||
          resultWait > 0
        }
        saving={saving}
        waitSeconds={resultWait}
        onResult={(result) => {
          // The marked number stays the shown one: without a pick the board would jump to the next number
          // that waits for the teacher, and the mark just made could not be seen or corrected.
          pick(participant.id, item.homeworkNumberId);
          if (!inReview) workWith(participant.id);
          noteSeen(item);
          controller.dismissUndo();
          controller.markResult({ id: participant.id, name: participant.studentName }, item, result);
        }}
      />
    );
  };

  const rows = nextIds.flatMap((id, index) => {
    const participant = byId.get(id);
    const entry = rowsById.get(id);
    if (!entry || !participant) return [];
    return [
      <ParticipantRow
        key={participant.id}
        row={entry.row}
        view={entry.view}
        unseen={entry.unseen}
        lessonStatus={lesson.status}
        planPending={entry.planState.pending}
        selected={panelParticipant?.id === participant.id}
        divider={index < participants.length - 1}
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
    onFinish: () => {
      controller.finish.reset();
      setFinishing(true);
    },
    homeworkGiven: homework.some((plan) => givenHomework(plan).issued.length > 0),
  });

  // «⋯» is the one lesson menu with the board's own rows in it. What the lesson's own button already does is not repeated.
  const openMove = () => {
    controller.schedule.reset();
    setMoveOpen(true);
  };
  const lessonWait = controller.waits.lesson.waiting ? { disabled: true, reason: waitText.retryIn(controller.waits.lesson.seconds) } : {};
  const ownRows: SheetAction[] = [
    // Of a lesson that is over and had nobody it can never be given: no row, not a grey one.
    ...(stateAction === 'homework' || (nobody && lesson.status === 'FINISHED')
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
      ? [{ key: 'move', label: t.move, icon: 'calendar' as const, ...lessonWait, onPress: openMove }]
      : []),
    ...(lesson.leaderControl
      ? [{ key: 'leaders', label: dict.schedule.board.leaderLabel, icon: 'users' as const, onPress: () => setLeadersOpen(true) }]
      : []),
  ];
  const menuActions = withBoardRows<SheetAction>(menu.actionsOf(menuLesson), ownRows, stateAction === 'handout');

  const sheetResults = sheetMode && sheetParticipant ? resultBarOf(sheetParticipant) : undefined;
  const addParticipant = byId.get(addFor ?? '') ?? null;
  const addShown = useLatched(addParticipant);
  const addExistingIds = addParticipant ? addParticipant.items.map((item) => item.homeworkNumberId) : NO_IDS;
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
  // A lost connection: the lesson stands where it stood, and the time that was picked is still in the field.
  const moveError = isNetworkError(controller.schedule.error)
    ? format(m.planner.lessonBoard.notMoved, {
        when: lesson.startsAt ? keepTogether(formatLessonWhen(lesson.startsAt, now, locale, dict.planner.common.days, zone)) : dict.planner.common.noTimeShort,
      })
    : refusalText(controller.schedule.error, t.scheduleFailed);
  // Only the answer was lost: the board that has been read again shows what was asked for.
  if (moveOpen && moveError !== null && lesson.startsAt !== null && Date.parse(lesson.startsAt) === Date.parse(controller.schedule.variables ?? '')) setMoveOpen(false);
  if (finishing && lesson.status === 'FINISHED' && !controller.finish.isPending) setFinishing(false);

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
  /** They are on their way again, or marks are cooling down after a refusal: «Повторить» waits. */
  const resending = controller.savingItemIds.length > 0 || controller.waits.result.waiting;
  const lostNotice =
    theme.tablet && lostMarks.size > 0 ? (
      <LostMarksNotice scope={controller.lostScope} marks={controller.lostMarks} pending={resending} onRetry={controller.retryMarks} testID="lesson-lost-marks" />
    ) : null;
  const classFooter =
    lostNotice || homeworkRows || actions.underClass ? (
      <View style={styles.classFooter}>
        {lostNotice}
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
  const nobodyText = nobodyLine(lesson, { dict, m });
  const selfSignUp =
    signsUpByItself && !nobody ? (
      <Text variant="small" color="textMuted" testID="lesson-board-self-sign-up">
        {keepEnd(m.planner.lessonBoard.selfSignUp)}
      </Text>
    ) : null;
  const startsBy = lesson.status === 'PLANNED' && lesson.startsAt ? formatClockTime(lesson.startsAt, locale, zone) : null;
  const starts = startsBy ? (
    <Hint>
      <Text variant="small" color="textMuted" testID="lesson-board-starts">
        {keepTogether(format(m.planner.lessonBoard.startsByItself, { time: startsBy }))}
      </Text>
    </Hint>
  ) : null;
  // What will open and when, without its day: the header has just named it, and all of it is on that day but around midnight.
  const opens = opensFacts(lesson, now, zone)
    .map(({ kind, at, otherDay }) => format(m.planner.lessonBoard.opens[kind], { time: otherDay ? keepTogether(shortDateTime(at, locale, zone, now)) : formatClockTime(at, locale, zone) }))
    .map((fact, index) => (index === 0 ? capitalized(fact) : fact));

  // The late students wait at the door: the first block of a running lesson, on a tablet at the top of the class.
  const joinRows = joinRequestRows(lesson.joinRequests, controller.joins.answers);
  const joinRequests = showsJoinRequests(lesson, joinRows) ? (
    <JoinRequests
      requests={joinRows}
      answers={controller.joins.answers}
      disabled={controller.waits.lesson.waiting}
      flat={theme.tablet}
      onAnswer={controller.joins.answer}
      onUndo={controller.joins.undo}
    />
  ) : null;

  // One floating card at a time, over the dock and beside the window of a call: nothing on the page moves. The number that can be put back
  // comes first — its card leaves in a few seconds —, then the marks that were not saved.
  // In the sheet of a student they stand at their numbers, and so does the one whose card lies right on the page of a single student.
  const aloneShown = alone && participants[0] ? currentOf(participants[0])?.id : undefined;
  const saidElsewhere = theme.tablet || (sheetMode && openId !== null) || controller.lostMarks.every((mark) => mark.key === aloneShown);
  const floating =
    removedToast ??
    (lostMarks.size === 0 ? (
      <HandoutToast handout={handout} testID="lesson-handout-error" />
    ) : saidElsewhere ? null : (
      <LostMarksToast scope={controller.lostScope} onRetry={controller.retryMarks} pending={resending} testID="lesson-lost-marks" />
    ));

  return (
    <>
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

        {opens.length > 0 ? (
          <View style={styles.ahead}>
            <FactLine facts={opens} tabular accessibilityLabel={opens.join(' · ')} testID="lesson-board-opens" />
            {starts}
          </View>
        ) : (
          starts
        )}

        <BoardAnswers controller={controller} />

        {theme.tablet ? null : joinRequests}

        <BoardStanding lesson={lesson} told={told} controller={controller} pick={schedulePick} onPick={(patch) => setSchedulePick((current) => ({ ...current, ...patch }))} />

        {theme.tablet ? (
          <Panels testID="lesson-board-list">
            {single && panelParticipant ? (
              // One student: his numbers on the left, the picked one on the right — a class of one row would leave a panel empty.
              <>
                <Panel header={panelHead(panelParticipant.studentName)} footer={classFooter} scrollRef={panelScrollRef}>
                  {joinRequests ? <View style={styles.requestsInDetail}>{joinRequests}</View> : null}
                  {detailOf(panelParticipant, { split: true })}
                  {selfSignUp}
                </Panel>
                <Panel footer={resultBarOf(panelParticipant)}>
                  {panelParticipant.items.length > 0 ? null : rowsById.get(panelParticipant.id)?.planState.pending ? (
                    <DraftItemSkeleton testID={`lesson-item-loading-${panelParticipant.id}`} />
                  ) : (
                    <EmptyState
                      variant="plain"
                      title={lesson.status === 'FINISHED' ? dict.planner.common.noTasksFinished : capitalized(m.common.lesson.noNumbers)}
                      testID={`lesson-participant-empty-${panelParticipant.id}`}
                    />
                  )}
                  {cardOf(panelParticipant)}
                </Panel>
              </>
            ) : (
              <>
                <Panel padded={false} edges contentStyle={styles.classPanel} header={panelHead()} footer={classFooter}>
                  {joinRequests ? <View style={styles.requestsInPanel}>{joinRequests}</View> : null}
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
                  {awaited ? <LoadingState variant="cards" count={1} accessibilityLabel={m.common.a11y.loading} testID="lesson-participant-loading" /> : null}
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
          </>
        )}

      </Screen>

      {sheetMode ? (
        <BottomSheet
          visible={openId !== null}
          onClose={() => setOpenStudent(sheetClosed)}
          onClosed={() => {
            setPhotos(null);
            setAttendanceFor(null);
            runAfterSheet();
          }}
          closeLabel={m.common.actions.close}
          title={sheetParticipant?.studentName}
          // In the title row and not among his numbers: on a small phone the sheet opens scrolled to the statement.
          titleAction={mic}
          footer={sheetResults ? <View onLayout={steady.onFooter}>{sheetResults}</View> : undefined}
          scrollRef={sheetScrollRef}
          testID="lesson-participant-sheet"
        >
          {/* One height for every student and every number (`useSteadyBody`). */}
          <View style={{ minHeight: steady.minHeight(sheetResults !== undefined) }}>{sheetParticipant ? detailOf(sheetParticipant, { top: sheetTop }) : null}</View>
          {photosOver('student')}
          {attendanceInSheet ? attendanceSheet : null}
        </BottomSheet>
      ) : (
        // The window became wide with the photo open over his sheet: it stays, over the page.
        photosOver('student')
      )}

      {review ? (
        <SubmissionReviewSheet
          visible={reviewFor !== null && reviewedItem !== undefined}
          item={review.item}
          studentName={review.participant.studentName}
          redo={namesOf(review.participant.studentName).NOT_SOLVED}
          results={resultBarOf(review.participant, review.item, { inReview: true })}
          next={nextReview?.number}
          onNext={() => {
            if (nextReview) reviewNumber(review.participant.id, nextReview);
          }}
          onOpenPhoto={(index) => openPhotos(review.item, index, 'review')}
          mic={mic}
          overlay={photosOver('review')}
          onClose={() => setReviewFor(null)}
          onClosed={() => {
            setPhotos(null);
            reopenSheet();
          }}
        />
      ) : null}

      {sheetMode && attendanceInSheet ? null : attendanceSheet}

      <ActionSheet visible={menuOpen} title={t.manage.more} actions={menuActions} onClose={() => setMenuOpen(false)} testID="lesson-board-actions" />

      <MoveSheet
        visible={moveOpen}
        lessonId={lesson.id}
        durationMinutes={lesson.durationMinutes}
        currentStartsAt={lesson.startsAt}
        told={told}
        student={single && participants[0] ? { id: participants[0].studentId, name: participants[0].studentName } : null}
        pending={controller.schedule.isPending}
        error={moveError}
        waitSeconds={controller.waits.lesson.seconds}
        onClose={() => setMoveOpen(false)}
        onSubmit={(iso) => controller.schedule.mutate(iso, closesQuestion(() => setMoveOpen(false)))}
      />

      <ManualAddSheet
        visible={addParticipant !== null}
        studentId={addShown?.studentId ?? null}
        studentName={addShown?.studentName ?? null}
        existingIds={addExistingIds}
        mainCount={addParticipant ? addParticipant.items.filter((item) => !item.isExtra).length : 0}
        extraCount={addParticipant ? addParticipant.items.filter((item) => item.isExtra).length : 0}
        inHomeworkUntil={addShown?.inHomeworkUntil ?? NO_HOMEWORK}
        topicOf={(bank) => topicOfSet(bank, addExistingIds, lesson.participants.flatMap((participant) => participant.items.map((item) => item.homeworkNumberId)))}
        waitSeconds={controller.waits.items.seconds}
        onClose={() => setAddFor(null)}
        onClosed={reopenSheet}
        onAdd={(homeworkNumberIds, toExtra) => (addParticipant ? addNumbers(addParticipant, homeworkNumberIds, toExtra) : Promise.resolve(null))}
      />

      {aiParticipant ? (
        <AiPickSheet
          visible={aiFor !== null}
          hasItems={aiParticipant.items.length > 0}
          target={lesson.isOpen ? 'open' : 'solo'}
          byNoteOnly={aiParticipant.aiByNoteOnly}
          studentName={aiParticipant.studentName}
          initialNote={aiParticipant.items.length === 0 ? (classTopic(participants, aiParticipant.id) ?? '') : ''}
          waitSeconds={controller.waits.plan.seconds}
          draft={aiDrafts[aiParticipant.id] ?? null}
          onDraftChange={(draft) => setAiDrafts((current) => ({ ...current, [aiParticipant.id]: draft }))}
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
          error={controller.leaders.isError ? failedActionText(controller.leaders.error, dict.schedule.board.leaderFailed) : null}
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
          if (openStudent.sheet === 'away') {
            if (returnTimer.current) clearTimeout(returnTimer.current);
            returnTimer.current = setTimeout(reopenSheet, exitMs);
          }
        }}
      />

      <FinishDialog
        visible={finishing && (stateAction === 'finish' || controller.finish.isPending)}
        lesson={{ ...lesson, participants }}
        now={now}
        pending={controller.finish.isPending}
        error={refusalText(controller.finish.error, t.finishFailed)}
        waitSeconds={controller.waits.lesson.seconds}
        onConfirm={() => controller.finish.mutate(undefined, closesQuestion(() => setFinishing(false)))}
        onCancel={() => setFinishing(false)}
      />

      {menu.questions}
      {floating}
    </>
  );

  /** A touch anywhere in the inline card, never taken from what is under it. */
  function noteInlineWork(participantId: string | null): false {
    if (participantId !== null) workWith(participantId);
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
  ahead: { gap: t.space.xxs },
  section: { gap: t.space.sm },
  singleCard: { gap: t.space.md },
  panelHead: { gap: t.space.sm },
  classFooter: { gap: t.space.md },
  apart: { paddingTop: t.space.xl - t.space.block },
  headerRow: { alignSelf: 'flex-start' },
  // A gap between the head and the soft fill of the selected first row.
  classPanel: { gap: 0, paddingTop: t.space.md, paddingBottom: t.space.sm },
  requestsInPanel: { paddingHorizontal: t.space.card, paddingBottom: t.space.md, borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  requestsInDetail: { paddingBottom: t.space.md, borderBottomWidth: t.borders.hairline, borderBottomColor: t.colors.rowBorder },
  nobodyInPanel: { paddingHorizontal: t.space.card, paddingVertical: t.space.md },
  selfSignUpInPanel: { paddingHorizontal: t.space.card, paddingTop: t.space.sm },
}));
