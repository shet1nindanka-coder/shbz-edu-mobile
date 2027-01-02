import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { errorText } from '@/api';
import type { HomeworkNumberStatus, TeacherHomeworkAssignment, TeacherHomeworkCheck } from '@/api/types';
import { HIGHLIGHT_FLASH_MS } from '@/api/types/limits';
import { DisclosureRow } from '@/components/disclosure-row';
import { useListPageStyle } from '@/components/list-page';
import { LoadFailure, loadFailureOf, refreshFailureOf } from '@/components/load-failure';
import { LostMarksToast } from '@/components/lost-marks';
import { ProgressHistorySheet } from '@/components/progress-history';
import { useRetryWait } from '@/components/retry-wait';
import { useStableGroups } from '@/components/stable-list';
import { FOLDED_LIST_STEP } from '@/domain/folded-list';
import { homeworkAssignmentLabel } from '@/domain/homework-label';
import { factsOf, keepTimes } from '@/domain/keep-together';
import { format, useI18n } from '@/i18n';
import { useAppNavigation, useScreenFocused } from '@/navigation';
import { Hint, useHintsEnabled } from '@/providers';
import { useNowTick } from '@/services/clock';
import { usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { EmptyState, FactLine, ListCard, ListRow, LoadingState, Notice, Panel, Panels, Text, useEventAnnouncement } from '@/ui';

import { unbrokenFacts } from '../facts-line';
import { useLatched } from '../students/use-latched';
import { useOnLeave } from '../students/use-on-leave';
import { usePanelRow } from '../students/use-panel-row';
import { useNoticeScroll } from '../students/use-notice-scroll';
import { CancelHomeworkDialog } from './cancel-homework-dialog';
import { CardScreen, type CardChrome, type CardMenuRow } from './card-screen';
import { MoreRows } from './more-rows';
import { ReviewAssignmentCard } from './review-assignment-card';
import { ReviewAssignmentPanel } from './review-assignment-panel';
import { HomeworkArrived, HomeworkAside } from './homework-head';
import {
  buildReviewRows,
  galleryPhotos,
  orderedGallery,
  hasDiagnostics,
  hasQuestion,
  isFreshHomework,
  lostHere,
  lostMarkKey,
  NO_DOUBTS,
  NOTHING_LOST,
  NOTHING_MARKED,
  NOTHING_SEEN,
  NOTHING_UNFOUND,
  portionWith,
  rememberHomeworks,
  reviewAssignmentGroup,
  reviewOrder,
  reviewRowIndex,
  unfoundNumbers,
  waitingHomework,
  type ReviewOrder,
  type ReviewRow,
  type SeenHomework,
  type SeenHomeworks,
} from './review-logic';
import { ReviewNumbersSheet } from './review-numbers-sheet';
import { ReviewQuestionLink } from './review-question-link';
import { reviewSummary, sentToday } from './review-summary';
import { StudentDrafts } from './student-drafts';
import { useLanding } from './use-landing';
import { useReadQuestions } from './use-read-questions';
import { useReview } from './use-review';
import { useStudentDrafts } from './use-student-drafts';
import { useStudentGone } from './use-student-gone';
import { listToTop, useToTop } from './use-to-top';
import { useWaitingLesson } from './use-waiting-lesson';
import { viewerPhotos } from './viewer-photos';
import { peekWaiting, takeWaiting } from './waiting-homework';

export type ReviewTabProps = {
  studentId: string;
  /** Open the card of this homework: a link of the bell, of the status history, «Открыть ДЗ» after an issue. */
  assignmentId?: string;
  chrome: CardChrome;
  /** The visit of the card (`useCardVisit`): a new one forgets the groups the homework were first seen in. */
  visit: number;
  /** Call right before the review opens the file viewer: a return from it continues the visit. */
  onOpenViewer: () => void;
};

type ListNotice = { tone: 'success' | 'error'; text: string };

const NO_ROWS: readonly ReviewRow[] = [];
const NO_ASSIGNMENTS: readonly TeacherHomeworkAssignment[] = [];
const NOT_SEEN: SeenHomework = { rows: [], oldMarks: false, unseen: false };
/** The marks of this visit are one round: what was opened, and the numbers that are done with — marked, or gone past by «Дальше». */
type Round = { visit: number; homeworks: SeenHomeworks; done: ReadonlySet<string> };
const assignmentKey = (assignment: TeacherHomeworkAssignment) => assignment.id;
/** Lets the list lay out the rows of a fresh response before it is scrolled. */
const SCROLL_DELAY_MS = 350;

/** A card pressed lower than this share of the window is brought up to the tabs as it opens: what opens would lie under the dock. */
const LOW_ON_SCREEN = 0.4;
/** The opened card is laid out before the list is moved to it. */
const OPENED_DELAY_MS = 60;
/** The page that looks for the homework that waits is held so long for a fresh answer and for the doubts of the AI, which come with the histories of the numbers. */
const SEEK_WAIT_MS = 1500;

/** The numbers sheet: the grid of one homework's numbers (`numberId` null) or the details of one of them. */
type NumbersTarget = { assignmentId: string; numberId: string | null; viaAll: boolean };

/**
 * `teacher.student.review` (docs/spec/04-teacher-students.md S4; layout: the `PT-student` / `T-student`
 * mockups): every homework issued to the student. A phone lists them as cards — a summary with the bar by
 * status that unfolds into the review; a tablet lists them on the left and shows the selected one on the
 * right. The review of a homework is its numbers — a row with the three marks for each one to be marked, a tile for the
 * others — every solution photo, the check history; the head carries the deadline with the countdown, the
 * status boxes and «Изменить с ИИ» · «⋯» (the PDFs, cancel) — editing and cancelling are the issuer's; every
 * number, with its verdict, diagnostics and statement, opens in one sheet. Completed homework is folded
 * under one disclosure. "Hide diagnostics for the lesson" is a row of the «⋯» of the card (a crossed-out eye of the header was
 * taken for «hide the student»). On top stands the way to
 * the lesson whose numbers wait for a mark (`useWaitingLesson`), then the homework drafts prepared for the student and not
 * issued (98 R19).
 *
 * The window may become narrow or wide while the page is open (a split iPad). The homework the teacher has pressed goes with it: on the
 * narrow page it is unfolded and stands under the tabs, on the wide one it is in the second panel (`useLanding`); one that opened by itself
 * brings nothing along. What the numbers of a homework looked like when it was opened is remembered here and not in its panel (`rememberHomeworks`).
 *
 * A link to a homework (`assignmentId`) reads the list again, unfolds the card — inside «Выполненные ДЗ» too — scrolls to it
 * and flashes it. Then the param is dropped, so the same link works a second time on the open page (98 R24). A press on «на проверку» of the
 * overview is such a link to the homework that waits (`handWaiting`): which one it is, is known once the homeworks are read. Until then the page is not
 * drawn, also one that was open before: it had shown its top and jumped a moment later, and a mark pressed in between was lost (Анна, round 10).
 */
export function ReviewTab({ studentId, assignmentId, chrome, visit, onOpenViewer }: ReviewTabProps) {
  const styles = useStyles();
  const listStyle = useListPageStyle();
  const theme = useTheme();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.students.review;
  const tablet = theme.tablet;
  const panelRow = usePanelRow();
  const rowHeight = theme.sizes.row;

  const review = useReview(studentId);
  const { homeworks, assignments } = review;
  const questions = useReadQuestions(studentId);
  const { read } = questions;
  const drafts = useStudentDrafts(studentId);
  const waitingLesson = useWaitingLesson(studentId);
  const { toTop } = chrome;
  // The drafts stand over the list: it waits for their first answer, or it would jump down under the finger.
  const data = drafts.data === undefined && loadFailureOf(drafts) === null ? undefined : review.data;
  useStudentGone(studentId, homeworks.error);
  const homeworksFailure = loadFailureOf(homeworks);
  const now = useNowTick(60_000);
  const focused = useScreenFocused();
  const listRef = useRef<FlashListRef<ReviewRow>>(null);
  // The list panel of a tablet and where its rows stand: a link brings the row it is about into view.
  const panelRef = useRef<ScrollViewInstance>(null);
  const rowTops = useRef(new Map<string, number>());

  // Local view state, reset when the screen is opened again (04 §4.3).
  const [lessonMode, setLessonMode] = useState(false);
  const [expandedIds, setExpandedIds] = useState<readonly string[]>(assignmentId ? [assignmentId] : []);
  const [completedToggled, setCompletedToggled] = useState<boolean | null>(null);
  // How many of the completed ones are shown, by portions.
  const [doneShown, setDoneShown] = useState(FOLDED_LIST_STEP);
  const [notice, setNotice] = useState<ListNotice | null>(null);
  const [cancelFor, setCancelFor] = useState<TeacherHomeworkAssignment | null>(null);
  // Cancelling has its own bucket (shared with issuing, 120 / 60 s), separate from the status marks.
  const cancelWait = useRetryWait();
  // The cancelled homework is gone from the page; a screen reader hears it.
  const announceEvent = useEventAnnouncement();
  const [historyFor, setHistoryFor] = useState<NumbersTarget & { numberId: string } | null>(null);
  const [numbersFor, setNumbersFor] = useState<NumbersTarget | null>(null);
  // The status history asked for from the numbers sheet: opened once that sheet has left, and closed it comes back to the
  // same number — unless one of its links was followed.
  const queuedHistory = useRef<typeof historyFor>(null);
  const backToNumber = useRef<NumbersTarget | null>(null);
  const inFront = useRef(focused);
  useEffect(() => {
    inFront.current = focused;
  }, [focused]);
  // The homework the teacher has gone to himself, by a press or by a link: the tablet's second panel shows it; null = the first of the list.
  const [pickedId, setPickedId] = useState<string | null>(assignmentId ?? null);
  // … and the one he has folded on the narrow page since: the panel of a wide window still shows it, the next narrow one does not open it again.
  const [closedId, setClosedId] = useState<string | null>(null);
  const pick = (id: string) => {
    setPickedId(id);
    setClosedId(null);
  };
  const openId = pickedId === closedId ? null : pickedId;
  const [draftsOpen, setDraftsOpen] = useState(false);
  // Homeworks whose «Показать ещё» was pressed.
  const [allRowsOf, setAllRowsOf] = useState<readonly string[]>([]);
  const [round, setRound] = useState<Round>({ visit, homeworks: NOTHING_SEEN, done: NOTHING_MARKED });
  // The homework to bring into view: from the route (a history reference) or from the open history sheet.
  // `mounted` — the list is mounted at it and has nowhere to scroll.
  const [focus, setFocus] = useState<{ id: string; seq: number; mounted: boolean } | null>(assignmentId ? { id: assignmentId, seq: 0, mounted: true } : null);
  const [focusedParam, setFocusedParam] = useState(assignmentId);
  const [flashId, setFlashId] = useState<string | null>(null);
  /** The homework of the link whose flash is over: the link has done its work. */
  const [followedId, setFollowedId] = useState<string | null>(null);
  const handledFocus = useRef(-1);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  /** `mounted` — the page is not on the screen yet: it opens there. */
  const focusAssignment = (id: string, mounted = false) => {
    setExpandedIds((current) => (current.includes(id) ? current : [...current, id]));
    setCompletedToggled(null);
    setFocus((current) => ({ id, seq: (current?.seq ?? -1) + 1, mounted }));
    pick(id);
  };
  // From «Требует внимания»: the homework that waits is looked for in an answer that came after this moment.
  const [seek, setSeek] = useState<{ dataAt: number; errorAt: number } | null>(null);
  const [seekLate, setSeekLate] = useState(false);
  // Opened by a link, or by a press on what waits, the page begins with that homework: the list waits for its rows and is mounted there. It used to open
  // at its top and to move a moment later past nine other cards. -1 — at its top; null — not known yet.
  const [openedAt, setOpenedAt] = useState<number | null>(() => (assignmentId || peekWaiting(studentId) === 'homework' ? null : -1));
  const [wasFocused, setWasFocused] = useState(false);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (focused && assignmentId === undefined && peekWaiting(studentId) === 'homework') {
      setSeek({ dataAt: homeworks.dataUpdatedAt, errorAt: homeworks.errorUpdatedAt });
      setOpenedAt(null);
    }
  }
  useEffect(() => {
    if (!focused || takeWaiting(studentId) !== 'top') return;
    listToTop(listRef.current, false);
    panelRef.current?.scrollTo({ y: 0, animated: false });
  }, [focused, studentId]);

  // The same screen instance was given another target.
  if (assignmentId !== focusedParam) {
    setFocusedParam(assignmentId);
    setFollowedId(null);
    if (assignmentId) {
      setSeek(null);
      focusAssignment(assignmentId);
    }
  }

  // Order and grouping follow the server's answer (attention sort, completed under the disclosure); the
  // colours of writes still in flight do not move a card, and a homework keeps the group AND the place it had when
  // first seen (a «done» one stays where it stood until the teacher leaves, 93 §2.8.3, 95 §2.7). The memory lives
  // for a visit of the card (93 §3.7.1): pull-to-refresh and the file viewer keep it.
  const groups = useStableGroups(data?.assignments ?? NO_ASSIGNMENTS, assignmentKey, reviewAssignmentGroup, `${studentId}|${visit}`);
  // The groups are a new map at every render, the order seldom changes: its ids are the key of the memo.
  const orderKey = JSON.stringify(reviewOrder(groups));
  const order = useMemo(() => JSON.parse(orderKey) as ReviewOrder, [orderKey]);
  // A tablet with nothing current opens the completed ones by itself, as the past lessons (`LessonsTab`): the panel beside them must not be empty.
  const completedOpen = completedToggled ?? ((focus !== null && order.done.includes(focus.id)) || (tablet && order.active.length === 0));
  const ready = data !== undefined;
  // What a link leads to and what he has opened is in the portion, however old it is.
  const portion = portionWith(order.done, doneShown, [focus?.id, pickedId]);
  const rows = useMemo(
    () => (ready && assignments ? buildReviewRows(assignments, order, completedOpen, portion) : NO_ROWS),
    [ready, assignments, order, completedOpen, portion],
  );
  // Without a connection, and after a read that failed, what is shown is looked through.
  const isRead = seek !== null && (homeworks.dataUpdatedAt !== seek.dataAt || homeworks.errorUpdatedAt !== seek.errorAt || homeworks.failureCount > 0 || homeworks.fetchStatus === 'paused');
  const isSought = seek !== null && ready;
  useEffect(() => {
    if (!isSought) return;
    const timer = setTimeout(() => setSeekLate(true), SEEK_WAIT_MS);
    return () => clearTimeout(timer);
  }, [isSought]);
  if (seek !== null) {
    if (homeworksFailure || (ready && ((isRead && review.doubtsRead) || seekLate))) {
      setSeek(null);
      setSeekLate(false);
      const id = homeworksFailure ? null : waitingHomework(assignments ?? NO_ASSIGNMENTS, order.active, review.doubts, now);
      if (id !== null) focusAssignment(id, openedAt === null);
      if (openedAt === null) setOpenedAt(id === null ? -1 : reviewRowIndex(rows, id));
    }
    // Not while the press that has brought him here is still to be looked at: with the homeworks in the cache the page had opened at its top in that very render.
  } else if (openedAt === null && peekWaiting(studentId) !== 'homework' && (ready || homeworksFailure)) setOpenedAt(reviewRowIndex(rows, assignmentId ?? ''));
  const isHeld = seek !== null && openedAt === null;

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!focus || handledFocus.current === focus.seq) return;
    const index = reviewRowIndex(rows, focus.id);
    // Not loaded yet — or the homework was cancelled meanwhile: then there is nothing to scroll to.
    if (index < 0) return;
    handledFocus.current = focus.seq;
    const id = focus.id;
    // The list was mounted at it.
    const isThere = focus.mounted && openedAt !== null && openedAt >= 0;
    timers.current.push(
      setTimeout(() => {
        if (!isThere) void listRef.current?.scrollToIndex({ index, animated: !reducedMotion, viewPosition: 0 });
        panelRef.current?.scrollTo({ y: Math.max(0, (rowTops.current.get(id) ?? 0) - rowHeight), animated: !isThere && !reducedMotion });
        setFlashId(id);
      }, SCROLL_DELAY_MS),
      setTimeout(() => {
        setFlashId((current) => (current === id ? null : current));
        setFollowedId(id);
      }, SCROLL_DELAY_MS + HIGHLIGHT_FLASH_MS),
    );
  }, [focus, rows, rowHeight, openedAt, reducedMotion]);

  useLanding({
    openId: numbersFor?.assignmentId ?? openId,
    unfold: (id) => setExpandedIds((current) => (current.includes(id) ? current : [...current, id])),
    indexOf: (id) => reviewRowIndex(rows, id),
    land: (id, index) => {
      void listRef.current?.scrollToIndex({ index, animated: false, viewPosition: 0 });
      panelRef.current?.scrollTo({ y: Math.max(0, (rowTops.current.get(id) ?? 0) - rowHeight), animated: false });
    },
  });

  useToTop(toTop, (animated) => {
    listToTop(listRef.current, animated);
    panelRef.current?.scrollTo({ y: 0, animated });
  });

  // The followed link leaves the address: asked for again, it is a new one. Only from the front — the params of the page
  // that lies over this one (a photo opened meanwhile) are not ours; then it goes on the return.
  useEffect(() => {
    if (focused && assignmentId !== undefined && followedId === assignmentId) navigation.setParams({ assignmentId: undefined });
  }, [focused, assignmentId, followedId, navigation]);

  // A link is followed to something that has just happened (photos were sent): the list is read again. The first read of
  // the page is not started twice.
  const refetch = homeworks.refetch;
  useEffect(() => {
    if (assignmentId !== undefined) void refetch({ cancelRefetch: false });
  }, [assignmentId, refetch]);

  const { refreshing, refresh } = usePullRefresh([homeworks, drafts]);

  const announce = (next: ListNotice) => setNotice(next);
  // Read or not, it is about something pressed before the teacher went elsewhere.
  useOnLeave(() => setNotice(null));
  useNoticeScroll(listRef, notice);

  const { height: windowHeight } = useWindowDimensions();
  const toggle = (id: string, pressY: number) => {
    const opens = !expandedIds.includes(id);
    setExpandedIds(opens ? [...expandedIds, id] : expandedIds.filter((entry) => entry !== id));
    // The one unfolded last is what a wide window shows.
    if (opens) pick(id);
    else if (id === pickedId) setClosedId(id);
    if (!opens || pressY <= windowHeight * LOW_ON_SCREEN) return;
    const index = reviewRowIndex(rows, id);
    timers.current.push(setTimeout(() => void listRef.current?.scrollToIndex({ index, animated: !reducedMotion, viewPosition: 0 }), OPENED_DELAY_MS));
  };

  // Every photo of the homework — attached now and the checked batches — in one viewer.
  const openPhoto = (assignment: TeacherHomeworkAssignment, index: number) => {
    onOpenViewer();
    navigation.openFiles(
      viewerPhotos(galleryPhotos(orderedGallery(assignment))),
      { initialIndex: index, title: homeworkAssignmentLabel(assignment, locale) },
    );
  };

  const openCheckPhoto = (check: TeacherHomeworkCheck, index: number) => {
    onOpenViewer();
    navigation.openFiles(
      viewerPhotos(check.photos),
      { initialIndex: index, title: t.attemptPhotos },
    );
  };

  // The sheet keeps its homework while it slides away.
  const shownNumbers = useLatched(numbersFor);
  const numbersAssignment = shownNumbers ? (assignments?.find((assignment) => assignment.id === shownNumbers.assignmentId) ?? null) : null;

  // What stands in the second panel of a tablet.
  const first = rows.find((row) => row.kind === 'assignment');
  const selected = tablet ? (rows.find((row) => row.kind === 'assignment' && row.assignment.id === pickedId) ?? first) : undefined;
  // … nor when he has folded them again.
  const [firstDone] = order.done;
  const underFold = tablet && !selected ? assignments?.find((assignment) => assignment.id === (pickedId !== null && order.done.includes(pickedId) ? pickedId : firstDone)) : undefined;
  const selectedRow: Extract<ReviewRow, { kind: 'assignment' }> | null =
    selected?.kind === 'assignment' ? selected : underFold ? { kind: 'assignment', key: underFold.id, assignment: underFold, folded: true } : null;

  const unfoundOf = (assignment: TeacherHomeworkAssignment) => unfoundNumbers(assignment, review.checked.get(assignment.id) ?? null, now);

  // The homeworks that are open now join what this visit remembers; a new visit begins with nothing.
  const kept = round.visit === visit ? round : { visit, homeworks: NOTHING_SEEN, done: NOTHING_MARKED };
  const openNow = rows.flatMap((row) =>
    row.kind === 'assignment' && (row === selectedRow || row.assignment.id === shownNumbers?.assignmentId || (!tablet && expandedIds.includes(row.assignment.id))) ? [row.assignment] : [],
  );
  const seen = rememberHomeworks(
    kept.homeworks,
    openNow.map((assignment) => ({ assignment, doubts: review.doubts.get(assignment.id) ?? NO_DOUBTS, notSent: unfoundOf(assignment).notSent, touched: review.touchedIds.includes(assignment.id) })),
  );
  if (kept !== round || seen !== kept.homeworks) setRound({ ...kept, homeworks: seen });
  const doneWith = (...ids: readonly string[]) => setRound((current) => ({ ...current, done: new Set([...current.done, ...ids]) }));

  const mark = (assignment: TeacherHomeworkAssignment, homeworkNumberId: string, status: HomeworkNumberStatus | null) => {
    doneWith(homeworkNumberId);
    // The homework he works on is his, also when it had opened by itself.
    pick(assignment.id);
    review.setStatus(assignment, homeworkNumberId, status);
  };
  const openNumbers = (target: NumbersTarget) => {
    pick(target.assignmentId);
    setNumbersFor(target);
  };

  /** The window of a number is left: what the student asks there is the first thing in it, so it has been read. */
  const leaveNumber = () => {
    const left = numbersAssignment?.numbers.find((number) => number.homeworkNumberId === numbersFor?.numberId);
    if (left) questions.note(left.homeworkNumberId, left.note);
  };

  const refreshFailure = data ? refreshFailureOf(homeworks) : null;
  const hasNotices = notice !== null || refreshFailure !== null || (data !== undefined && !data.assignmentsEnabled);
  // What the site says over its list (100 §2.2): how a card is opened — beside the list of a tablet one is open already —, and whose the marks are.
  const hintsOn = useHintsEnabled();
  const hintText = order.active.length === 0 ? '' : [tablet ? null : t.expandHint, (assignments ?? []).some((assignment) => assignment.checks.length > 0) ? t.aiMarksHint : null].filter(Boolean).join(' ');
  const hasHint = hintsOn && data !== undefined && hintText !== '';
  const hint = hasHint ? (
    <Hint>
      <Text variant="small" color="textMuted" style={tablet ? null : styles.hint} testID="review-hint">
        {hintText}
      </Text>
    </Hint>
  ) : null;
  const notices = (
    <>
      {notice ? (
        <Notice tone={notice.tone} text={notice.text} onDismiss={() => setNotice(null)} dismissLabel={m.common.actions.close} testID="review-notice" />
      ) : null}
      {/* Cached homework stays on screen when a refresh fails: say so instead of replacing it (not a lost connection). */}
      {refreshFailure ? <Notice tone="error" text={errorText(refreshFailure.error, m.common.errors.generic)} testID="review-refresh-error" /> : null}
      {data && !data.assignmentsEnabled ? <Notice tone="warning" text={t.dbOutdated} testID="review-db-outdated" /> : null}
    </>
  );

  // Always there on this segment — what a menu holds goes by the place, not by the moment (99 §6.1).
  const lessonModeRow: CardMenuRow = {
    label: lessonMode ? t.showDiagnostics : t.hideDiagnostics,
    icon: lessonMode ? 'eye' : 'eyeOff',
    disabledReason: assignments && hasDiagnostics(assignments) ? null : m.teacher.review.noDiagnostics,
    onSelect: () => setLessonMode((value) => !value),
    testID: 'review-lesson-mode',
  };

  // The first part of a tablet's list panel, over a hairline: as cards over the panel they left the homeworks three rows of height.
  const inPanel = tablet && rows.length > 0;
  const draftsUnread = drafts.data === undefined;
  const hasDrafts = drafts.data !== undefined && drafts.data.length > 0;
  const lessonWaits = (count: number) => (count === 1 ? m.teacher.review.lessonWaitsOne : m.teacher.review.lessonWaits);
  const lessonRow = waitingLesson ? (
    <ListRow
      title={lessonWaits(waitingLesson.count)}
      titleLines={2}
      meta={String(waitingLesson.count)}
      chevron
      accessibilityLabel={`${lessonWaits(waitingLesson.count)}: ${waitingLesson.count}`}
      {...(inPanel ? panelRow(false, hasDrafts) : { divider: false })}
      onPress={() => navigation.open({ screen: 'planner.lessonBoard', lessonId: waitingLesson.lessonId, studentId })}
      testID="review-lesson-waits"
    />
  ) : null;
  const draftsBlock = <StudentDrafts drafts={drafts} panel={inPanel} open={draftsOpen} onToggle={() => setDraftsOpen(!draftsOpen)} />;
  const top = !data ? null : inPanel ? (
    lessonRow || hasDrafts ? (
      <>
        {lessonRow}
        {hasDrafts ? draftsBlock : null}
        <View style={styles.panelLine} />
      </>
    ) : null
  ) : (
    <>
      {lessonRow ? <ListCard testID="review-lesson-waits-card">{lessonRow}</ListCard> : null}
      {draftsBlock}
    </>
  );
  const hasTop = data !== undefined && (waitingLesson !== null || hasDrafts || draftsUnread);

  const placeholder = data && !isHeld ? (
    data.assignmentsEnabled ? (
      <EmptyState title={t.emptyTitle} testID="review-empty" />
    ) : null
  ) : homeworksFailure ? (
    <LoadFailure query={homeworks} testID="review-error" />
  ) : (
    <LoadingState variant="list" count={3} accessibilityLabel={m.common.a11y.loading} testID="review-loading" />
  );

  /** What every view of a homework's review needs besides the homework itself. */
  const reviewProps = (assignment: TeacherHomeworkAssignment) => ({
    studentId,
    assignment,
    doubts: review.doubts.get(assignment.id) ?? NO_DOUBTS,
    seen: seen[assignment.id] ?? NOT_SEEN,
    allRows: allRowsOf.includes(assignment.id),
    onShowAllRows: () => setAllRowsOf((current) => [...current, assignment.id]),
    marked: review.markedHere,
    read,
    unfound: unfoundOf(assignment),
    lessonMode,
    now,
    savingIds: review.savingIds,
    numberErrors: review.numberErrors,
    lost: lostHere(review.lost, assignment.id),
    blocked: review.wait.waiting,
    waitSeconds: review.wait.seconds,
    sheetNumberId: numbersFor?.assignmentId === assignment.id ? numbersFor.numberId : null,
    aiEditAvailable: data?.aiEditAvailable ?? false,
    aiConsent: data?.aiConsent ?? true,
    // The homework of this very render: the mark says up to which photo the teacher has seen it.
    onStatus: (homeworkNumberId: string, status: HomeworkNumberStatus | null) => mark(assignment, homeworkNumberId, status),
    onCancel: () => setCancelFor(assignment),
    onOpenNumber: (homeworkNumberId: string) => openNumbers({ assignmentId: assignment.id, numberId: homeworkNumberId, viaAll: false }),
    onOpenAll: () => openNumbers({ assignmentId: assignment.id, numberId: null, viaAll: true }),
    onOpenPhoto: (index: number) => openPhoto(assignment, index),
    onOpenCheckPhoto: openCheckPhoto,
    onOpenViewer,
  });

  // Every number of a completed homework is solved: a question in one that nobody has read is seen without the fold being opened.
  // So are the photos of today: the works of the evening are looked for by their day.
  const completed = (assignments ?? []).filter((assignment) => order.done.includes(assignment.id));
  const askedInside = completed.some((assignment) => assignment.numbers.some((number) => hasQuestion(number, { marked: review.markedHere, read, fresh: isFreshHomework(assignment, now) })));
  const photosInside = sentToday(completed, now, zone);
  const { questionInside, photosInside: photosWord, questionAndPhotosInside } = m.teacher.review;
  const completedToggle = (row: Extract<ReviewRow, { kind: 'completedToggle' }>) => (
    <DisclosureRow
      label={format(t.completedHomeworks, { n: row.count })}
      meta={askedInside && photosInside ? questionAndPhotosInside : askedInside ? questionInside : photosInside ? photosWord : undefined}
      expanded={row.open}
      onToggle={() => setCompletedToggled(!row.open)}
      testID="review-completed-toggle"
    />
  );

  const completedMore = (row: Extract<ReviewRow, { kind: 'completedMore' }>) => <MoreRows onPress={() => setDoneShown(row.next)} testID="review-completed-more" />;

  const renderRow = ({ item: row }: { item: ReviewRow }) => {
    if (row.kind === 'completedToggle') return <View style={styles.completed}>{completedToggle(row)}</View>;
    if (row.kind === 'completedMore') return completedMore(row);
    const { assignment } = row;
    return (
      // Keyed by the homework: a recycled cell must not carry another card's open rows.
      <View key={assignment.id} style={row.folded && !expandedIds.includes(assignment.id) ? styles.thinItem : styles.item}>
        <ReviewAssignmentCard
          {...reviewProps(assignment)}
          expanded={expandedIds.includes(assignment.id)}
          folded={row.folded}
          highlighted={flashId === assignment.id}
          onToggle={(pressY) => toggle(assignment.id, pressY)}
        />
      </View>
    );
  };

  let content;
  if (isHeld && tablet) {
    content = placeholder;
  } else if (!tablet && openedAt === null) {
    content = (
      <View style={listStyle}>
        {placeholder}
      </View>
    );
  } else if (!tablet) {
    content = (
      <FlashList
        ref={listRef}
        data={rows}
        initialScrollIndex={openedAt !== null && openedAt > 0 && openedAt < rows.length ? openedAt : undefined}
        keyExtractor={(row) => row.key}
        getItemType={(row) => row.kind}
        renderItem={renderRow}
        // Everything a card shows besides its homework: expansion, lesson mode, the clock, the request states
        // and the number whose sheet is open.
        extraData={[expandedIds, lessonMode, now, flashId, review.savingIds, review.numberErrors, review.lost, review.wait.seconds, numbersFor, data?.aiEditAvailable, data?.aiConsent, review.doubts, review.markedHere, review.checked, read, seen, allRowsOf]}
        // Nothing to say — no header: an empty one would still add its padding above the first card.
        ListHeaderComponent={
          hasNotices || hasTop || hasHint ? (
            <View style={styles.header}>
              {notices}
              {top}
              {hint}
            </View>
          ) : null
        }
        ListEmptyComponent={placeholder}
        contentContainerStyle={listStyle}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={theme.colors.accentSolid}
            colors={[theme.colors.accentSolid]}
            progressBackgroundColor={theme.colors.cardBg}
          />
        }
        testID="review-list"
      />
    );
  } else {
    const selectedAssignment = selectedRow?.assignment ?? null;
    content = (
      <>
        {notices}
        {inPanel && data && draftsUnread ? draftsBlock : null}
        {hint}
        {rows.length === 0 ? (
          <>
            {top}
            {placeholder}
          </>
        ) : (
          <Panels testID="review-panels">
            <Panel weight={2} padded={false} scrollRef={panelRef} accessibilityLabel={t.title} contentStyle={styles.listPanel} testID="review-list">
              {top}
              {rows.map((row) => {
                if (row.kind === 'completedToggle') {
                  return (
                    <View key={row.key} style={styles.panelToggle}>
                      {completedToggle(row)}
                    </View>
                  );
                }
                if (row.kind === 'completedMore') {
                  return (
                    <View key={row.key} style={styles.panelMore}>
                      {completedMore(row)}
                    </View>
                  );
                }
                const summary = reviewSummary(row.assignment, now, locale, dict, m, zone, { doubts: review.doubts.get(row.assignment.id), marked: review.markedHere, read, lost: lostHere(review.lost, row.assignment.id).size, notSent: unfoundOf(row.assignment).notSent, aiConsent: data?.aiConsent });
                return (
                  <View key={row.key} onLayout={(event) => rowTops.current.set(row.assignment.id, event.nativeEvent.layout.y)}>
                    <ListRow
                      title={summary.title}
                      // The topic ends the title and tells one homework from another: in the narrow list of an upright iPad it
                      // takes a third line rather than lose its last word.
                      titleLines={3}
                      // The countdown at its end is the attention fact: it wraps instead of being cut, and as a whole —
                      // no lonely «дня» in the narrow list of an upright iPad. Under it the one thing the list is read for,
                      // as on a phone, and the student's question.
                      subtitleNode={
                        <View style={styles.rowTexts}>
                          <FactLine facts={factsOf(keepTimes(unbrokenFacts(summary.caption)))} color={summary.attention ? 'redText' : 'textMuted'} factLines={2} />
                          <HomeworkAside aside={summary.aside} assignmentId={`row-${row.assignment.id}`} />
                          <HomeworkArrived text={summary.arrived} assignmentId={`row-${row.assignment.id}`} />
                          <ReviewQuestionLink question={summary.question} />
                        </View>
                      }
                      meta={summary.done}
                      selected={row.assignment.id === selectedAssignment?.id}
                      {...panelRow(row.assignment.id === selectedAssignment?.id, true)}
                      onPress={() => pick(row.assignment.id)}
                      accessibilityLabel={[summary.title, summary.aside?.text, summary.arrived, summary.question?.text, summary.caption, summary.done].filter(Boolean).join('. ')}
                      testID={`review-assignment-toggle-${row.assignment.id}`}
                    />
                  </View>
                );
              })}
            </Panel>
            <Panel weight={3} testID="review-detail">
              {selectedRow && selectedAssignment ? (
                // Another homework must not carry this one's open disclosures.
                <ReviewAssignmentPanel key={selectedAssignment.id} {...reviewProps(selectedAssignment)} folded={selectedRow.folded} />
              ) : null}
            </Panel>
          </Panels>
        )}
      </>
    );
  }

  return (
    <>
      <CardScreen chrome={chrome} menuRow={lessonModeRow} panels={tablet}>
        {content}

        <CancelHomeworkDialog
          studentId={studentId}
          assignment={cancelFor}
          others={data?.assignments ?? NO_ASSIGNMENTS}
          wait={cancelWait}
          onClose={() => setCancelFor(null)}
          onCancelled={() => {
            setCancelFor(null);
            announceEvent(m.teacher.cancelHomework.done);
          }}
          onMissing={(message) => {
            setCancelFor(null);
            announce({ tone: 'error', text: message });
          }}
        />

        <ReviewNumbersSheet
          visible={numbersFor !== null}
          assignment={numbersAssignment}
          doubts={(numbersAssignment && review.doubts.get(numbersAssignment.id)) ?? NO_DOUBTS}
          unfound={numbersAssignment ? unfoundOf(numbersAssignment) : NOTHING_UNFOUND}
          marked={review.markedHere}
          numberId={shownNumbers?.numberId ?? null}
          viaAll={shownNumbers?.viaAll ?? false}
          lessonMode={lessonMode}
          savingIds={review.savingIds}
          numberErrors={review.numberErrors}
          lost={numbersAssignment ? lostHere(review.lost, numbersAssignment.id) : NOTHING_LOST}
          onRetryLost={(homeworkNumberId) => {
            if (numbersAssignment) review.retryLost(review.lost.filter((mark) => mark.key === lostMarkKey(numbersAssignment.id, homeworkNumberId)));
          }}
          blocked={review.wait.waiting}
          onClose={() => {
            queuedHistory.current = null;
            leaveNumber();
            setNumbersFor(null);
          }}
          onClosed={() => {
            const next = queuedHistory.current;
            queuedHistory.current = null;
            if (next) setHistoryFor(next);
          }}
          unseen={numbersAssignment ? (seen[numbersAssignment.id]?.unseen ?? false) : false}
          done={kept.done}
          onShow={(numberId) => {
            leaveNumber();
            setNumbersFor((current) => (current ? { ...current, numberId } : current));
          }}
          onNext={(numberId) => {
            leaveNumber();
            doneWith(numberId, ...(numbersFor?.numberId ? [numbersFor.numberId] : []));
            setNumbersFor((current) => (current ? { ...current, numberId } : current));
          }}
          onStatus={(homeworkNumberId, status) => {
            if (numbersAssignment) mark(numbersAssignment, homeworkNumberId, status);
          }}
          onHistory={(homeworkNumberId) => {
            if (!numbersFor) return;
            leaveNumber();
            queuedHistory.current = { ...numbersFor, numberId: homeworkNumberId };
            setNumbersFor(null);
          }}
        />

        <ProgressHistorySheet
          visible={historyFor !== null}
          studentId={studentId}
          homeworkNumberId={historyFor?.numberId ?? ''}
          currentAssignmentId={historyFor?.assignmentId}
          onClose={() => {
            backToNumber.current = historyFor;
            setHistoryFor(null);
          }}
          onClosed={() => {
            const number = backToNumber.current;
            backToNumber.current = null;
            // A link of the history has led to another screen: its page is not covered by a sheet of this one.
            if (number && inFront.current) setNumbersFor(number);
          }}
          // Already on this student's review: bring the homework into view instead of opening the card again.
          onOpenHomework={(id) => {
            backToNumber.current = null;
            focusAssignment(id);
          }}
        />
      </CardScreen>
      {/* A sibling of the screen, over the dock: the row that was marked stays where it is. A window over the page says it itself. */}
      {numbersFor === null && historyFor === null ? (
        <LostMarksToast scope={review.lostScope} onRetry={review.retryLost} pending={review.wait.waiting} testID="review-lost-marks" />
      ) : null}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  header: { gap: t.space.block, paddingBottom: t.space.block },
  // On the page, a little inside the edge of the cards.
  hint: { paddingHorizontal: t.space.xxs },
  item: { paddingBottom: t.space.block },
  // Thin rows of what is done stand closer, as one list.
  thinItem: { paddingBottom: t.space.xs },
  completed: { paddingHorizontal: t.space.xxs, paddingBottom: t.space.sm },
  // Rows bring their own height and hairlines; the panel adds the card's top and bottom room.
  listPanel: { gap: 0, paddingVertical: t.space.sm },
  panelToggle: { paddingHorizontal: t.space.card },
  panelMore: { paddingHorizontal: t.space.card, paddingTop: t.space.sm },
  // As wide as the hairline of a row (`usePanelRow`).
  panelLine: { height: t.borders.hairline, marginHorizontal: t.space.sm, backgroundColor: t.colors.rowBorder },
  rowTexts: { alignItems: 'flex-start', gap: t.space.xxs },
}));
