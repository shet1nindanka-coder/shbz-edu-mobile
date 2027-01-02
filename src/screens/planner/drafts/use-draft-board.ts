import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { failedActionText, isNetworkError, isNotFoundError, qk, useApi } from '@/api';
import type { HomeworkPlanBoardModel, HomeworkPlanItem, HomeworkPlanParticipant, ParticipantPlanRequest } from '@/api/types';
import { POLLING } from '@/api/types/limits';
import { useRetryWait } from '@/components/retry-wait';
import { OFFERED_DAILY_MINUTES } from '@/domain/homework-plan';
import { serverClockOffset } from '@/domain/server-clock';
import { format, plural, useI18n } from '@/i18n';

import { noteEditWish } from '../shared/edit-answer';
import { invalidateDraftLists } from '../shared/invalidate';
import { countReady, planSignature, planStateOf, statusRowsOnBoard } from '../shared/plan-state';
import { isFinalRefusal } from '../shared/refusal';
import { usePlanProgressObservers } from '../shared/use-plan-progress-observers';
import { useAppNavigation, useRefetchOnFocus, useScreenLive, useStillHere } from '@/navigation';
import { useNowTick } from '@/services/clock';
import { rememberDeadline, rememberWish, wishOf } from '@/services/homework-memory';
import { mergeQueryData, refreshQueries } from '@/services/query';
import {
  countIssuable,
  countIssued,
  issueOutcomeOf,
  issueStampSignature,
  issuedText,
  markDraftIssued,
  markDraftParticipantPending,
  markDraftUnissued,
  replaceDraftItems,
  setNumberIds,
  stillIssued,
  toDraftItems,
  withDraftNumbers,
  type IssueOutcome,
} from './drafts-logic';
import { forgetLessonHomework, useNoteLessonHomework } from './lesson-homework';

export type DraftNotice = {
  tone: 'success' | 'error';
  text: string;
  /** «ДЗ выдано: Артём, Кирилл, до …» — the homework it speaks of: what «Отменить» cancels, and without which the sentence is false. */
  issuedAssignmentIds?: string[];
  /** Of whom it speaks; absent — of the whole draft. Under «Софья Орлова» stood «ДЗ выдано: Лев» (`noticeIsAbout`). */
  participantIds?: readonly string[];
};

/** What one participant is busy with (its controls are disabled meanwhile). */
export type DraftParticipantBusy = 'items' | 'regenerate' | 'issue';

/** What the whole draft is busy with. */
export type DraftBusy = 'issueAll' | 'undoIssue' | 'deadline';

/** «№ 12 убран из набора»: the set before the removal. It goes with the next step, as on the lesson board (`UndoRemoval`). */
export type DraftUndoRemoval = { participantId: string; homeworkNumberId: string; numberIds: string[]; label: string };

/** How long «Отменить» stands beside «ДЗ выдано»: enough to notice a mistake, not to take back work that has begun. */
const UNDO_ISSUE_MS = 20_000;

/**
 * Data and actions of the homework-draft board (docs/spec/97-sync-staff.md §2.7): the board query, the generation poll
 * (every 2 s while a plan is being built) and every mutation with its cache updates — the set, the AI, the deadline, the
 * issue with its undo of 20 s, the deletion.
 */
