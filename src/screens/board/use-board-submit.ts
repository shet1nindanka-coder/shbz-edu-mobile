// «Сдать решение» (95-sync-whiteboard A1.4): the framed part of the board, the hand-in and the choice of the number. The
// screen sends only the frame — the server draws the picture and finds the number, or asks. Never repeated by itself
// (96 R38): a failure is said in the toast, the frame stays, «Сдать» can be pressed again.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { errorText, qk, useApi, type GetLessonResponse, type SubmitBoardRegionResult } from '@/api';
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

export type BoardSubmit = {
  /** The frame waiting for «Сдать»; null — nothing is framed. */
  area: BoardSubmitArea | null;
  setArea: (area: BoardSubmitArea | null) => void;
  /** Takes the frame off the sheet: «Отмена», another tool or page, the window closed. */
  clear: () => void;
  busy: boolean;
  /** Hands the frame in; `itemId` — the number picked in the sheet. */
  send: (itemId?: string) => void;
  /** The numbers to choose from; null — no question. Closing it keeps the frame. */
  choice: BoardSubmitChoice | null;
  closeChoice: () => void;
};

export function useBoardSubmit(input: { lessonId: string; engine: BoardEngine; onToast: (text: string) => void }): BoardSubmit {
  const { lessonId, engine, onToast } = input;
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict } = useI18n();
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
      onToast(format(result.submission.checkSkipped ? t.doneUnchecked : t.done, { number: format(dict.common.numberSign, { n: result.number }) }));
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
      onToast(format(t.failed, { error: errorText(error, dict.whiteboard.errors.generic) }));
    },
  });

  const { mutate, isPending } = mutation;
  const send = useCallback(
    (itemId?: string) => {
      const target = itemId === undefined ? area : question?.area;
      if (target && !isPending) mutate({ ...target, itemId });
    },
    [area, isPending, mutate, question],
  );
  const closeChoice = useCallback(() => setQuestion(null), []);

  return { area, setArea, clear, busy: isPending, send, choice: question?.items ?? null, closeChoice };
}
