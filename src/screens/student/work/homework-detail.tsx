import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { View, type ScrollViewInstance, type ViewInstance } from 'react-native';

import { errorText, hasErrorCode, qk, useApi } from '@/api';
import type { StudentCheckDto, StudentHomeworkNumberDto } from '@/api/types';
import { ActionSheet } from '@/components/action-sheet';
import { LoadFailure, isLoadFailed, refreshFailureOf } from '@/components/load-failure';
import { NumbersOverview } from '@/components/numbers';
import { homeworkLabel } from '@/domain/auto-title';
import { isLookedAt, isMarkOfOtherWork } from '@/domain/check-record';
import { checkSummary, type CheckSummary } from '@/domain/check-summary';
import { deadlineCaption } from '@/domain/deadline-caption';
import { pickFocusNumberId } from '@/domain/number-focus';
import { serverClockOffset } from '@/domain/server-clock';
import { checkErrorText } from '@/domain/solution-check-error-text';
import { capitalized } from '@/domain/text';
import { format, useI18n } from '@/i18n';
import { useAppNavigation } from '@/navigation';
import { getPendingStudentNote, useNoteAskedNumber, useReadCheckRecords } from '@/providers';
import { useHomeworkChange, useHomeworkNews, useReadHomeworkNews } from '@/screens/shell';
import { useServerNow } from '@/services/clock';
import { refreshQueries, usePullRefresh } from '@/services/query';
import { makeStyles, useTheme } from '@/theme';
import { Card, IconButton, LoadingState, Notice, Text, useDockInset } from '@/ui';

import { handInStep, hasSeenChecks, isEarlierVerdict, isSettling, leftToTeacher, missingKind, resultFocusId, saysPreparing } from './check-model';
import { CheckResultNotice } from './check-result-notice';
import { HomeworkCheckBlock } from './homework-check-block';
import { HomeworkNumberCard } from './homework-number-card';
import type { HomeworkDetailParts, HomeworkPartsStore } from './homework-parts';
import { HomeworkPhotosBlock } from './homework-photos-block';
import { HomeworkSentPhotos, type SentPhotosFold } from './homework-sent-photos';
import { KeptRoom } from './kept-room';
import { isTyping } from './is-typing';
import { UNAVAILABLE_RECHECK_MS, isCheckRunning, isHomeworkCompleted, liveItemOf } from './logic';
import { deadlineTone, heldChanges, homeworkFact, homeworkHints, homeworkTitles, homeworkUrgency, marksOrigin, mistakesOutOfSight, newestDraftId, numbersByTopic, theoryOfNumber, theoryTopics, topicCount } from './sync-model';
import { useCheckResult } from './use-check-result';
import { useFirstHandIn } from './use-first-hand-in';
import { useHomeworkCheck } from './use-homework-check';
import { useHomeworkPhotoWindows } from './use-homework-photo-windows';
import { useHomeworkPhotos } from './use-homework-photos';
import { useHomeworkTasksPdf } from './use-homework-tasks-pdf';
import { useKeptVerdicts } from './use-kept-verdicts';
import { useLessonChecks } from './use-lesson-checks';
import { useOnReturn, useScreenLive } from './use-screen-live';
import { stayUnder, useBringIntoSight, useScrollTo, useShowUnder } from './use-scroll-to';

/** A title longer than this is set a step smaller: at the full size «ДЗ 1 · Логарифмические уравнения» was three lines, broken after its dot. */
const LONG_TITLE = 28;

/** A formula is drawn after its card: for so long after a press the page may still move to show the whole statement. */
const STATEMENT_SETTLE_MS = 700;
/** So long the first look at a check waits for the marks set since: on a slow line the page is drawn without them. */
const MARKS_WAIT_MS = 1500;
/** The page has gone to its top by then, and what lies below its edge is measured where it will stay. */
const AT_TOP_MS = 400;
export type HomeworkDetailProps = {
  assignmentId: string;
  /** Show every number as a grid of tiles instead of one row (a tablet panel has the room). */
  grid?: boolean;
  /** The student came for the result of the check (the bell, `?checked=1`): it stands on top, and the number it is about is open. */
  checked?: boolean;
  /** The number whose card is open at first (`?number=`); an unknown one is ignored. */
  initialNumber?: string;
  /** The number he has stopped at in this homework, wherever it was open then (`useOpenHomework`); one that has left it is ignored. */
  stoppedAt?: string;
  /** He has chosen a number of it, or has come for one. */
  onNumber?: (homeworkNumberId: string) => void;
  /** The scroller the parts are placed in: the page moves to a result, to the photos just taken, to the statement of a number. */
  scrollRef: RefObject<ScrollViewInstance | null>;
  /** Where the frame that shows them takes the parts: `HomeworkPage` on a phone, `HomeworkPanel` in the list of a tablet. */
  parts: HomeworkPartsStore;
  /** He has begun something in it — a number, a question, a photo: it is his now, not the first row the page had opened. */
  onUsed?: () => void;
};

