/**
 * The one read of the live lesson (102 R19) and the lesson the student has chosen himself (102 · 4.14). Two of his lessons may be open at once, the
 * server answers with one of them, and the whole app shares that answer under ONE key — the tab, the whiteboard, the page of a number, the
 * reminders. A read that forgot the choice would put the server's own pick back under the page he works on. So nobody else writes a `queryFn` of
 * `getLiveLesson` (tests/live-lesson.test.ts looks), and the key never names the lesson: a refresh, a hand-in and a check find the entry as ever.
 *
 *   useQuery({ ...liveLessonQuery(api), enabled })       every reader, whatever else it asks of the query
 *   readChosenLesson(queryClient)                        the choice outside React; in a component — `useChosenLesson()`
 *   await chooseLesson(api, queryClient, lessonId)       «Перейти к занятию», a row of the other lesson, a link; `{ keep: false }` — he only
 *                                                        goes to the lesson the server opens by itself, and has chosen nothing
 *
 * What becomes of the entry when the choice changes:
 * - the lesson of the entry is the one he presses — it is his choice from now on, nothing is asked;
 * - another one — the read that is on its way stops, one for the new lesson leaves, and until it has come the entry holds the FORMER lesson
 *   (`switchingTo`: the tab shows its loading state, nobody is told that he is there). The choice is kept when the answer has brought that lesson;
 * - no answer — the former lesson and the former choice stand as they were (`failed`);
 * - an answer with another lesson — that one is not open for him any more: no choice of it, the former one is asked for again, and he is told (`failed`).
 *
 * The choice lives for its lesson. The server alone knows when that is over (20 minutes after the end, finished early, deleted, he is taken out): it
 * then answers with its own pick, and the read that has met it lets the choice go. It lies with the begun forms (`@/services/kept-forms`): back
 * after a restart, gone with a sign-out. A switch that waits for its answer is in memory only.
 *
 * No React here; the hook is `useChosenLesson`.
 */
import { queryOptions, type QueryClient } from '@tanstack/react-query';

import { qk } from '@/api';
import type { ApiClient } from '@/api/client';
import type { GetLessonResponse } from '@/api/types';

import { readKeptForm, writeKeptForm, type KeptFormAddress } from '../kept-forms/kept-forms';

export const LIVE_LESSON_KEY = qk('studentWork', 'getLiveLesson');

// ───────────────────────────── the choice ─────────────────────────────

export type LessonChoice = { lessonId: string };

export const LESSON_CHOICE: KeptFormAddress = { member: 'studentWork', name: 'lessonChoice' };

export function isLessonChoice(value: unknown): value is LessonChoice {
  const lessonId = typeof value === 'object' && value !== null ? (value as Record<string, unknown>).lessonId : undefined;
  return typeof lessonId === 'string' && lessonId.length > 0;
}

/** The lesson he has chosen; null — the server picks. */
export function readChosenLesson(queryClient: QueryClient): string | null {
  return readKeptForm(queryClient, LESSON_CHOICE, isLessonChoice)?.lessonId ?? null;
}

function keepChoice(queryClient: QueryClient, lessonId: string | null): void {
  if (readChosenLesson(queryClient) !== lessonId) writeKeptForm(queryClient, LESSON_CHOICE, lessonId === null ? null : { lessonId });
}

// ───────────────────────────── a switch that has no answer yet ─────────────────────────────

/** `failed` — no answer, or that lesson is not open any more: he has pressed it, and another one stands there. `ask` tells two presses on one lesson apart. */
export type LessonSwitch = { lessonId: string; failed: boolean; ask: number };

/** No method of the API, and no second part: the persist policy leaves it in memory, a sign-out takes it with the rest. */
export const LESSON_SWITCH_KEY = ['lessonSwitch'] as const;

let asks = 0;

function readSwitch(queryClient: QueryClient): LessonSwitch | null {
  return queryClient.getQueryData<LessonSwitch | null>(LESSON_SWITCH_KEY) ?? null;
}

