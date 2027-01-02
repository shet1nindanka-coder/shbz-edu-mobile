import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { failedActionText, isNetworkError, isNotFoundError, qk, useApi } from '@/api';
import type { LessonBoardModel, LessonItemResult, TeacherStudentLesson } from '@/api/types';
import { POLLING } from '@/api/types/limits';
import { lessonMark, notePlanRequested, planRequestedAtOf, pressLessonMark, sameLessonMark, sendLessonMark, type LessonMark, type PressedNumber } from '@/components/lessons';
import { useMarksWait } from '@/components/lost-marks';
import { useLostPicks } from '@/components/lost-picks';
import { useRetryWait } from '@/components/retry-wait';
import { serverClockOffset } from '@/domain/server-clock';
import { useI18n } from '@/i18n';
// One memory of accepted "Retry" requests for the lesson board and this card: a plan retried on either
// screen is not shown as "lost" on the other.

import { invalidateStudentData } from './invalidate';
import { cardPlanRequestMs, noteCardPlanRequest } from './plan-request-anchors';
import {
  lessonPlanState,
  lessonSetIds,
  markLessonPending,
  patchLessonItems,
  planSettled,
  setWithNumbers,
  setWithoutNumber,
  syncPendingSince,
  type LessonItem,
  type LessonPlanState,
  type LessonSetIds,
} from './lessons-logic';
import { useRefetchOnFocus, useScreenFocused, useScreenLive } from '@/navigation';
import { useNowTick } from '@/services/clock';
import { forgetRefusals, settleLostMarks, useLastPresses } from '@/services/lost-marks';

/** What one lesson is busy with: its set-editing controls are disabled meanwhile. */
export type LessonBusy = 'items' | 'regenerate';

type LessonsData = { lessons: TeacherStudentLesson[] };
type Results = Record<string, LessonItemResult | null>;

function without<T>(record: Record<string, T>, ids: readonly string[]): Record<string, T> {
  const next = { ...record };
  for (const id of ids) delete next[id];
  return next;
}

/**
 * Data and writes of the "Lessons" segment (docs/spec/04-teacher-students.md S6, §3.11 – §3.13, §5.2):
 * the student's lessons, the 2.5 s plan-status poll while a plan is being built, optimistic lesson
 * results, set editing and "Retry" of the AI selection. Errors are kept per lesson — they are shown
 * inside the card the action was taken in. A result that was not saved is remembered, with the reason, in the memory of the lesson's own page
 * (`@/services/lost-marks`): both pages say it, whichever it was pressed on. While one is being saved the next press is shown, waits and goes after it
 * (`@/domain/last-press`, 101 §10.1).
 */
