// «Сдать решение» (95-sync-whiteboard A1.4): the framed part of the board, the hand-in and the choice of the number. The
// screen sends the frame, and the number when it knows it (`board-hand-in`) — the server draws the picture and finds the number,
// or asks. Never repeated by itself (96 R38): a failure is said in the toast, the frame stays, «Сдать» can be pressed again. An answer that finds him gone
// is kept for «Занятие» (`board-answer`), and the board begins with it when he is back.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError, failedActionText, hasErrorCode, isNetworkError, qk, useApi, type GetLessonResponse, type SubmitBoardRegionResult } from '@/api';
import type { LessonSubmissionDto } from '@/api/types';
import type { Box } from '@/domain/whiteboard';
import { format, useI18n } from '@/i18n';
import { isOnline } from '@/services/network';
import { mergeQueryData } from '@/services/query';

import { keepBoardAnswer, type BoardAnswer } from '../student/work/board-answer';
import { handInReason } from '../student/work/hand-in-failure';
import { applySubmission, latestHandIn } from '../student/work/logic';
import { DEFAULT_TIMERS, withTimeout, type BoardEngine } from './board-engine';
import { LONG_TIMEOUT_MS, SAVE_TIMEOUT_MS } from './board-logic';

export type BoardSubmitArea = { page: number; box: Box };
export type BoardSubmitChoice = Extract<SubmitBoardRegionResult, { status: 'needsChoice' }>['items'];
/** The question belongs to the frame it was asked about, whatever has been framed or cleared since. */
type Question = { items: BoardSubmitChoice; area: BoardSubmitArea };

const round1 = (value: number) => Math.round(value * 10) / 10;
/** The sheet of the numbers is a window of its own: the page of the board has to be there first. */
const ASK_AGAIN_MS = 400;
/** «Сейчас нечего сдавать…» after a colon goes on with a small letter; «ИИ …» stays as it is. */
const afterColon = (text: string) => (/^\p{Lu}(?!\p{Lu})/u.test(text) ? text[0].toLowerCase() + text.slice(1) : text);

export type BoardSubmit = {
  /** The frame waiting for «Сдать»; null — nothing is framed. */
  area: BoardSubmitArea | null;
  setArea: (area: BoardSubmitArea | null) => void;
  /** Takes the frame off the sheet: «Отмена», another tool, the window closed. Another sheet only hides it: a call of the teacher would throw a framed solution away. */
  clear: () => void;
  busy: boolean;
  /** … without a number: the server looks which one it is, and may come back with a question. */
  finding: boolean;
  /** Hands the frame in; `itemId` — the number the frame is known to be of, or the one picked in the sheet. */
  send: (itemId?: string) => void;
  /** «Выбрать номер»: the sheet with these numbers, without a question to the server. */
  ask: (items: BoardSubmitChoice) => void;
  /** The numbers to choose from; null — no question. Closing it keeps the frame. */
  choice: BoardSubmitChoice | null;
  closeChoice: () => void;
};

