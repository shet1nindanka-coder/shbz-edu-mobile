import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { errorText, isNotFoundError, qk, useApi } from '@/api';
import type { AttendanceStatus, JoinDecision, LessonBoardItem, LessonBoardModel, LessonBoardParticipant, LessonItemResult, ParticipantPlanRequest } from '@/api/types';
import { POLLING } from '@/api/types/limits';
import { lastPlanRequest, notePlanRequested } from '@/components/lessons';
import { useRetryWait } from '@/components/retry-wait';
import type { PendingMark, PendingMarks } from '@/domain/lesson-pending-marks';
import { serverClockOffset } from '@/domain/server-clock';
import { format, useI18n } from '@/i18n';

import { noteEditWish } from '../shared/edit-answer';
import { dropLesson, invalidateAroundLesson, refreshAroundLesson, untilReadAgain } from '../shared/invalidate';
import { countReady, planSignature, planStateOf, statusRowsOnBoard } from '../shared/plan-state';
import { usePlanProgressObservers } from '../shared/use-plan-progress-observers';
import { useAppNavigation, useRefetchOnFocus, useScreenLive, useStillHere } from '@/navigation';
import { useNowTick } from '@/services/clock';
import { mergeQueryData, refreshQueries } from '@/services/query';
import {
  hasScheduleMovedOn,
  markParticipantPending,
  nextScheduleRefreshDelay,
  patchBoardItem,
  patchParticipant,
  replaceParticipantItems,
  setIdsOf,
  shownAttendance,
  type PendingAttendance,
  withNumbers,
  withoutJoinRequest,
  withoutNumber,
  withPendingMarks,
  type SetIds,
} from './board-logic';

export type BoardNotice = { tone: 'success' | 'error'; text: string };

/** What one participant is busy with (its set-editing controls are disabled meanwhile). */
export type ParticipantBusy = 'items' | 'regenerate';

/** The toast shown for 5 s after a number was removed: enough to re-send the previous set. */
export type UndoRemoval = { participantId: string; homeworkNumberId: string; previous: SetIds; label: string };

const UNDO_REMOVE_MS = 5000;

/** The minutes of the board («осталось 67 из 90 мин», «12 мин без сдач») lag behind by no more than this (96 R5). */
const BOARD_TICK_MS = 15_000;

/** A fresh board was asked for and has not come: the same signature is asked for again not sooner than this. */
const STALE_REFRESH_RETRY_MS = 40_000;

/** Every number of a set, as `saveLessonItems` takes what the board has seen (`known`). */
const allIdsOf = (ids: SetIds): string[] => [...ids.mainIds, ...ids.extraIds];

/**
 * Data and actions of the lesson board (docs/spec/05-teacher-lessons-plans.md §1.3, §3.3–§3.8, §5; 95-sync-lessons
 * §2.4.8): the board query, the two polls (plan status every 2 s while a plan is being built; the fingerprint of the
 * board right after opening and every 15 s while the lesson runs), the schedule timers and every mutation with its
 * cache updates.
 */