export function useDraftBoard(planId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const navigation = useAppNavigation();
  const stillHere = useStillHere();
  const { dict, m, locale, zone } = useI18n();
  const t = dict.planner.homeworkPlans.board;
  const boardKey = qk('planner', 'getHomeworkPlanBoard', planId);

  // Days until the deadline, issue stamps and the AI switch are computed at response time: always re-read.
  const board = useQuery({ queryKey: boardKey, queryFn: () => api.planner.getHomeworkPlanBoard(planId), refetchOnMount: 'always' });
  // The board stays mounted under the screens it opens (the student card, the source lesson): what went
  // stale meanwhile is re-read when it comes back (00 §2.3 "refetch on focus" — the realtime fallback).
  useRefetchOnFocus([board]);
  // The lesson it was made from shows it over its button, also when it was made on another device.
  useNoteLessonHomework(board.data);
  // The generation poll below runs only while the board is on screen and the app is in the foreground.
  const screenLive = useScreenLive();
  const data = board.data;
  const refetchBoard = board.refetch;
  /**
   * A re-read asked for by the server side (the generation poll saw a new plan or issue stamp): unlike
   * `refetchBoard` it never cancels a read in flight (most likely a realtime refresh of the same change)
   * and is followed by one more read instead. `refetchBoard` stays for the teacher's own actions.
   */
  const refreshBoard = useCallback(
    () => void refreshQueries(queryClient, { queryKey: qk('planner', 'getHomeworkPlanBoard', planId), exact: true }),
    [queryClient, planId],
  );
  const boardUpdatedAt = board.dataUpdatedAt;
  const boardFetching = board.isFetching;

  // The stale-plan clock: the device clock corrected by the server's.
  const deviceNow = useNowTick(30_000);
  // `boardUpdatedAt` is the time of the last real read: local patches keep it (see `patchBoard`).
  const now = deviceNow + serverClockOffset(data?.serverNow, boardUpdatedAt);
  /** Device time of the latest local patch of the cached board (the poll guard below needs it). */
  const patchedAt = useRef(0);

  const [notice, setNotice] = useState<DraftNotice | null>(null);
  // «Отменить» beside «ДЗ выдано». A state of its own: the notice stays the same object for as long as it is shown, and the
  // board scrolls to its answer only when there is a new one.
  const [undoIssueOpen, setUndoIssueOpen] = useState(false);
  /** The homework of the notice as soon as a read of the board has shown it issued: the notice is there before that read. */
  const [seenIssued, setSeenIssued] = useState<readonly string[] | null>(null);
  const [issueFailures, setIssueFailures] = useState<IssueOutcome['failures']>([]);
  const [busy, setBusy] = useState<Record<string, DraftParticipantBusy>>({});
  const [draftBusy, setDraftBusy] = useState<DraftBusy | null>(null);
  const [undo, setUndo] = useState<DraftUndoRemoval | null>(null);

  // «ДЗ выдано» stays, only «Отменить» leaves.
  useEffect(() => {
    if (!notice?.issuedAssignmentIds) return;
    const timer = setTimeout(() => setUndoIssueOpen(false), UNDO_ISSUE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  // The board stays mounted under the student's card, where the homework can be cancelled: once one of those the notice
  // names is no longer issued, «ДЗ выдано: …» is not true any more.
  const announced = notice?.issuedAssignmentIds;
  if (announced && data) {
    const standing = stillIssued(announced, data.participants);
    if (standing && seenIssued !== announced) setSeenIssued(announced);
    if (!standing && seenIssued === announced) setNotice(null);
  }

  /** The start of any action: what was said before is not about what is on the screen any more. */
  const begin = useCallback(() => {
    setNotice(null);
    setUndoIssueOpen(false);
    setIssueFailures([]);
    setUndo(null);
  }, []);

  // One countdown per rate-limit bucket: regenerate (`api:lesson-plan-participant`, 40 / 60 s); set saves (60 / 60 s);
  // issue, deadline and delete share `api:homework-plan` (30 / 60 s).
  const planWait = useRetryWait();
  const itemsWait = useRetryWait();
  const draftWait = useRetryWait();

  const patchBoard = useCallback(
    (update: (current: HomeworkPlanBoardModel) => HomeworkPlanBoardModel) => {
      // The fetch time stays as it was: the board clock pairs it with `serverNow` of that fetch.
      mergeQueryData<HomeworkPlanBoardModel>(queryClient, boardKey, update);
      patchedAt.current = Date.now();
    },
    // The key is rebuilt on every render from the same strings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryClient, planId],
  );

  /**
   * After any refusal: a participant or the whole draft that is gone (404), or a set that was issued or changed under
   * the teacher (409) — show what is really there now. Without an answer it may even have worked: the lists are read again too.
   */
  const readAfter = useCallback(
    (error: unknown) => {
      void refetchBoard();
      if (isNetworkError(error)) invalidateDraftLists(queryClient);
    },
    [refetchBoard, queryClient],
  );
  const fail = useCallback(
    (error: unknown, fallback: string, participantId?: string | null) => {
      setNotice({ tone: 'error', text: failedActionText(error, fallback), ...(participantId ? { participantIds: [participantId] } : {}) });
      readAfter(error);
    },
    [readAfter],
  );

  /** The refusal of a question or a sheet: it stays and says itself why (`shared/refusal`); only what is over for good is told on the page. */
  const failAsked = useCallback(
    (error: unknown, fallback: string) => {
      if (isFinalRefusal(error)) fail(error, fallback);
      else readAfter(error);
    },
    [fail, readAfter],
  );

  const setBusyFor = (participantId: string, value: DraftParticipantBusy | null) =>
    setBusy((current) => {
      const next = { ...current };
      if (value) next[participantId] = value;
      else delete next[participantId];
      return next;
    });

  // ───────────────────────────── plan generation poll ─────────────────────────────

  const participants = data?.participants;
  const pendingCount = participants ? participants.filter((participant) => planStateOf(participant, now, participant.planRequestedAt).pending).length : 0;
  const polling = pendingCount > 0;

  const status = useQuery({
    queryKey: qk('planner', 'getHomeworkPlanStatus', planId),
    queryFn: () => api.planner.getHomeworkPlanStatus(planId),
    enabled: polling && screenLive,
    refetchInterval: polling && screenLive ? POLLING.planStatusBoardMs : false,
    // A failed poll is ignored: the next tick tries again.
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
  const statusData = status.data;
  const statusUpdatedAt = status.dataUpdatedAt;
  const lastStamps = useRef<string | null>(null);

  useEffect(() => {
    if (!polling) lastStamps.current = null;
  }, [polling]);

  useEffect(() => {
    if (!polling || !participants || !statusData || boardFetching) return;
    // A status older than the board describes the past (e.g. the moment before an accepted "Regenerate").
    if (statusUpdatedAt < Math.max(boardUpdatedAt, patchedAt.current)) return;
    const rows = statusRowsOnBoard(
      statusData.participants,
      participants.map((participant) => participant.id),
    );
    const stamps = issueStampSignature(rows);
    // The first value only initialises the comparison: the board may hide a stamp the status still reports.
    const stampsMoved = lastStamps.current !== null && lastStamps.current !== stamps;
    lastStamps.current = stamps;
    if (stampsMoved || planSignature(rows) !== planSignature(participants)) refreshBoard();
  }, [polling, participants, statusData, statusUpdatedAt, boardUpdatedAt, boardFetching, refreshBoard]);

  // A plan that arrived or failed also changes the drafts list (its «ошибок: N» chip): it is not polled. A
  // server-side change, so the re-read never cancels a list read already in flight (`refreshQueries`).
  const refreshDraftList = useCallback(() => void refreshQueries(queryClient, { queryKey: qk('planner', 'listHomeworkPlans') }), [queryClient]);
  usePlanProgressObservers(participants, refreshDraftList);

  // ───────────────────────────── set editing ─────────────────────────────

  const saveSet = useMutation({
    // `known` — every number this board showed: what another leader has added meanwhile is kept, not wiped.
    mutationFn: (input: { participantId: string; ids: string[]; known: string[]; undo?: DraftUndoRemoval; adding?: boolean }) =>
      api.planner.saveLessonItems(planId, input.participantId, input.ids, [], input.known),
    onMutate: (input) => {
      begin();
      setBusyFor(input.participantId, 'items');
    },
    onSuccess: (items, input) => {
      patchBoard((current) => replaceDraftItems(current, input.participantId, toDraftItems(items)));
      if (input.undo) setUndo(input.undo);
      // The numbers name the draft («ДЗ · Логарифмы») and say whether the AI's summary still holds: read again.
      void refetchBoard();
      invalidateDraftLists(queryClient);
    },
    onError: (error, input) => {
      itemsWait.note(error);
      // `numbersRequired`, `tooManyMain` (40 numbers in a set), `participantNotFound`, `homeworkAlreadyIssued`,
      // `blockedNumbers`, `saveFailed`. «Добавить номер» says itself why its numbers are not in the set (`addNumbers`).
      if (input.adding) readAfter(error);
      else fail(error, t.saveItemsFailed, input.participantId);
    },
    onSettled: (_result, _error, input) => setBusyFor(input.participantId, null),
  });
  const mutateSet = saveSet.mutate;
  const saveSetAsync = saveSet.mutateAsync;

  const removeItem = useCallback(
    (participant: HomeworkPlanParticipant, item: HomeworkPlanItem) => {
      const numberIds = setNumberIds(participant.items);
      mutateSet({
        participantId: participant.id,
        ids: numberIds.filter((id) => id !== item.homeworkNumberId),
        known: numberIds,
        undo: { participantId: participant.id, homeworkNumberId: item.homeworkNumberId, numberIds, label: format(dict.planner.lessonBoard.removedFromSet, { n: item.number }) },
      });
    },
    [mutateSet, dict.planner.lessonBoard.removedFromSet],
  );

  const undoRemoval = useCallback(() => {
    if (undo) mutateSet({ participantId: undo.participantId, ids: undo.numberIds, known: undo.numberIds });
  }, [undo, mutateSet]);

  /** Null — the numbers are in the set, else the words of the refusal: the sheet waits for them with the numbers still picked. */
  const addNumbers = useCallback(
    async (participant: HomeworkPlanParticipant, homeworkNumberIds: readonly string[]): Promise<string | null> => {
      const numberIds = setNumberIds(participant.items);
      try {
        await saveSetAsync({ participantId: participant.id, ids: withDraftNumbers(numberIds, homeworkNumberIds), known: numberIds, adding: true });
        return null;
      } catch (error) {
        return failedActionText(error, t.saveItemsFailed);
      }
    },
    [saveSetAsync, t.saveItemsFailed],
  );

  // ───────────────────────────── regenerate ─────────────────────────────

  /**
   * What this student's set was asked for in words: his own request, else the wish of the form. Null — made by hand, or before
   * the app was started: the server does not tell. For handlers only, never while rendering: the memory is no state.
   */
  const wishFor = (participantId: string) => wishOf(participantId) ?? wishOf(planId);

  const regenerate = useMutation({
    // No `params` = «Повторить»: the student's stored request runs once more.
    mutationFn: (input: { participantId: string; params?: ParticipantPlanRequest }) => api.planner.regenerateParticipant(planId, input.participantId, input.params),
    onMutate: ({ participantId }) => {
      begin();
      setBusyFor(participantId, 'regenerate');
    },
    onSuccess: (accepted, { participantId, params }) => {
      // The words of a whole set begin the next request of it. An empty one repeats what was asked before, an edit is about
      // single numbers. One student's own request is not the wish of the others.
      if (params && !('edit' in params) && params.teacherNote !== '') {
        const minutes = wishFor(participantId)?.minutes ?? OFFERED_DAILY_MINUTES;
        rememberWish(data?.participants.length === 1 ? planId : participantId, { note: params.teacherNote, minutes });
      }
      noteEditWish(queryClient, participantId, params);
      // The stale timer restarts from the moment the server accepted the request.
      patchBoard((current) => markDraftParticipantPending(current, participantId, accepted.planRequestedAt));
      invalidateDraftLists(queryClient);
    },
    onError: (error, { participantId, params }) => {
      planWait.note(error);
      // `participantNotFound`, `homeworkAlreadyIssued`, `editInstructionRequired`, `editNeedsItems`, `budgetExhausted`,
      // `plannerUnavailable`, `queueFull`: the previous set and error stay as they are. The form says itself why its pick was
      // not taken (`askAi`); the board is only read again.
      if (params) readAfter(error);
      else fail(error, t.regenerateFailed, participantId);
    },
    onSettled: (_result, _error, { participantId }) => setBusyFor(participantId, null),
  });

  /** The AI pick form of a student: null — the pick is accepted, else the words of the refusal (99 §7.6). */
  const askAi = async (participantId: string, params: ParticipantPlanRequest): Promise<string | null> => {
    try {
      await regenerate.mutateAsync({ participantId, params });
      return null;
    } catch (error) {
      return failedActionText(error, t.regenerateFailed);
    }
  };

  // ───────────────────────────── issue ─────────────────────────────

  const issue = useMutation({
    // `null` = «Выдать всем»: an empty list means every participant, the empty sets included.
    mutationFn: (participantId: string | null) => api.planner.issueHomeworkPlan(planId, participantId ? [participantId] : []),
    onMutate: (participantId) => {
      begin();
      if (participantId) setBusyFor(participantId, 'issue');
      else setDraftBusy('issueAll');
    },
    onSuccess: (result, participantId) => {
      const outcome = issueOutcomeOf(result);
      // The notice, «Выдано» in the header and the button that leaves it come in one frame.
      patchBoard((current) => markDraftIssued(current, result.issued, new Date(now).toISOString()));
      if (result.issued.length > 0 && data?.deadlineAt) rememberDeadline(data.deadlineAt);
      if (outcome.notice === 'issuedTo') {
        setNotice({
          tone: 'success',
          text:
            data?.deadlineAt === undefined || data.deadlineAt === null
              ? format(t.issuedTo, { n: plural(locale, outcome.issuedCount, t.issuedToForms) })
              : issuedText(
                  result.issued,
                  { deadlineAt: data.deadlineAt, participants: data.participants },
                  { one: m.planner.drafts.issuedOne, many: m.planner.drafts.issuedMany, andMore: m.planner.lessonBoard.finish.andMore },
                  now,
                  locale,
                  zone,
                ),
          issuedAssignmentIds: outcome.assignmentIds,
          participantIds: result.issued.map((entry) => entry.participantId),
        });
        setUndoIssueOpen(true);
      } else if (outcome.notice === 'alreadyIssued') {
        setNotice({ tone: 'success', text: t.alreadyIssued, ...(participantId ? { participantIds: [participantId] } : {}) });
      }
      setIssueFailures(outcome.failures);
      void refetchBoard();
      // The new homework appears on the student's card, the assign board and the teacher's overview.
      invalidateDraftLists(queryClient);
    },
    onError: (error, participantId) => {
      draftWait.note(error);
      // `missingTopicOrDeadline`, `deadlinePassed`, `draftNotFound`.
      fail(error, t.issueFailed, participantId);
    },
    onSettled: (_result, _error, participantId) => {
      if (participantId) setBusyFor(participantId, null);
      else setDraftBusy(null);
    },
  });

  /**
   * «Отменить» of «ДЗ выдано»: every homework of that press is cancelled, and the draft is a draft again. One that is gone
   * already (cancelled on another device) is what was asked for.
   */
  const undoIssue = useMutation({
    mutationFn: async ({ assignmentIds }: { assignmentIds: readonly string[]; participantIds?: readonly string[] }) => {
      for (const assignmentId of assignmentIds) {
        try {
          await api.teacherStudents.cancelHomework(assignmentId);
        } catch (error) {
          if (!isNotFoundError(error)) throw error;
        }
      }
    },
    onMutate: () => {
      begin();
      setDraftBusy('undoIssue');
    },
    onSuccess: (_result, { assignmentIds, participantIds }) => {
      patchBoard((current) => markDraftUnissued(current, assignmentIds));
      setNotice({ tone: 'success', text: t.issueUndone, participantIds });
    },
    onError: (error, { participantIds }) => setNotice({ tone: 'error', text: failedActionText(error, t.undoFailed), participantIds }),
    onSettled: () => {
      setDraftBusy(null);
      // Also after a failure: some of the homework may be cancelled by then.
      void refetchBoard();
      invalidateDraftLists(queryClient);
    },
  });

  // ───────────────────────────── deadline ─────────────────────────────

  const deadline = useMutation({
    mutationFn: (deadlineAt: string) => api.planner.setHomeworkPlanDeadline(planId, deadlineAt),
    onMutate: () => {
      begin();
      setDraftBusy('deadline');
    },
    onSuccess: (saved) => {
      patchBoard((current) => ({ ...current, deadlineAt: saved.deadlineAt }));
      if (saved.deadlineAt) rememberDeadline(saved.deadlineAt);
      invalidateDraftLists(queryClient);
    },
    onError: (error) => {
      draftWait.note(error);
      // `topicAndDeadlineRequired` (the time has passed while the sheet stood open), `draftNotFound`, no network.
      failAsked(error, t.deadlineFailed);
    },
    onSettled: () => setDraftBusy(null),
  });

  // ───────────────────────────── delete ─────────────────────────────

  const deleted = () => {
    // The cached board is left alone: dropping it now would make this still-mounted screen read the
    // deleted draft once more and flash "not found" during the transition.
    invalidateDraftLists(queryClient);
    if (data?.sourceLesson) forgetLessonHomework(queryClient, data.sourceLesson.id, planId);
    // Only from the board itself: a teacher who has left it meanwhile is not moved.
    if (stillHere()) navigation.open({ screen: 'planner.drafts' });
  };
  const remove = useMutation({
    mutationFn: () => api.planner.deleteHomeworkPlan(planId),
    onMutate: begin,
    onSuccess: deleted,
    onError: (error) => {
      draftWait.note(error);
      failAsked(error, t.deleteFailed);
    },
  });
  // Asked to delete it and heard no answer, and the read says that the draft is not here: only the answer was lost, it had worked.
  const missing = board.isError && isNotFoundError(board.error);
  const unheard = missing && isNetworkError(remove.error);
  useEffect(() => {
    if (unheard) deleted();
    // Once for a lost answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unheard]);

  const anyBusy = draftBusy !== null || Object.keys(busy).length > 0;

  return {
    board,
    data,
    /** The draft is gone (deleted, its topic was removed, or it now belongs to another teacher). */
    notFound: missing && !unheard,
    now,
    pendingCount,
    readyCount: participants ? countReady(participants) : 0,
    issuedCount: participants ? countIssued(participants) : 0,
    /** Everybody has the homework: nothing is changed or issued here any more. */
    allIssued: participants ? participants.length > 0 && countIssued(participants) === participants.length : false,
    issuableCount: participants ? countIssuable(participants) : 0,
    notice,
    dismissNotice: () => setNotice(null),
    /** The homework «Отменить» beside the notice takes back; null — nothing to take back, or its 20 seconds are over. */
    undoAssignmentIds: undoIssueOpen ? (announced ?? null) : null,
    issueFailures,
    dismissIssueFailures: () => setIssueFailures([]),
    busy,
    draftBusy,
    anyBusy,
    waits: { plan: planWait, items: itemsWait, draft: draftWait },
    removeItem,
    undo,
    dismissUndo: () => setUndo(null),
    undoRemoval,
    addNumbers,
    regenerate: (participantId: string) => regenerate.mutate({ participantId }),
    askAi,
    wishFor,
    issueOne: (participantId: string) => issue.mutate(participantId),
    issueAll: () => issue.mutate(null),
    undoIssue: (assignmentIds: readonly string[]) => undoIssue.mutate({ assignmentIds, participantIds: notice?.participantIds }),
    deadline,
    remove,
  };
}

export type DraftBoardController = ReturnType<typeof useDraftBoard>;