export function useBoardSubmit(input: {
  lessonId: string;
  engine: BoardEngine;
  /** What has come of a frame after he had left the board; it is on the sheet again. */
  kept: BoardAnswer | null;
  onToast: (text: string) => void;
  onHandedIn: (submission: LessonSubmissionDto) => void;
}): BoardSubmit {
  const { lessonId, engine, kept, onToast, onHandedIn } = input;
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.whiteboard.submit;
  const [area, setAreaState] = useState<BoardSubmitArea | null>(kept?.area ?? null);
  const [question, setQuestion] = useState<Question | null>(null);
  /** The board is there to ask and to answer. */
  const isHere = useRef(false);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
    };
  }, []);
  // Once, as it opens.
  const [resumed] = useState(kept);
  useEffect(() => {
    if (!resumed) return;
    engine.setSubmitFrame(resumed.area);
    const { items, area: framed } = resumed;
    if (!items) return;
    const timer = setTimeout(() => setQuestion({ items, area: framed }), ASK_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [engine, resumed]);

  const forget = useCallback(() => keepBoardAnswer(queryClient, lessonId, null), [lessonId, queryClient]);
  const clear = useCallback(() => {
    setAreaState(null);
    setQuestion(null);
    engine.setSubmitFrame(null);
    forget();
  }, [engine, forget]);
  const setArea = useCallback(
    (next: BoardSubmitArea | null) => {
      setAreaState(next);
      // Another frame: what was said of the one before it is over.
      forget();
    },
    [forget],
  );
  const handInsOf = (lesson: GetLessonResponse | undefined) => (lesson?.active?.lessonId === lessonId ? (latestHandIn(lesson.active.items)?.atMs ?? 0) : 0);

  const mutation = useMutation({
    mutationFn: async ({ page, box, itemId }: BoardSubmitArea & { itemId?: string }) => {
      // The server draws the picture from the lines it has: with the last ones still on their way a solution without its end was «сдано». Not waited for without
      // the internet: nothing arrives then.
      if (!(await engine.saved(page, isOnline() ? SAVE_TIMEOUT_MS : 0))) throw ApiError.network(m.board.notDone.handIn);
      return withTimeout(
        DEFAULT_TIMERS,
        api.board.submitRegion(lessonId, {
          page,
          box: { minX: round1(box.minX), minY: round1(box.minY), maxX: round1(box.maxX), maxY: round1(box.maxY) },
          ...(itemId ? { itemId } : {}),
        }),
        LONG_TIMEOUT_MS,
      );
    },
    onMutate: () => {
      forget();
      return { before: handInsOf(queryClient.getQueryData(qk('studentWork', 'getLiveLesson'))) };
    },
    // By the options of the mutation, not of the press: they run also when the board has been left by then.
    onSuccess: (result, { page, box }) => {
      if (result.status === 'needsChoice') {
        if (isHere.current) setQuestion({ items: result.items, area: { page, box } });
        else keepBoardAnswer(queryClient, lessonId, { area: { page, box }, items: result.items, reason: null, after: null, spoken: false });
        return;
      }
      clear();
      onHandedIn(result.submission);
      onToast(format(result.submission.checkSkipped ? t.doneUnchecked : m.board.submit.done, { number: format(dict.common.numberSign, { n: result.number }) }));
      // The tab «Занятие» under the board learns of the hand-in at once, not from the read that follows: it turns to this
      // number while the student is still here, and he comes back to its check (`latestHandIn` in the student's work).
      const { submission } = result;
      mergeQueryData<GetLessonResponse>(queryClient, qk('studentWork', 'getLiveLesson'), (lesson) =>
        lesson.active?.lessonId === lessonId ? applySubmission(lesson, submission) : lesson,
      );
      void queryClient.invalidateQueries({ queryKey: ['studentWork', 'getLiveLesson'] });
      void queryClient.invalidateQueries({ queryKey: ['studentWork', 'getLiveLessonState', lessonId] });
    },
    onError: (error, { page, box }, context) => {
      // The sheet would cover the toast; the frame stays on the board.
      setQuestion(null);
      const reason = handInReason(error, { tooOften: m.studentWork.check.tooOften });
      if (!isHere.current) {
        keepBoardAnswer(queryClient, lessonId, { area: { page, box }, items: null, reason, after: reason === null ? (context?.before ?? 0) : null, spoken: false });
      }
      const text = reason ?? dict.whiteboard.errors.generic;
      // Only the answer may have been lost: the lesson shows the hand-in then.
      if (isNetworkError(error)) void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'getLiveLesson') });
      // There is nothing to press «Сдать» for once more: the frame goes, and the sentence of the server says it all.
      if (hasErrorCode(error, 'boardNothingToSubmit')) {
        if (isHere.current) clear();
        void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'getLiveLesson') });
        onToast(text);
      } else onToast(isNetworkError(error) ? failedActionText(error, m.board.notDone.handIn) : format(t.failed, { error: afterColon(text) }));
    },
  });

  const { mutate, isPending, variables } = mutation;
  const send = useCallback(
    (itemId?: string) => {
      const target = question?.area ?? area;
      if (target && !isPending) mutate({ ...target, itemId });
    },
    [area, isPending, mutate, question],
  );
  const ask = useCallback((items: BoardSubmitChoice) => setQuestion(area && { items, area }), [area]);
  const closeChoice = useCallback(() => setQuestion(null), []);

  return { area, setArea, clear, busy: isPending, finding: isPending && variables.itemId === undefined, send, ask, choice: question?.items ?? null, closeChoice };
}