export function useLessonBoard(lessonId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const stillHere = useStillHere();
  const { dict, m, zone } = useI18n();
  const t = dict.planner.lessonBoard;
  const sb = dict.schedule.board;
  const boardKey = qk('planner', 'getLessonBoard', lessonId);

  // The teacher's own marks: a board read that left before the server wrote one is shown with the mark on top — by the
  // server's clock, so it also holds against a read that was sent earlier and arrives later.
  const [pendingMarks, setPendingMarks] = useState<ReadonlyMap<string, PendingMark>>(() => new Map());
  // The port drops the confirmed marks from the map it is given: a copy, so rendering changes no state.
  const withMarks = useCallback((model: LessonBoardModel) => withPendingMarks(model, new Map(pendingMarks) satisfies PendingMarks), [pendingMarks]);
  // Opening the board runs the lazy finalisation of this lesson on the server, so it is always re-read.
  const board = useQuery({
    queryKey: boardKey,
    queryFn: () => api.planner.getLessonBoard(lessonId),
    refetchOnMount: 'always',
    select: withMarks,
  });
  // The board stays mounted under the screens it opens (a new homework draft, the photo viewer): what went
  // stale meanwhile is re-read when it comes back (00 §2.3 "refetch on focus" — the realtime fallback).
  useRefetchOnFocus([board]);
  // The two polls below run only while the board is on screen and the app is in the foreground.
  const screenLive = useScreenLive();
  const data = board.data;
  const refetchBoard = board.refetch;
  /**
   * A re-read asked for by the server side (the live signature moved, the schedule timer fired): unlike
   * `refetchBoard` it never cancels a read in flight — that read was most likely started by the realtime
   * event behind the same change — and is followed by one more read instead. `refetchBoard` stays for the
   * teacher's own actions, where cancelling a read older than the write protects the patched board.
   */
  const refreshBoard = useCallback(
    () => void refreshQueries(queryClient, { queryKey: qk('planner', 'getLessonBoard', lessonId), exact: true }),
    [queryClient, lessonId],
  );
  const boardUpdatedAt = board.dataUpdatedAt;
  const boardFetching = board.isFetching;

  // ───────────────────────────── freshness: the fingerprint of the board ─────────────────────────────

  const isLive = data?.status === 'ACTIVE';
  const live = useQuery({
    queryKey: qk('planner', 'getLessonLive', lessonId),
    queryFn: () => api.planner.getLessonLive(lessonId),
    // Once right after opening, whatever the status — a board restored from the cache may be old — and every 15 s while
    // the lesson runs: a live event could have been lost.
    enabled: data !== undefined && screenLive,
    refetchInterval: isLive && screenLive ? POLLING.lessonLiveMs : false,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const boardSignature = data?.signature;
  const liveSignature = live.data?.signature;
  const liveUpdatedAt = live.dataUpdatedAt;
  const asked = useRef<{ signature: string; at: number }>({ signature: '', at: 0 });

  useEffect(() => {
    if (liveSignature === undefined || boardSignature === undefined || liveSignature === boardSignature || boardFetching) return;
    // The board that was read after this poll knows better.
    if (liveUpdatedAt < boardUpdatedAt) return;
    const now = Date.now();
    if (asked.current.signature === liveSignature && now - asked.current.at < STALE_REFRESH_RETRY_MS) return;
    asked.current = { signature: liveSignature, at: now };
    refreshBoard();
  }, [liveSignature, liveUpdatedAt, boardSignature, boardUpdatedAt, boardFetching, refreshBoard]);

  // One clock for the time left, stale plans, idle students and "N min ago": the device clock corrected by the server's —
  // by the later of the two answers that carry it. `boardUpdatedAt` is the time of the last real read: local patches
  // keep it (see `patchBoard`).
  const deviceNow = useNowTick(BOARD_TICK_MS);
  const clockOffset = liveUpdatedAt > boardUpdatedAt ? serverClockOffset(live.data?.serverNow, liveUpdatedAt) : serverClockOffset(data?.serverNow, boardUpdatedAt);
  const now = deviceNow + clockOffset;
  /** Device time of the latest local patch of the cached board (the poll guard below needs it). */
  const patchedAt = useRef(0);

  const [notice, setNotice] = useState<BoardNotice | null>(null);
  const [busy, setBusy] = useState<Record<string, ParticipantBusy>>({});
  const [savingItemIds, setSavingItemIds] = useState<readonly string[]>([]);
  const [itemErrors, setItemErrors] = useState<Record<string, string>>({});
  const [undo, setUndo] = useState<UndoRemoval | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // One countdown per rate-limit bucket: create + regenerate (10 / 60 s), set saves (60 / 60 s),
  // result marks (240 / 60 s), and the lesson itself (schedule, finish, delete: 30 / 60 s each).
  const planWait = useRetryWait();
  const itemsWait = useRetryWait();
  const resultWait = useRetryWait();
  const lessonWait = useRetryWait();

  const patchBoard = useCallback(
    (update: (current: LessonBoardModel) => LessonBoardModel) => {
      // The fetch time stays as it was: the board clock pairs it with `serverNow` of that fetch.
      mergeQueryData<LessonBoardModel>(queryClient, boardKey, update);
      patchedAt.current = Date.now();
    },
    // The key is rebuilt on every render from the same strings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryClient, lessonId],
  );

  /** Everything else that shows this lesson: the list, the schedule, the student card's "Lessons" tab. */
  const invalidateAround = useCallback(() => invalidateAroundLesson(queryClient), [queryClient]);

  const fail = useCallback(
    (error: unknown, fallback: string) => {
      setNotice({ tone: 'error', text: errorText(error, fallback) });
      // A participant, an item or the whole lesson that is gone (404), or a set that changed under the
      // teacher (409): show what is really there now.
      void refetchBoard();
    },
    [refetchBoard],
  );

  // ───────────────────────────── plan generation poll ─────────────────────────────

  const participants = data?.participants;
  const pendingCount = participants ? participants.filter((participant) => planStateOf(participant, now, lastPlanRequest(participant)).pending).length : 0;
  const polling = pendingCount > 0;

  const status = useQuery({
    queryKey: qk('planner', 'getLessonStatus', lessonId),
    queryFn: () => api.planner.getLessonStatus(lessonId),
    enabled: polling && screenLive,
    refetchInterval: polling && screenLive ? POLLING.planStatusBoardMs : false,
    // A failed poll is ignored: the next tick tries again.
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const statusData = status.data;
  const statusUpdatedAt = status.dataUpdatedAt;

  useEffect(() => {
    if (!polling || !participants || !statusData || boardFetching) return;
    // A status older than the board describes the past (e.g. the moment before an accepted "Retry").
    if (statusUpdatedAt < Math.max(boardUpdatedAt, patchedAt.current)) return;
    // The status endpoint also lists a participant whose student moved to another teacher; the board
    // hides it (§0.4), so only rows of participants the board shows are compared — otherwise the two
    // signatures would differ on every tick and the board would be re-read every 2 seconds.
    const rows = statusRowsOnBoard(
      statusData.participants,
      participants.map((participant) => participant.id),
    );
    // A server-side change: `refreshBoard` (not `refetchBoard`), so a realtime read that started after this
    // render is never cancelled.
    if (planSignature(rows) !== planSignature(participants)) refreshBoard();
  }, [polling, participants, statusData, statusUpdatedAt, boardUpdatedAt, boardFetching, refreshBoard]);

  // A plan that arrived or failed (seen by the poll, a realtime refresh or a refetch on focus) also changes
  // the lessons list's «подбор идёт», the schedule and the student card's lessons tab. It is a server-side
  // change: re-read around it without cancelling a read in flight.
  const refreshAround = useCallback(() => refreshAroundLesson(queryClient), [queryClient]);
  usePlanProgressObservers(participants, refreshAround);

  // ───────────────────────────── schedule: the status flips by the clock ─────────────────────────────

  const startsAt = data?.startsAt ?? null;
  const finishedAt = data?.finishedAt ?? null;
  const durationMinutes = data?.durationMinutes ?? 0;
  const boardStatus = data?.status ?? null;

  useEffect(() => {
    if (boardStatus === null) return undefined;
    const delay = nextScheduleRefreshDelay({ status: boardStatus, startsAt, durationMinutes, finishedAt }, Date.now() + clockOffset);
    if (delay === null) return undefined;
    const timer = setTimeout(refreshBoard, delay);
    return () => clearTimeout(timer);
  }, [boardStatus, startsAt, durationMinutes, finishedAt, clockOffset, refreshBoard]);

  // Safety net of the timer (a sleeping device does not run timers): every tick compares the schedule
  // with the status the board arrived with.
  useEffect(() => {
    if (boardStatus === null || boardFetching) return;
    if (hasScheduleMovedOn({ status: boardStatus, startsAt, durationMinutes, finishedAt }, Date.now() + clockOffset)) refreshBoard();
    // Only the 15-second tick drives this check: a re-read must never trigger the next one.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceNow]);

  // ───────────────────────────── mutations ─────────────────────────────

  const clearUndo = useCallback(() => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = null;
    setUndo(null);
  }, []);

  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    [],
  );

  const setBusyFor = (participantId: string, value: ParticipantBusy | null) =>
    setBusy((current) => {
      const next = { ...current };
      if (value) next[participantId] = value;
      else delete next[participantId];
      return next;
    });

  const saveSet = useMutation({
    // `known` — every number this board showed: what another leader has added meanwhile is kept, not wiped.
    mutationFn: (input: { participantId: string; ids: SetIds; known: string[]; undo?: UndoRemoval }) =>
      api.planner.saveLessonItems(lessonId, input.participantId, input.ids.mainIds, input.ids.extraIds, input.known),
    onMutate: (input) => {
      setNotice(null);
      setBusyFor(input.participantId, 'items');
    },
    onSuccess: (items, input) => {
      patchBoard((current) => replaceParticipantItems(current, input.participantId, items));
      void queryClient.invalidateQueries({ queryKey: qk('planner', 'listLessons') });
      void queryClient.invalidateQueries({ queryKey: qk('teacherStudents', 'listStudentLessons') });
      if (input.undo) {
        if (undoTimer.current) clearTimeout(undoTimer.current);
        setUndo(input.undo);
        undoTimer.current = setTimeout(() => setUndo(null), UNDO_REMOVE_MS);
      }
    },
    onError: (error) => {
      itemsWait.note(error);
      // `numbersRequired`, `tooManyMain`, `tooManyExtra`, `participantNotFound`, `homeworkAlreadyIssued`,
      // `blockedNumbers`, `saveFailed`.
      fail(error, t.saveItemsFailed);
    },
    onSettled: (_result, _error, input) => setBusyFor(input.participantId, null),
  });
  const mutateSet = saveSet.mutate;

  const removeItem = useCallback(
    (participant: LessonBoardParticipant, item: LessonBoardItem) => {
      clearUndo();
      const previous = setIdsOf(participant.items);
      mutateSet({
        participantId: participant.id,
        ids: withoutNumber(previous, item.homeworkNumberId),
        known: allIdsOf(previous),
        undo: { participantId: participant.id, homeworkNumberId: item.homeworkNumberId, previous, label: format(t.removedFromSet, { n: item.number }) },
      });
    },
    [clearUndo, mutateSet, t.removedFromSet],
  );

  const undoRemoval = useCallback(() => {
    if (!undo) return;
    clearUndo();
    // The re-created row is a new item: reason NEW, no result.
    mutateSet({ participantId: undo.participantId, ids: undo.previous, known: allIdsOf(undo.previous) });
  }, [undo, clearUndo, mutateSet]);

  /** «+ Добавить номер»: the picked numbers go to the end of the chosen part; the whole set is saved. */
  const addNumbers = useCallback(
    (participant: LessonBoardParticipant, homeworkNumberIds: readonly string[], toExtra: boolean) => {
      if (homeworkNumberIds.length === 0) return;
      clearUndo();
      const shown = setIdsOf(participant.items);
      mutateSet({ participantId: participant.id, ids: withNumbers(shown, homeworkNumberIds, toExtra), known: allIdsOf(shown) });
    },
    [clearUndo, mutateSet],
  );

  const regenerate = useMutation({
    mutationFn: (input: { participantId: string; params?: ParticipantPlanRequest }) =>
      api.planner.regenerateParticipant(lessonId, input.participantId, input.params),
    onMutate: (input) => {
      setNotice(null);
      setBusyFor(input.participantId, 'regenerate');
    },
    onSuccess: (accepted, input) => {
      // The stale timer restarts from the moment the server accepted the request. `alreadyRunning`: a pick of
      // this student is already in flight — nothing new was queued, the board just waits for that one.
      notePlanRequested(input.participantId, accepted.planRequestedAt);
      noteEditWish(queryClient, input.participantId, input.params);
      patchBoard((current) => markParticipantPending(current, input.participantId));
      void queryClient.invalidateQueries({ queryKey: qk('planner', 'listLessons') });
    },
    onError: (error, input) => {
      planWait.note(error);
      // `participantNotFound`, `budgetExhausted`, `plannerUnavailable`, `queueFull`, `setFull`,
      // `editInstructionRequired`, `editNeedsItems`: the previous set and error stay as they are. The form says itself why
      // its pick was not taken (`askAi`); the board is only read again.
      if (input.params) void refetchBoard();
      else fail(error, t.regenerateFailed);
    },
    onSettled: (_result, _error, input) => setBusyFor(input.participantId, null),
  });

  /** The AI pick form of a student: null — the pick is accepted, else the words of the refusal (99 §7.6). */
  const askAi = async (participantId: string, params: ParticipantPlanRequest): Promise<string | null> => {
    try {
      await regenerate.mutateAsync({ participantId, params });
      return null;
    } catch (error) {
      return errorText(error, t.regenerateFailed);
    }
  };

  // A fresh click wins over a board read that left before it was saved (93-sync-lessons §2.7.4): every mark
  // emits an event and the board is re-read, and that read used to switch the chip back.
  const [pendingAttendance, setPendingAttendance] = useState<Record<string, PendingAttendance>>({});
  const attendanceOf = useCallback(
    (participant: Pick<LessonBoardParticipant, 'id' | 'attendance'>) => shownAttendance(participant.attendance, pendingAttendance[participant.id], deviceNow),
    [pendingAttendance, deviceNow],
  );
  const forgetPendingAttendance = (participantId: string) =>
    setPendingAttendance((current) => {
      if (!(participantId in current)) return current;
      const next = { ...current };
      delete next[participantId];
      return next;
    });

  // The attendance chip changes at once; a refused mark goes back and says so.
  const attendance = useMutation({
    mutationFn: (input: { participantId: string; value: AttendanceStatus; previous: AttendanceStatus }) =>
      api.planner.setAttendance(lessonId, input.participantId, input.value),
    onMutate: (input) => {
      setNotice(null);
      setPendingAttendance((current) => ({ ...current, [input.participantId]: { value: input.value, since: Date.now() } }));
      patchBoard((current) => patchParticipant(current, input.participantId, { attendance: input.value }));
    },
    onSuccess: (saved, input) => {
      patchBoard((current) => patchParticipant(current, input.participantId, { attendance: saved.attendance }));
      void queryClient.invalidateQueries({ queryKey: qk('teacherStudents') });
    },
    onError: (error, input) => {
      forgetPendingAttendance(input.participantId);
      patchBoard((current) => patchParticipant(current, input.participantId, { attendance: input.previous }));
      setNotice({ tone: 'error', text: errorText(error, m.planner.lessonBoard.attendanceFailed) });
    },
  });

  // «Пустить» / «Отказать» of a late student's request (open lessons, while the lesson runs).
  const decideJoin = useMutation({
    mutationFn: (input: { requestId: string; decision: JoinDecision }) => api.planner.decideJoinRequest(lessonId, input.requestId, input.decision),
    onMutate: () => setNotice(null),
    onSuccess: (_result, input) => {
      patchBoard((current) => withoutJoinRequest(current, input.requestId));
      // An admitted student is a new participant: the board and the schedule's seats are re-read.
      void refetchBoard();
      invalidateAround();
    },
    onError: (error) => {
      lessonWait.note(error);
      // `joinRequestNotFound`, `joinRequestDecided`, `lessonEnded`, `noSeatsLeft`, `joinDecisionFailed`.
      fail(error, sb.joinDecisionFailed);
    },
  });

  // The developer's «Ведущие» (`PUT …/teacher` with the whole list; the first is the primary).
  const leaders = useMutation({
    mutationFn: (teacherIds: string[]) => api.planner.setLessonLeaders(lessonId, teacherIds),
    onMutate: () => setNotice(null),
    onSuccess: () => {
      void refetchBoard();
      invalidateAround();
    },
    onError: (error) => {
      lessonWait.note(error);
      // `tooManyLeaders`, `teacherNotFound`, `lessonNotFound`, `leadFailed`.
      fail(error, sb.leaderFailed);
    },
  });

  const markResult = useMutation({
    mutationFn: (input: { participantId: string; itemId: string; result: LessonItemResult | null }) =>
      api.planner.setItemResult(lessonId, input.participantId, input.itemId, input.result),
    onMutate: (input) => {
      // Optimistic: the traffic light lights up at once, the server catches up. «Не успел» has no time of its own: it
      // does not change the colour, and the silence of the student is not counted from it.
      const markedAt = input.result !== null && input.result !== 'SKIPPED' ? new Date(Date.now() + clockOffset).toISOString() : null;
      setPendingMarks((current) => new Map(current).set(input.itemId, { result: input.result, markedAt, savedAt: null }));
      setSavingItemIds((current) => [...current, input.itemId]);
      const previous = queryClient
        .getQueryData<LessonBoardModel>(boardKey)
        ?.participants.find((participant) => participant.id === input.participantId)
        ?.items.find((item) => item.id === input.itemId);
      patchBoard((current) => patchBoardItem(current, input.participantId, input.itemId, { result: input.result, markedAt }));
      setItemErrors((current) => {
        if (!(input.itemId in current)) return current;
        const next = { ...current };
        delete next[input.itemId];
        return next;
      });
      return { markedAt, previous: previous ? { result: previous.result, studentStatus: previous.studentStatus, markedAt: previous.markedAt } : null };
    },
    onSuccess: (saved, input, context) => {
      const markedAt = context.markedAt;
      // From here on a board read AFTER this moment wins; one that left earlier has not seen the mark.
      setPendingMarks((current) => new Map(current).set(input.itemId, { result: saved.result, markedAt, savedAt: Date.parse(saved.savedAt) }));
      patchBoard((current) => patchBoardItem(current, input.participantId, input.itemId, { result: saved.result, markedAt, studentStatus: saved.studentStatus }));
      // The result is mirrored onto the student's number status and appended to its history.
      invalidateAround();
    },
    onError: (error, input, context) => {
      resultWait.note(error);
      // Nothing was saved: the mark goes back to what it was (the re-read may not get through either).
      setPendingMarks((current) => {
        const next = new Map(current);
        next.delete(input.itemId);
        return next;
      });
      if (context?.previous) {
        const previous = context.previous;
        patchBoard((current) => patchBoardItem(current, input.participantId, input.itemId, previous));
      }
      // The error sits with the number, not at the top of the board; the board is re-read.
      const text = errorText(error, t.saveResultFailed);
      setItemErrors((current) => ({ ...current, [input.itemId]: text }));
      void refetchBoard().then((read) => {
        // A number another leader has taken out leaves the board, and what was said next to it leaves with it.
        const gone = read.data !== undefined && !read.data.participants.some((participant) => participant.items.some((item) => item.id === input.itemId));
        if (gone) setNotice({ tone: 'error', text });
      });
    },
    onSettled: (_result, _error, input) => setSavingItemIds((current) => current.filter((id) => id !== input.itemId)),
  });

  const schedule = useMutation({
    mutationFn: (startsAtIso: string) => api.planner.scheduleLesson(lessonId, startsAtIso),
    onMutate: () => setNotice(null),
    // As «Завершить занятие» below: «Перенести» slides away from a header with the new day. It left the old one standing for a second.
    onSuccess: async (_result, startsAtIso) => {
      const before = queryClient.getQueryData<LessonBoardModel>(boardKey)?.startsAt;
      invalidateAround();
      await untilReadAgain(refetchBoard);
      patchBoard((current) => (current.startsAt === before ? { ...current, startsAt: startsAtIso } : current));
    },
    onError: (error) => {
      lessonWait.note(error);
      // `invalidStartsAt`, `startsAtInPast`, `lessonNotFound`, `alreadyFinished`, `alreadyStarted`, `scheduleFailed`.
      fail(error, t.scheduleFailed);
    },
  });

  const finish = useMutation({
    mutationFn: () => api.planner.finishLesson(lessonId),
    onMutate: () => setNotice(null),
    // Over only when the finished board is here: for a second the old page with the same button was back, as if nothing had happened.
    // Without a connection the lesson is over all the same, so the page says so; its figures come with the read.
    onSuccess: async () => {
      invalidateAround();
      await untilReadAgain(refetchBoard);
      patchBoard((current) => (current.status === 'FINISHED' ? current : { ...current, status: 'FINISHED', joinRequests: [] }));
    },
    onError: (error) => {
      lessonWait.note(error);
      // `lessonNotFound`, `lessonNotActive` (it has ended meanwhile, or has not begun), `finishFailed`.
      fail(error, t.finishFailed);
    },
  });

  // «Отказаться вести» before the start (99 R9: whoever leads an open lesson, the primary leader too): this teacher no longer
  // sees its board — he is taken to the schedule.
  const leave = useMutation({
    mutationFn: () => api.planner.releaseLessonLead(lessonId),
    onMutate: () => setNotice(null),
    onSuccess: () => {
      invalidateAround();
      if (stillHere()) navigation.replace({ screen: 'planner.schedule' });
    },
    onError: (error) => {
      lessonWait.note(error);
      // `releaseClosed` (the lesson has started meanwhile), `lessonNotFound`, `leadFailed`.
      fail(error, t.manage.leaveFailed);
    },
  });

  const remove = useMutation({
    mutationFn: () => api.planner.deleteLesson(lessonId),
    onMutate: () => setNotice(null),
    onSuccess: () => {
      // The cached board is left alone: dropping it now would make this still-mounted screen read the
      // deleted lesson once more and flash "not found" during the transition. The page it leads to never shows it, though.
      dropLesson(queryClient, lessonId, zone);
      invalidateAround();
      // Only from the board itself: a teacher who has left it meanwhile is not moved.
      if (stillHere()) navigation.open({ screen: 'planner.lessons' });
    },
    onError: (error) => {
      lessonWait.note(error);
      // `403 deleteOnlyPrimary` (the «Управление» of the read was stale): its message, and the board is
      // re-read, so the menu offers what this teacher may really do.
      fail(error, t.deleteFailed);
    },
  });

  return {
    board,
    data,
    /** The lesson is gone (deleted, or it now belongs to another teacher). */
    notFound: board.isError && isNotFoundError(board.error),
    now,
    /** Server clock − device clock, ms (the call button of the header appears and leaves by the server's time). */
    clockOffset,
    pendingCount,
    readyCount: participants ? countReady(participants) : 0,
    notice,
    dismissNotice: () => setNotice(null),
    busy,
    savingItemIds,
    itemErrors,
    undo,
    undoRemoval,
    waits: { plan: planWait, items: itemsWait, result: resultWait, lesson: lessonWait },
    removeItem,
    addNumbers,
    /** «Повторить» of a failed plan: the stored request runs once more. */
    regenerate: (participantId: string) => regenerate.mutate({ participantId }),
    askAi,
    attendance,
    /** The mark the chip shows: the server's, or a fresh click the server has not confirmed yet. */
    attendanceOf,
    decideJoin,
    leaders,
    markResult: (participantId: string, itemId: string, result: LessonItemResult | null) => markResult.mutate({ participantId, itemId, result }),
    schedule,
    finish,
    leave,
    remove,
  };
}

export type LessonBoardController = ReturnType<typeof useLessonBoard>;
