// Which number the frame of «Сдать» is of (`board-hand-in`): the lesson of this board as the tab «Занятие» has it. The tab under the
// board keeps it, and `lesson-activity` refreshes it for both; without it everything goes as the server decides.
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { qk, useApi } from '@/api';
import type { AiMode } from '@/api/types';
import type { WhiteboardItem } from '@/domain/whiteboard';

import { framedNumbers, handInQuestion, type HandInQuestion, type LessonNumber } from './board-hand-in';
import type { BoardSubmitArea } from './use-board-submit';

export type BoardHandIn = {
  /** The numbers of the lesson; null — not known. */
  numbers: readonly LessonNumber[] | null;
  /** The numbers of the cards in the frame. */
  framed: string[];
  question: HandInQuestion;
  /** The statement of the number the frame is handed in as; null — not known, or it has none. */
  condition: string | null;
  /**
   * May the AI check what he hands in, as the lesson says it — when it was read after the board: the board is not read again under a drawing hand, and he
   * may have answered on another page, or here a moment before he left. Null — the board knows better.
   */
  aiMode: AiMode | null;
};

export function useBoardHandIn(input: {
  lessonId: string;
  /** A student, while the lesson takes solutions. */
  enabled: boolean;
  /** «Сдать» is in the hand. */
  chosen: boolean;
  /** The texts of the page the frame is on. */
  items: readonly WhiteboardItem[];
  area: BoardSubmitArea | null;
  /** When the board was read. */
  readAt: number;
}): BoardHandIn {
  const { lessonId, enabled, chosen, items, area, readAt } = input;
  const api = useApi();
  const { data, dataUpdatedAt, refetch } = useQuery({
    queryKey: qk('studentWork', 'getLiveLesson'),
    queryFn: ({ signal }) => api.studentWork.getLiveLesson({ signal }),
    enabled,
  });
  // A check may have ended since: «уже принят» of a minute ago would keep a number from being handed in.
  useEffect(() => {
    if (enabled && chosen) void refetch({ cancelRefetch: false });
  }, [chosen, enabled, refetch]);

  const numbers = enabled && data?.active?.lessonId === lessonId ? data.active.items : null;
  const framed = area ? framedNumbers(items, area) : [];
  const question = handInQuestion(numbers, framed);
  const condition = question.kind === 'number' ? (numbers?.find((item) => item.id === question.itemId)?.conditionLatex?.trim() ?? '') : '';
  return { numbers, framed, question, condition: condition || null, aiMode: enabled && data && dataUpdatedAt > readAt ? data.aiMode : null };
}