export function useStudentLessons(studentId: string, studentName: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict } = useI18n();
  const t = dict.students.lessons;
  // The plan poll runs only while this screen is focused AND the app is in the foreground: TanStack's focus
  // manager does not follow AppState on React Native, so a background tick would keep hitting the server.
  const screenLive = useScreenLive();
  const now = useNowTick(30_000);

  const key = qk('teacherStudents', 'listStudentLessons', studentId);
  // The site does not cache this read: lesson statuses follow the clock.
  const list = useQuery({ queryKey: key, queryFn: () => api.teacherStudents.listStudentLessons(studentId), refetchOnMount: 'always' });
  useRefetchOnFocus([list]);
  const refetch = list.refetch;
  const data = list.data;

  /** One request of a number at a time, whichever page it was pressed on: the board of the lesson has the same queue (`@/components/lessons`). */
  const scopes = useMemo(() => data?.lessons.map(({ id }) => `lesson:${id}` as const) ?? [], [data]);
  const presses = useLastPresses<LessonMark>(scopes, sameLessonMark);
  // Results of the presses that are in flight or wait for it; a settled one lives in the query cache instead.
  const resultOverrides = useMemo<Results>(() => Object.fromEntries([...presses].map(([id, press]) => [id, press.result])), [presses]);
  const savingItemIds = useMemo(() => [...presses.keys()], [presses]);
  const [busy, setBusy] = useState<Record<string, LessonBusy>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  // One countdown per rate-limit bucket: results 240 / 60 s (the same as on the pages of the lessons), set saves 60 / 60 s, plan 10 / 60 s.
  const resultWait = useMarksWait('lesson');
  const itemsWait = useRetryWait();
  const planWait = useRetryWait();
  const noteItemsWait = itemsWait.note;
  const notePlanWait = planWait.note;

  const patch = useCallback(
    (update: (current: LessonsData) => LessonsData) => {
      queryClient.setQueryData<LessonsData>(qk('teacherStudents', 'listStudentLessons', studentId), (current) => (current ? update(current) : current));
    },
    [queryClient, studentId],
  );

  // A Retry accepted on the lesson board is converted to device time with the offset the board itself
  // used (its cached read), so the board and this card call a plan "lost" at the same moment.
  const boardOffsetOf = useCallback(
    (lessonId: string): number | null => {
      const state = queryClient.getQueryState<LessonBoardModel>(qk('planner', 'getLessonBoard', lessonId));
      return state?.data ? serverClockOffset(state.data.serverNow, state.dataUpdatedAt) : null;
    },
    [queryClient],
  );

  const fail = useCallback((lessonId: string, error: unknown, fallback: string) => {
    setErrors((current) => ({ ...current, [lessonId]: failedActionText(error, fallback) }));
  }, []);
  /** What was said about the last action of these lessons has been read, or the teacher does something else there: also what the server said of a mark of his. */
  const forgetErrors = (of: readonly TeacherStudentLesson[]) => {
    setErrors((current) => without(current, of.map(({ id }) => id)));
    for (const { id, participantId } of of) forgetRefusals(`lesson:${id}`, participantId);
  };

  // ───────────────────────────── plan generation poll ─────────────────────────────

  const pendingLessons = useMemo(() => data?.lessons.filter((lesson) => lesson.planPending) ?? [], [data]);
  // A pick lost before this card was opened: the page of the lesson knows since when it «runs», the card does not.
  const lost = useLostPicks(pendingLessons);
  const statuses = useQueries({
    queries: pendingLessons.map((lesson) => ({
      queryKey: qk('planner', 'getLessonStatus', lesson.id),
      queryFn: () => api.planner.getLessonStatus(lesson.id),
      enabled: screenLive,
      refetchInterval: screenLive ? POLLING.planStatusStudentCardMs : false,
      // A failed poll is ignored: the next tick tries again.
      retry: false,
      staleTime: 0,
      gcTime: 0,
    })),
  });
  // When this screen first saw each lesson pending (the site's `pendingSinceRef`): the 15-minute "lost"
  // timer starts here, not at `lesson.createdAt`, so an old lesson whose plan is being rebuilt shows the
  // spinner after an app restart. Held per mount, like the site page: re-opening the tab starts it anew.
  // No re-render is needed after stamping: an unstamped lesson already reads as pending, and the stamp is
  // "now", so the 30 s tick is what eventually moves it to "stale".
  const pendingSince = useRef(new Map<string, number>());
  const pendingKey = pendingLessons.map((lesson) => lesson.id).join(' ');
  useEffect(() => {
    syncPendingSince(pendingSince.current, pendingKey === '' ? [] : pendingKey.split(' '), Date.now());
  }, [pendingKey]);

  const listUpdatedAt = list.dataUpdatedAt;
  const listFetching = list.isFetching;
  // A status older than the list describes the past (e.g. the moment before an accepted "Retry").
  const settled = pendingLessons.some((lesson, index) => {
    const status = statuses[index];
    return status !== undefined && status.dataUpdatedAt >= listUpdatedAt && planSettled(status.data, lesson.participantId);
  });
  useEffect(() => {
    if (settled && !listFetching) void refetch();
  }, [settled, listFetching, refetch]);

  // ───────────────────────────── lesson result of one item ─────────────────────────────

  const result = useMutation({
    // The loop is in there, not in the callbacks: a page that is left does not drop the press that waits. What comes of it — the mark, or why it was refused and
    // for how long marks wait — is told to every page of the lesson.
    mutationFn: (pressed: PressedNumber) => sendLessonMark(api, queryClient, pressed),
    // The result mirrors onto the number's colour: the review, the assign board and the lesson board.
    onSettled: () => invalidateStudentData(queryClient),
  });

  /** A press is shown at once, whatever is on its way; what is on its way takes it along. */
  const markResult = (lesson: TeacherStudentLesson, item: LessonItem, value: LessonItemResult | null) => {
    forgetErrors([lesson]);
    const pressed = { lessonId: lesson.id, participantId: lesson.participantId, studentName, itemId: item.id, number: item.number };
    if (pressLessonMark(pressed, lessonMark(value, Date.now() + (boardOffsetOf(lesson.id) ?? 0)))) result.mutate(pressed);
  };

  const readAt = list.dataUpdatedAt;
  const focused = useScreenFocused();
  useEffect(() => {
    for (const lesson of data?.lessons ?? []) {
      settleLostMarks(
        `lesson:${lesson.id}`,
        readAt,
        (key, { who }) => {
          const item = lesson.items.find((entry) => entry.id === key);
          if (item) return item.result;
          // The numbers of the other students of the lesson are not in this list: their marks are none of its business.
          return focused && who?.id === lesson.participantId ? undefined : 'unknown';
        },
        // As on the lesson's own page: refused because another leader has taken the number out, it is said by the page in front, once.
        ({ refusal }) => {
          if (isNotFoundError(refusal)) fail(lesson.id, refusal, t.errors.saveResult);
        },
      );
    }
  }, [data, readAt, focused, fail, t.errors.saveResult]);

  // ───────────────────────────── the set ─────────────────────────────

  // The trash icon has no press guard and `busy` disables it one render late: one set write per lesson at a time.
  const itemsInFlight = useRef(new Set<string>());
  /** `fromSheet` — the window the numbers were picked in is still open and says a refusal itself, over the choice. Null — saved. */
  const saveItems = async (lesson: TeacherStudentLesson, ids: LessonSetIds, fromSheet = false): Promise<string | null> => {
    if (itemsInFlight.current.has(lesson.id)) return t.errors.saveItems;
    itemsInFlight.current.add(lesson.id);
    try {
      await items.mutateAsync({ lesson, ids, fromSheet });
      return null;
    } catch (error) {
      return failedActionText(error, t.errors.saveItems);
    }
  };

  const items = useMutation({
    mutationFn: (input: { lesson: TeacherStudentLesson; ids: LessonSetIds; fromSheet: boolean }) =>
      api.planner.saveLessonItems(
        input.lesson.id,
        input.lesson.participantId,
        input.ids.mainIds,
        input.ids.extraIds,
        // What the card showed: a number a co-leader has added meanwhile is not erased by this list (95 §2.9 item 4).
        input.lesson.items.map((item) => item.homeworkNumberId),
      ),
    onMutate: (input) => {
      setBusy((current) => ({ ...current, [input.lesson.id]: 'items' }));
      forgetErrors([input.lesson]);
    },
    onSuccess: (saved, input) => patch((current) => patchLessonItems(current, input.lesson.id, saved)),
    onError: (error, input) => {
      // numbersRequired, tooManyMain, tooManyExtra, participantNotFound, homeworkAlreadyIssued, blockedNumbers (the
      // message names the numbers the student has already submitted), rateLimited, no connection.
      if (!input.fromSheet) fail(input.lesson.id, error, t.errors.saveItems);
      noteItemsWait(error);
    },
    onSettled: (_saved, _error, input) => {
      itemsInFlight.current.delete(input.lesson.id);
      setBusy((current) => without(current, [input.lesson.id]));
      invalidateStudentData(queryClient);
    },
  });

  // ───────────────────────────── retry of the AI selection ─────────────────────────────

  const regenerate = useMutation({
    mutationFn: (lesson: TeacherStudentLesson) => api.planner.regenerateParticipant(lesson.id, lesson.participantId),
    onMutate: (lesson) => {
      setBusy((current) => ({ ...current, [lesson.id]: 'regenerate' }));
      forgetErrors([lesson]);
    },
    onSuccess: (response, lesson) => {
      notePlanRequested(lesson.participantId, response.planRequestedAt);
      // The card's own clock is the device's: the same moment, as the device saw it.
      noteCardPlanRequest(lesson.participantId, response.planRequestedAt, Date.now());
      // Pending again at once; the previous set stays until the new plan replaces it.
      patch((current) => markLessonPending(current, lesson.id));
    },
    onError: (error, lesson) => {
      // participantNotFound, homeworkAlreadyIssued, budgetExhausted (no wait is named), plannerUnavailable,
      // queueFull, rateLimited, no connection.
      fail(lesson.id, error, t.errors.regenerate);
      notePlanWait(error);
      // Without an answer the pick may be running all the same.
      if (isNotFoundError(error) || isNetworkError(error)) void refetch();
    },
    onSettled: (_response, _error, lesson) => {
      setBusy((current) => without(current, [lesson.id]));
      void queryClient.invalidateQueries({ queryKey: qk('planner') });
    },
  });

  /** The lessons with the in-flight results applied. */
  const lessons = useMemo(
    () =>
      data?.lessons.map((lesson) =>
        lesson.items.some((item) => item.id in resultOverrides)
          ? { ...lesson, items: lesson.items.map((item) => (item.id in resultOverrides ? { ...item, result: resultOverrides[item.id] ?? null } : item)) }
          : lesson,
      ),
    [data, resultOverrides],
  );

  const planStateOf = useCallback(
    (lesson: TeacherStudentLesson): LessonPlanState =>
      lesson.planPending && lost.has(lesson.id, lesson.participantId)
        ? 'stale'
        : lessonPlanState(
            lesson,
            now,
            pendingSince.current.get(lesson.id),
            cardPlanRequestMs(lesson.participantId, planRequestedAtOf(lesson.participantId), boardOffsetOf(lesson.id), now),
          ),
    [now, boardOffsetOf, lost],
  );

  return {
    list,
    lessons,
    now,
    busy,
    savingItemIds,
    errors,
    waits: { result: resultWait, items: itemsWait, plan: planWait },
    planStateOf,
    markResult,
    removeItem: (lesson: TeacherStudentLesson, item: LessonItem) =>
      void saveItems(lesson, setWithoutNumber(lessonSetIds(lesson.items), item.homeworkNumberId)),
    addNumbers: (lesson: TeacherStudentLesson, homeworkNumberIds: readonly string[], toExtra: boolean) =>
      saveItems(lesson, setWithNumbers(lessonSetIds(lesson.items), homeworkNumberIds, toExtra), true),
    regenerate: (lesson: TeacherStudentLesson) => regenerate.mutate(lesson),
    dismissError: (lesson: TeacherStudentLesson) => forgetErrors([lesson]),
    dismissErrors: () => forgetErrors(data?.lessons ?? []),
  };
}
