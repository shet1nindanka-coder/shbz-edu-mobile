// «Сдать решение» (95-sync-whiteboard A1.4): the framed part of the board, the hand-in and the choice of the number. The
// screen sends the frame, and the number when it knows it (`board-hand-in`) — the server draws the picture and finds the number,
// or asks. Never repeated by itself (96 R38): a failure is said in the toast, the frame stays, «Сдать» can be pressed again.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { failedActionText, hasErrorCode, isNetworkError, qk, useApi, type GetLessonResponse, type SubmitBoardRegionResult } from '@/api';
import type { LessonSubmissionDto } from '@/api/types';
import type { Box } from '@/domain/whiteboard';
import { format, useI18n } from '@/i18n';
import { mergeQueryData } from '@/services/query';

import { DEFAULT_TIMERS, withTimeout, type BoardEngine } from './board-engine';
import { LONG_TIMEOUT_MS } from './board-logic';

export type BoardSubmitArea = { page: number; box: Box };
export type BoardSubmitChoice = Extract<SubmitBoardRegionResult, { status: 'needsChoice' }>['items'];
/** The question belongs to the frame it was asked about, whatever has been framed or cleared since. */
type Question = { items: BoardSubmitChoice; area: BoardSubmitArea };

const round1 = (value: number) => Math.round(value * 10) / 10;
/** «Сейчас нечего сдавать…» after a colon goes on with a small letter; «ИИ …» stays as it is. */
const afterColon = (text: string) => (/^\p{Lu}(?!\p{Lu})/u.test(text) ? text[0].toLowerCase() + text.slice(1) : text);

export type BoardSubmit = {
  /** The frame waiting for «Сдать»; null — nothing is framed. */
  area: BoardSubmitArea | null;
  setArea: (area: BoardSubmitArea | null) => void;
  /** Takes the frame off the sheet: «Отмена», another tool or page, the window closed. */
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

export function useBoardSubmit(input: { lessonId: string; engine: BoardEngine; onToast: (text: string) => void; onHandedIn: (submission: LessonSubmissionDto) => void }): BoardSubmit {
  const { lessonId, engine, onToast, onHandedIn } = input;
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict, m } = useI18n();
  const t = dict.whiteboard.submit;
  const [area, setArea] = useState<BoardSubmitArea | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);

  const clear = useCallback(() => {
    setArea(null);
    setQuestion(null);
    engine.setSubmitFrame(null);
  }, [engine]);

  const mutation = useMutation({
    mutationFn: ({ page, box, itemId }: BoardSubmitArea & { itemId?: string }) =>
      withTimeout(
        DEFAULT_TIMERS,
        api.board.submitRegion(lessonId, {
          page,
          box: { minX: round1(box.minX), minY: round1(box.minY), maxX: round1(box.maxX), maxY: round1(box.maxY) },
          ...(itemId ? { itemId } : {}),
        }),
        LONG_TIMEOUT_MS,
      ),
    onSuccess: (result, { page, box }) => {
      if (result.status === 'needsChoice') {
        setQuestion({ items: result.items, area: { page, box } });
        return;
      }
      clear();
      onHandedIn(result.submission);
      onToast(format(result.submission.checkSkipped ? t.doneUnchecked : m.board.submit.done, { number: format(dict.common.numberSign, { n: result.number }) }));
      // The tab «Занятие» under the board learns of the hand-in at once, not from the read that follows: it turns to this
      // number while the student is still here, and he comes back to its check (`latestHandIn` in the student's work).
      const { submission } = result;
      mergeQueryData<GetLessonResponse>(queryClient, qk('studentWork', 'getLiveLesson'), (lesson) =>
        lesson.active?.lessonId === lessonId
          ? {
              ...lesson,
              active: {
                ...lesson.active,
                items: lesson.active.items.map((item) => (item.id === submission.itemId ? { ...item, submission, canSubmit: false } : item)),
              },
            }
          : lesson,
      );
      void queryClient.invalidateQueries({ queryKey: ['studentWork', 'getLiveLesson'] });
      void queryClient.invalidateQueries({ queryKey: ['studentWork', 'getLiveLessonState', lessonId] });
    },
    onError: (error) => {
      // The sheet would cover the toast; the frame stays on the board.
      setQuestion(null);
      const text = failedActionText(error, dict.whiteboard.errors.generic);
      // Only the answer may have been lost: the lesson shows the hand-in then.
      if (isNetworkError(error)) void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'getLiveLesson') });
      // There is nothing to press «Сдать» for once more: the frame goes, and the sentence of the server says it all.
      if (hasErrorCode(error, 'boardNothingToSubmit')) {
        clear();
        void queryClient.invalidateQueries({ queryKey: qk('studentWork', 'getLiveLesson') });
        onToast(text);
      } else onToast(format(t.failed, { error: afterColon(text) }));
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