/**
 * One homework (docs/spec/03-student-homework-lesson.md §1 H2 – H4; layout: docs/design/
 * glass-over-paper.md §7, principle 5). It does not grow with the number of problems: «Осталось 13 из
 * 50», the bar by status, one row of tiles with the numbers that still need work and ONE card — of the
 * selected number, with its statement and the student's note; every number is in the sheet «Все номера».
 * Below: the photos of the whole homework, the batches already sent folded under them. The one button — «Сдать фото», then, as soon as
 * there is a photo on the page, «Сдать на проверку · 2 фото» — is pinned under the page (`footer`); a homework that is done has a quiet one at its photos. When
 * a check has ended, one line over the numbers says what has come of it, at every visit until it is closed (`resultStands`), and
 * the verdict of every number stands on its card. The header offers the tasks as a PDF and opens the theory file of the topic over
 * the page.
 *
 * The page follows the student's hand: photos taken by the pinned button bring it to them, a press on a tile brings the statement
 * in sight when it lies under that button, and a card shorter than the one before leaves its room at the end of the page, or the
 * row of tiles would jump under the finger.
 * A homework that no longer exists (cancelled by the teacher) leads back to the list (00 §3.3).
 *
 * The same blocks are a pushed screen on a phone and the right panel of the homework list on a tablet, and a tablet that is split in
 * two or turned goes from one to the other in the middle of the work. So this stands beside the frame (`HomeworkPartsStore`) and
 * draws only the windows over it: the number, the photos, the crop with its frame, an open photo, the check that runs live through
 * the change; the frame alone is drawn anew.
 */