function writeSwitch(queryClient: QueryClient, next: LessonSwitch | null): void {
  if (next !== null || readSwitch(queryClient) !== null) queryClient.setQueryData<LessonSwitch | null>(LESSON_SWITCH_KEY, next);
}

/** The words about a switch that has failed are read, or the person has left the page they stood on. */
export function closeFailedSwitch(queryClient: QueryClient): void {
  if (readSwitch(queryClient)?.failed) writeSwitch(queryClient, null);
}

// ───────────────────────────── the read ─────────────────────────────

/** Which lesson a read that leaves now asks for. */
function askedLesson(queryClient: QueryClient): string | null {
  const next = readSwitch(queryClient);
  return next !== null && !next.failed ? next.lessonId : readChosenLesson(queryClient);
}

/** The live lesson, for every `useQuery` of it; see the head of this file. */
export function liveLessonQuery(api: ApiClient) {
  return queryOptions({
    queryKey: LIVE_LESSON_KEY,
    queryFn: async ({ client, signal }): Promise<GetLessonResponse> => {
      const asked = askedLesson(client);
      const answer = await api.studentWork.getLiveLesson(asked === null ? { signal } : { signal, lessonId: asked });
      // His lesson is over for the server. Asked again, not remembered: he may have chosen another one, or signed out, meanwhile.
      if (asked !== null && answer.active?.lessonId !== asked && readChosenLesson(client) === asked) keepChoice(client, null);
      return answer;
    },
  });
}

/**
 * `opened` — the lesson is there; `closed` — the server has answered with another one, for this one is not open for him any more; `failed` — no answer,
 * everything is as it was; `superseded` — he has pressed another one since, or signed out: nobody waits for this one.
 */
export type LessonChoiceOutcome = 'opened' | 'closed' | 'failed' | 'superseded';

/**
 * He opens this lesson of several. Never rejects; what has come of it is told by `useChosenLesson()` too, on whichever page he is by then. `keep` — it is his
 * choice until it closes; false — the server opens it anyway, and the next lesson takes the tab at its start, as it does for everybody.
 */
export async function chooseLesson(api: ApiClient, queryClient: QueryClient, lessonId: string, { keep = true }: { keep?: boolean } = {}): Promise<LessonChoiceOutcome> {
  const reading = { queryKey: LIVE_LESSON_KEY, exact: true };
  if (queryClient.getQueryData<GetLessonResponse>(LIVE_LESSON_KEY)?.active?.lessonId === lessonId) {
    writeSwitch(queryClient, null);
    keepChoice(queryClient, keep ? lessonId : null);
    // One on its way was asked for before he chose, and may bring another lesson.
    if (queryClient.isFetching(reading) > 0) void queryClient.invalidateQueries(reading);
    return 'opened';
  }

  asks += 1;
  const own: LessonSwitch = { lessonId, failed: false, ask: asks };
  writeSwitch(queryClient, own);
  // The one on its way is of the former lesson: a fetch would only join it.
  await queryClient.cancelQueries(reading);
  const isOver = () => readSwitch(queryClient)?.ask !== own.ask;
  if (isOver()) return 'superseded';
  // `retry: false` — he looks at a loading state: without a connection a retry would wait until there is one.
  const answer = await queryClient.fetchQuery({ ...liveLessonQuery(api), staleTime: 0, retry: false }).catch(() => null);
  if (isOver()) return 'superseded';
  if (answer === null) {
    writeSwitch(queryClient, { ...own, failed: true });
    return 'failed';
  }
  if (answer.active?.lessonId === lessonId) {
    keepChoice(queryClient, keep ? lessonId : null);
    writeSwitch(queryClient, null);
    return 'opened';
  }
  const former = readChosenLesson(queryClient);
  // The entry holds the server's pick now, not the lesson he had chosen before.
  if (former !== null && answer.active?.lessonId !== former && (await chooseLesson(api, queryClient, former)) === 'superseded') return 'closed';
  writeSwitch(queryClient, { ...own, failed: true });
  return 'closed';
}