export function HomeworkDetail({ assignmentId, grid = false, checked = false, initialNumber, stoppedAt, onNumber, scrollRef, parts, onUsed }: HomeworkDetailProps) {
  const styles = useStyles();
  const theme = useTheme();
  const [theoryOpen, setTheoryOpen] = useState(false);
  const [fold, setFold] = useState<SentPhotosFold>({ open: false, expanded: false });
  // The numbers whose question stands open on this visit: folded under the finger, the page would jump.
  const [askedOf, setAskedOf] = useState<ReadonlySet<string>>(new Set());
  const openNoteOf = (id: string) => {
    if (!askedOf.has(id)) setAskedOf(new Set([...askedOf, id]));
  };
  const firstHandIn = useFirstHandIn();
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const { dict, m, locale, zone } = useI18n();
  const live = useScreenLive();

  // The number whose card is shown; null = let the screen choose (the first that needs help). `by` — he has pressed its tile, he had stopped
  // at it before, the page has chosen it.
  const [kept, setPicked] = useState<{ id: string; by: 'hand' | 'memory' | 'page' } | null>(null);
  /** The same, with what this very render chooses. */
  let picked = kept;

  const dockInset = useDockInset();
  const scrollTo = useScrollTo(scrollRef, { underStatusBar: !grid });
  const scrollToRef = useRef(scrollTo);
  useEffect(() => {
    scrollToRef.current = scrollTo;
  });

  const detail = useQuery({
    queryKey: qk('studentWork', 'getHomework', assignmentId),
    queryFn: ({ signal }) => api.studentWork.getHomework(assignmentId, { signal }),
    // The start button is off while the AI check is reported as switched off: keep asking.
    refetchInterval: (query) => (live && query.state.data && !query.state.data.aiCheckAvailable ? UNAVAILABLE_RECHECK_MS : false),
  });
  const data = detail.data;
  const { isStale } = detail;

  // The lesson that is on, one entry with its tab and with the page of a number: a number handed in there says so here, whether «Занятие» was
  // opened or not. Nothing on the page waits for it, and reading it tells nobody that he is in class.
  const lesson = useQuery({ queryKey: qk('studentWork', 'getLiveLesson'), queryFn: ({ signal }) => api.studentWork.getLiveLesson({ signal }) });
  const lessonStale = lesson.isStale;

  // `404 homeworkNotFound`: an unknown id, or a homework the teacher has cancelled — also when it is
  // discovered by an upload, a check start or a poll. The list is the place to land on (00 §3.3).
  const [reportedGone, setReportedGone] = useState(false);
  const leave = useCallback(() => setReportedGone(true), []);
  const gone = reportedGone || hasErrorCode(detail.error, 'homeworkNotFound');
  const left = useRef(false);
  useEffect(() => {
    // Only while this screen is in front: a 404 that arrives while the student is on another tab or in
    // the photo viewer (a realtime re-read, a request that was still in flight) must not pull them here.
    if (!gone || !live || left.current) return;
    left.current = true;
    queryClient.removeQueries({ queryKey: qk('studentWork', 'getHomework', assignmentId) });
    // The teacher cancelled it (a server-side change): a list read already on its way is kept.
    void refreshQueries(queryClient, { queryKey: qk('studentWork', 'listHomeworks') });
    void refreshQueries(queryClient, { queryKey: qk('studentStudy', 'getHomeworkDeadlines') });
    // `open`, not `replace`: this page lies over the tabs, whatever page it was opened from. Opening a tab root takes it
    // away, selects «дз» and puts `?gone=1` on the one list there.
    navigation.open({ screen: 'student.homeworks', gone: true });
  }, [assignmentId, gone, live, navigation, queryClient]);

  // The row he has pressed said «проверено»: the result has come while he was elsewhere, and he has not heard it. Asked as the page
  // opens, before the bell is told that it has been read.
  const isChecked = useHomeworkNews().get(assignmentId)?.isChecked === true;
  const [unheard] = useState(isChecked);
  // The bell does not call to what is open before the eyes, a result that comes meanwhile included.
  useReadHomeworkNews(assignmentId, live && data !== undefined && !gone);

  const latestCheck = data?.assignment.latestCheck ?? null;
  const { records, asking } = useReadCheckRecords(assignmentId, data?.assignment);
  // On a phone that has not seen this check yet the page waits for what the teacher has marked since: for a second it said «Проверит
  // учитель: 218» of a number he had looked at, and jumped up a line under the finger (Саша). Not for long, and not once it is drawn.
  const [isDrawn, setIsDrawn] = useState(false);
  const holds = data !== undefined && !isDrawn && asking;
  if (data !== undefined && !isDrawn && !asking) setIsDrawn(true);
  useEffect(() => {
    if (!holds) return;
    const timer = setTimeout(() => setIsDrawn(true), MARKS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [holds]);
  const noteAskedNumber = useNoteAskedNumber(assignmentId);
  const change = useHomeworkChange(assignmentId);

  // «Сдать фото» under the page opens the camera, and the shot lands in a card below its edge: the page goes there by itself. In a
  // homework that is done the button comes with the photo, at the end of the page: it is brought out from under the dock.
  const photosRef = useRef<ViewInstance>(null);
  const byButton = useRef(false);
  const [arrival, setArrival] = useState<{ n: number; byButton: boolean }>({ n: 0, byButton: false });
  // Until it is read: «Домашнее задание» — the name of its section already stands in the link above.
  const { title, subtitle } = data ? homeworkTitles(data.assignment, dict.common) : { title: m.studentWork.homework.titleLoading, subtitle: undefined };
  const photos = useHomeworkPhotos({
    assignmentId,
    title: data ? title : undefined,
    photos: data?.assignment.photos ?? [],
    check: latestCheck,
    maxPhotos: data?.limits.maxPhotosPerAssignment ?? 0,
    onAdded: () => {
      const pressed = byButton.current;
      byButton.current = false;
      setArrival(({ n }) => ({ n: n + 1, byButton: pressed }));
    },
  });

  const t = dict.student.check;
  const copy = m.studentWork.check;
  /** The line of a check that has ended; null — every verdict of it has been overruled since. */
  const outcomeOf = (ended: StudentCheckDto): { tone: CheckSummary['tone'] | 'error'; text: string; lines?: CheckSummary['lines']; counted?: boolean } | null => {
    if (ended.status === 'FAILED') return { tone: 'error', text: checkErrorText(ended.errorCode, dict.student.checkErrors) };
    // What the device remembers of it: the bell says the same, a number given after the hand-in could not be in its photos, and one
    // that waits for the teacher since an earlier hand-in still does.
    const record = records.find((entry) => entry.id === ended.id);
    if ((record ?? ended).results.length === 0) return { tone: 'warning', text: copy.noneFound };
    const words = { correct: copy.correct, counted: copy.counted, redo: copy.redo, broken: copy.broken, teacher: copy.teacher, missing: copy.missing, left: copy.left, more: copy.more };
    const summary = record ? checkSummary(record.results, record.numbers, words, record.askedId) : null;
    // The last of the numbers handed in one by one is not the whole result: the bell ends it so, too.
    if (!summary || !data || !isHomeworkCompleted(data.assignment)) return summary;
    const { done } = m.shell.notifications;
    return { ...summary, text: `${summary.text}\u00a0· ${done}`, lines: [...summary.lines, { tone: 'GREEN', text: capitalized(done) }] };
  };

  const settling = isSettling(latestCheck, photos.sent.length, detail.isFetching);
  // The verdicts of a check come with its marks: until those have been read, the ones before it stand on the cards.
  const verdicts = useKeptVerdicts(assignmentId, settling ? null : latestCheck);
  /** Photos that a running check does not have. */
  const others = photos.toHandIn > 0;
  const check = useHomeworkCheck({
    assignmentId,
    check: latestCheck,
    loaded: data !== undefined,
    settling,
    photos: photos.toHandIn,
    others,
    live,
    outcomeOf: (ended) => outcomeOf(ended)?.text ?? null,
    onGone: leave,
  });

  const nowMs = useServerNow(data ? serverClockOffset(data.serverNow, detail.dataUpdatedAt) : 0);
  const assignment = data?.assignment;
  const completed = assignment !== undefined && isHomeworkCompleted(assignment);
  // The site's topic order (main topic first): the strip and «Все номера» keep it inside each status group.
  const numbers = assignment
    ? numbersByTopic(assignment.topicId, assignment.numbers).map((number) => ({ id: number.homeworkNumberId, number: number.number, status: number.status }))
    : [];
  const linkedId = initialNumber ? (numbers.find((number) => number.number === initialNumber)?.id ?? null) : null;
  // The question that has not gone yet: looked for once, as the homework opens. Sent meanwhile, it does not take the card away.
  const [knownDraftId, setKnownDraftId] = useState<string | null | undefined>(undefined);
  const looksForDraft = knownDraftId === undefined && assignment !== undefined;
  // Counted in this very render: the first choice of the number is made in it.
  const draftedId = looksForDraft ? newestDraftId(numbers.map((number) => number.id), getPendingStudentNote) : (knownDraftId ?? null);
  if (looksForDraft) setKnownDraftId(draftedId);

  // A failed check whose photos still wait is said on every visit: nothing else on the page tells that they were not checked.
  const failedWaiting = latestCheck?.status === 'FAILED' && photos.waiting.length > 0;
  const running = isCheckRunning(latestCheck?.status) || settling;
  const { ended, newsId, cameForId, rereading, close } = useCheckResult({
    assignmentId,
    check: latestCheck,
    loaded: data !== undefined,
    reading: detail.isFetching,
    running,
    failedWaiting,
    completed,
    checked,
    live,
  });
  // The number the result is about is open under it. The link's own number and the student's choice count for more.
  const [focused, setFocused] = useState<{ checkId: string | null; id: string | null }>({ checkId: null, id: null });
  if (cameForId !== focused.checkId) {
    const id = latestCheck && linkedId === null && picked?.by !== 'hand' ? resultFocusId(numbers, latestCheck.results) : null;
    setFocused({ checkId: cameForId, id });
    if (id !== null) {
      picked = { id, by: 'page' };
      setPicked(picked);
    }
  }
  // The number he had stopped at: over the draft that waits and the page's own choice, not over a link's number, nor a result he comes for or
  // has not heard yet. Taken up again when another copy of the page has it changed.
  const [resumed, setResumed] = useState<string | undefined>(undefined);
  if (assignment && resumed !== stoppedAt) {
    setResumed(stoppedAt);
    const inIt = stoppedAt !== undefined && numbers.some((number) => number.id === stoppedAt);
    if (inIt && picked?.id !== stoppedAt && linkedId === null && !checked && !unheard) {
      picked = { id: stoppedAt, by: 'memory' };
      setPicked(picked);
    }
  }
  const numberTold = useRef(onNumber);
  useEffect(() => {
    numberTold.current = onNumber;
  });
  // Whoever comes for a number, or for a result, has stopped at it.
  const cameTo = linkedId ?? focused.id;
  useEffect(() => {
    if (cameTo !== null) numberTold.current?.(cameTo);
  }, [cameTo]);

  // The line comes before his eyes — not out from under the words he is typing: then the page stays where it is.
  const resultRef = useRef<ViewInstance>(null);
  const shownNews = ended !== null && ended.id === newsId ? newsId : null;
  const blockGap = grid ? theme.space.md : theme.space.block;
  useEffect(() => {
    if (shownNews === null) return;
    // The frame draws the line right after this commit (`parts`).
    const timer = setTimeout(() => {
      if (isTyping()) stayUnder(scrollRef.current, resultRef.current, blockGap);
      else scrollToRef.current('top');
    }, 0);
    return () => clearTimeout(timer);
  }, [blockGap, scrollRef, shownNews]);

  // A press on a tile shows the statement of the number, not the button it lay under. Once per press.
  const numbersRef = useRef<ViewInstance>(null);
  const statementRef = useRef<ViewInstance>(null);
  const showUntil = useRef(0);
  const revealUntil = useRef(0);
  const showUnder = useShowUnder(scrollRef, { underStatusBar: !grid });
  const bringIntoSight = useBringIntoSight(scrollRef, { underStatusBar: !grid });
  const showUnderRef = useRef(showUnder);
  useEffect(() => {
    showUnderRef.current = showUnder;
  });
  /** How much of the page's end lies under the dock: nothing where a button is pinned over it, or in a panel. */
  const covered = grid || !completed || running ? 0 : dockInset;
  useEffect(() => {
    if (arrival.n === 0) return;
    // After the thumbnails have their place in the card: the page is as long as it will be.
    const timer = setTimeout(() => {
      if (isTyping()) return;
      if (arrival.byButton) scrollToRef.current(photosRef.current);
      else if (completed) showUnderRef.current(photosRef.current, photosRef.current, covered);
      // Added by the plus: under the photos a check has taken the new one lay behind the button.
      else bringIntoSight(photosRef.current, photosRef.current, covered);
    }, 0);
    return () => clearTimeout(timer);
    // Once per arrival: what else changes on the page does not move it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrival]);
  // He has come for the result: the number it is about is seen with its whole statement, not with the button that covered it (Артём).
  // Whoever opens the page from the list finds it at its top: brought to the statement in the same way it had lost «‹ Домашние задания» and
  // half of its name on a small phone, and nobody knew where he was (round 5, tried and taken back).
  const reveal = () => {
    if (!isTyping()) bringIntoSight(statementRef.current, numbersRef.current, covered);
  };
  const revealRef = useRef(reveal);
  useEffect(() => {
    revealRef.current = reveal;
  });
  // Not before the page is drawn: there would be nothing to bring into sight.
  const cameForDrawn = holds ? null : cameForId;
  useEffect(() => {
    if (cameForDrawn === null) return;
    revealUntil.current = Date.now() + STATEMENT_SETTLE_MS;
    const timer = setTimeout(() => revealRef.current(), AT_TOP_MS);
    return () => clearTimeout(timer);
  }, [cameForDrawn]);
  // The window has become wider or narrower, and the page is drawn anew from its top: the card of the number he has chosen, or was
  // writing a question under, comes back into sight. Without a choice of his own the page stands at its top, as whenever it opens.
  const drawnAs = useRef(grid);
  const own = picked !== null && picked.by !== 'page';
  useEffect(() => {
    if (drawnAs.current === grid) return;
    drawnAs.current = grid;
    if (!own) return;
    revealUntil.current = Date.now() + AT_TOP_MS + STATEMENT_SETTLE_MS;
    const timer = setTimeout(() => revealRef.current(), AT_TOP_MS);
    return () => clearTimeout(timer);
    // Once per change of the window: another number picked meanwhile is brought into sight by its own press.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid]);
  const choose = (id: string) => {
    setPicked({ id, by: 'hand' });
    onNumber?.(id);
  };
  const pick = (id: string) => {
    choose(id);
    revealUntil.current = 0;
    showUntil.current = Date.now() + STATEMENT_SETTLE_MS;
  };

  // Back on the screen (another tab, the photo viewer, the background): statuses and the batch may have
  // changed meanwhile, and a check that is still running resumes its polling by itself.
  // Server-side changes: a read already on its way (a realtime re-read) is kept, not cancelled.
  useOnReturn(live, () => {
    if (isStale) void refreshQueries(queryClient, { queryKey: qk('studentWork', 'getHomework', assignmentId), exact: true });
    if (lessonStale) void refreshQueries(queryClient, { queryKey: qk('studentWork', 'getLiveLesson'), exact: true });
  });

  const pull = usePullRefresh([detail]);
  const { refreshing } = pull;
  const refresh = () => {
    check.retryPoll();
    pull.refresh();
  };

  // The file is named by the main topic alone: a list of topics makes a poor file name.
  const tasks = useHomeworkTasksPdf(assignmentId, assignment ? homeworkLabel(assignment, dict.common) : title);

  const photosTitle = numbers.length > 1 ? m.studentWork.photos.titleAll : m.studentWork.photos.titleOne;
  const sentAt = running ? (latestCheck?.createdAt ?? null) : null;
  const photoWindows = useHomeworkPhotoWindows({ state: photos, title: photosTitle, sentAt, handingIn: check.starting, gallery: assignment?.photoGallery });

  const used = picked?.by === 'hand' || theoryOpen || fold.open || photoWindows.isOpen;
  const usedRef = useRef(onUsed);
  useEffect(() => {
    usedRef.current = onUsed;
  });
  useEffect(() => {
    if (used) usedRef.current?.();
  }, [used]);

  // What the page would show, whether it is drawn or not: its item of the lesson is followed.
  const selectedId = pickFocusNumberId(numbers, picked?.id ?? linkedId ?? draftedId);
  const lessonItem = liveItemOf(lesson.data?.active, selectedId ?? undefined, nowMs);
  useLessonChecks(lesson.data?.active && lessonItem ? { lessonId: lesson.data.active.lessonId, items: [lessonItem] } : null, live);

  let body;
  let footer: ReactNode = null;
  /** The number on the card. */
  let selected: StudentHomeworkNumberDto | undefined;
  if (data && assignment && !gone && !rereading && !holds) {
    const deadline = deadlineCaption(assignment.deadlineAt, completed, nowMs, locale, m.common.deadline, zone, { withTime: true });
    const daysLeft = homeworkUrgency(assignment.deadlineAt, completed, nowMs, zone);
    // The number the screen chose itself is kept as well, from the first settled read on: the check that marks it solved
    // must not swap the card — and move the verdicts under it — while the student reads.
    if (selectedId !== null && picked?.id !== selectedId && !detail.isFetching) setPicked({ id: selectedId, by: 'page' });
    selected = assignment.numbers.find((number) => number.homeworkNumberId === selectedId);
    const manyTopics = topicCount(assignment.numbers) > 1;
    const refreshFailure = refreshFailureOf(detail);

    const untouched = latestCheck === null && assignment.photoGallery.total === 0;
    const mistakes = Math.min(assignment.mistakesCount, assignment.solvedCount);
    // Everything he sees on the page, wherever it lies: with a photo there the button never asks for another one (the plus does), and
    // it never leaves one out without a word.
    const attached = photos.toHandIn;
    // Everything that is left is with the teacher: no deadline calls to him, and no mint button.
    const teachers = running ? null : leftToTeacher(assignment.numbers, records);
    const allWithTeacher = teachers?.all === true && attached === 0 && !check.starting;
    const withTeacher = format(m.studentWork.lesson.withTeacher, { n: teachers?.ids.size ?? 0 });
    const fact = homeworkFact({
      changedAt: change?.at ?? null,
      handedInAt: latestCheck?.createdAt ?? null,
      completed,
      untouched,
      attached,
      withTeacher: allWithTeacher ? 0 : (teachers?.ids.size ?? 0),
      mistakes,
    });
    const words = m.studentWork.homework;
    const outcome = ended ? outcomeOf(ended) : null;
    const caption =
      fact === 'changed'
        ? change?.text
          ? format(words.changed, { changes: heldChanges(change.text) })
          : words.changedDeadline
        : fact === 'solvedBefore'
          ? words.solvedBefore
          : fact === 'withTeacher'
            ? withTeacher
          : // The line over it names such numbers in other words: «не с первого раза».
            fact === 'withMistakes' && !outcome?.counted && mistakesOutOfSight(numbers.length, grid)
            ? format(words.withMistakes, { n: mistakes })
            : undefined;
    // «Сдавать ничего не нужно» of a done one: where its marks are from does not matter any more.
    // Handed in, it is not late any more: «просрочено 3 дня» in red stood over a homework that had just gone (Кирилл). «Проверяется…» is
    // said when it is with them, not before.
    const onItsWay = running ? t.running : check.starting ? dict.schedule.card.requestingJoin : null;
    const isCalm = onItsWay !== null || allWithTeacher;
    const hints = homeworkHints(deadline.attention && !isCalm, completed ? null : marksOrigin(assignment));
    const hintWords = {
      overdue: words.overdue,
      oldMarks: words.oldMarks,
      oldMarksToo: m.common.numbers.oldMarks,
      oldMarksUnsent: words.oldMarksUnsent,
      status: dict.student.homework.statusHint,
    };
    const missing = running || latestCheck === null || selectedId === null ? null : missingKind(records.find((record) => record.id === latestCheck.id), selectedId);

    const step = handInStep({ running, attached, completed });
    const uploadsWait = photos.limit.waiting && photos.unsent.length > 0;
    const button = step ? (
      <HomeworkCheckBlock
        step={step}
        attached={attached}
        others={others}
        photos={photos}
        check={check}
        uploadsWait={uploadsWait}
        quiet={allWithTeacher}
        available={data.aiCheckAvailable}
        onTakePhoto={() => {
          byButton.current = true;
          photos.source.openSheet();
        }}
        onStart={() => {
          noteAskedNumber(selectedId);
          check.start();
        }}
      />
    ) : null;
    footer = step === 'optional' ? null : button;

    body = (
      <>
        {/* The cached homework stays on screen when a refresh fails: say so instead of replacing it. */}
        {refreshFailure ? (
          <Notice tone="error" text={errorText(refreshFailure.error, m.studentWork.homework.refreshFailed)} testID="homework-refresh-error" />
        ) : null}
        {tasks.error ? (
          <Notice tone="error" text={tasks.error} onDismiss={tasks.dismissError} dismissLabel={m.common.actions.close} testID="homework-pdf-error" />
        ) : null}

        {outcome && ended ? (
          <View ref={resultRef} collapsable={false}>
            <CheckResultNotice
              tone={outcome.tone}
              text={outcome.text}
              lines={outcome.lines}
              onDismiss={close}
              onOpen={pick}
              // A check that ends on this page is spoken by `useHomeworkCheck`, and the line that stands there from the visit before
              // is no news: spoken is the one he came for, the one he has not heard yet, and the one whose photos wait.
              announcement={ended.id === cameForId || ((failedWaiting || unheard) && ended.id !== newsId) ? outcome.text : null}
              testID="homework-check-result"
            />
          </View>
        ) : null}

        {numbers.length > 0 ? (
          <View ref={numbersRef} collapsable={false}>
            <Card style={styles.numbers} testID="homework-numbers">
              <NumbersOverview
                numbers={numbers}
                selectedId={selectedId}
                onSelect={pick}
                namedIds={ended?.results.map((result) => result.homeworkNumberId)}
                waitingIds={teachers?.ids}
                waitingSaid={onItsWay === null && allWithTeacher ? 'aside' : fact === 'withTeacher' ? 'caption' : null}
                // «Все номера решены» says it already: no «выполнено» beside it.
                aside={completed ? undefined : (onItsWay ?? (allWithTeacher ? withTeacher : deadline.text))}
                asideTone={isCalm ? 'muted' : deadlineTone(deadline.attention, daysLeft)}
                caption={caption}
                captionTone={fact === 'withMistakes' || fact === 'withTeacher' ? 'muted' : 'strong'}
                grid={grid}
                testID="homework-overview"
              />
              {/* About the deadline or the marks of this card, so inside it: nothing stands above a card (98 §3.2). */}
              <View style={styles.hints} testID="homework-hint">
                {hints.map((hint) => (
                  <Text key={hint} variant="small" color="textMuted">
                    {hintWords[hint]}
                  </Text>
                ))}
              </View>
            </Card>
          </View>
        ) : null}

        <KeptRoom
          card={
            selected ? (
              <HomeworkNumberCard
                // Another number must not carry this one's unsaved draft.
                key={selected.homeworkNumberId}
                number={selected}
                notesEnabled={data.notesEnabled}
                noteMaxLength={data.limits.noteMaxLength}
                kept={verdicts[selected.homeworkNumberId]}
                earlier={isEarlierVerdict(verdicts[selected.homeworkNumberId], latestCheck, check.starting)}
                looked={isLookedAt(records, selected.homeworkNumberId, selected.status)}
                missing={missing && latestCheck ? { kind: missing, at: latestCheck.createdAt } : null}
                newPhotos={attached > 0 || check.starting}
                seenAll={hasSeenChecks(assignment.photoGallery, records)}
                ofOtherWork={isMarkOfOtherWork(records, selected.homeworkNumberId, selected.status)}
                lessonItem={lessonItem}
                statementRef={statementRef}
                onStatementLayout={() => {
                  if (Date.now() < showUntil.current) showUnder(statementRef.current, numbersRef.current, covered);
                  else if (Date.now() < revealUntil.current) reveal();
                }}
                topicTitle={manyTopics ? selected.topicTitle : null}
                nowMs={nowMs}
                // The number he is writing under is his choice, whoever had opened it.
                onNoteFocus={() => {
                  if (selectedId === null) return;
                  choose(selectedId);
                  openNoteOf(selectedId);
                }}
                noteOpen={askedOf.has(selected.homeworkNumberId)}
                onOpenNote={() => openNoteOf(selected?.homeworkNumberId ?? '')}
                // Once a photo is there, or a solution is with them, it is no news how it is done: over «10 из 10» it read as if they had not come.
                notebook={completed || running || check.starting || attached > 0 ? null : firstHandIn ? 'said' : 'hint'}
                oneByOne={numbers.length > 1}
              />
            ) : null
          }
        >
          <View ref={photosRef} collapsable={false}>
            <Card style={styles.work}>
              <HomeworkPhotosBlock
                state={photos}
                windows={photoWindows}
                maxPhotos={data.limits.maxPhotosPerAssignment}
                title={photosTitle}
                sentAt={sentAt}
                handingIn={check.starting}
                waitSaid={step === 'photo' || (uploadsWait && !running)}
                buttonSays={saysPreparing(step)}
              />
              {step === 'optional' ? button : null}
              <HomeworkSentPhotos
                gallery={assignment.photoGallery}
                running={running && photos.sent.length > 0}
                fold={fold}
                onFold={setFold}
                onOpen={photoWindows.openChecked}
                reveal={scrollTo}
              />
            </Card>
          </View>
        </KeptRoom>
      </>
    );
  } else if (isLoadFailed(detail) && !gone) {
    body = <LoadFailure query={detail} testID="homework-error" />;
  } else {
    body = <LoadingState variant="cards" accessibilityLabel={m.common.a11y.loading} testID="homework-loading" />;
  }

  // The book opens the theory of the number on the card: it had opened the one file of the homework, whatever stood there (Саша). Of a
  // topic without a file it says so, over the files of the others. Closed, the file leaves the student at the number he was reading about.
  const theory = assignment && !gone ? theoryTopics(assignment.topicId, assignment.numbers) : [];
  const { opens, absent } = theoryOfNumber(theory, selected);
  const openTheory = ({ topicTitle, file }: (typeof theory)[number]) => navigation.openFiles([file], { title: topicTitle });
  const buttonVariant = grid ? 'circle' : 'glass';

  const drawn: HomeworkDetailParts = {
    assignmentId,
    title,
    subtitle,
    longTitle: title.length > LONG_TITLE || (subtitle === undefined && assignment !== undefined && topicCount(assignment.numbers) > 1),
    action:
      assignment && !gone ? (
        <View style={styles.actions}>
          {theory.length > 0 ? (
            <IconButton
              icon="bookOpen"
              variant={buttonVariant}
              accessibilityLabel={opens ? format(dict.student.homework.theoryForTopic, { topic: opens.topicTitle }) : dict.student.homework.theory}
              onPress={() => (opens ? openTheory(opens) : setTheoryOpen(true))}
              testID="homework-theory"
            />
          ) : null}
          <IconButton
            icon="download"
            variant={buttonVariant}
            accessibilityLabel={dict.student.homework.downloadTasks}
            loading={tasks.pending}
            onPress={tasks.download}
            testID="homework-download-tasks"
          />
        </View>
      ) : null,
    body,
    footer,
    refreshing,
    refresh,
  };
  // Before the screen is painted: the frame beside this one draws them in the same breath.
  useLayoutEffect(() => {
    parts.set(drawn);
  });
  useLayoutEffect(() => () => parts.set(null), [parts]);

  return (
    <>
      {photoWindows.windows}
      <ActionSheet
        visible={theoryOpen}
        title={absent === null ? dict.student.homework.theory : format(m.studentWork.homework.noTheoryForTopic, { topic: absent })}
        actions={theory.map((topic) => ({
          key: topic.topicId,
          label: format(dict.student.homework.theoryForTopic, { topic: topic.topicTitle }),
          icon: 'bookOpen',
          onPress: () => openTheory(topic),
        }))}
        onClose={() => setTheoryOpen(false)}
        testID="homework-theory-sheet"
      />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  numbers: { gap: t.space.sm },
  hints: { gap: t.space.xxs },
  work: { gap: t.space.md },
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
}));
