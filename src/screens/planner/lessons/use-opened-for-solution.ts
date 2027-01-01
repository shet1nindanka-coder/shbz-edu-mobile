import { useState } from 'react';

import type { LessonBoardItem, LessonBoardParticipant } from '@/api/types';

import { itemAttention, openedForSolution, type OpenedForSolution } from './board-logic';

const NOBODY: OpenedForSolution = { who: null, ids: [] };

/**
 * Which numbers of the student whose numbers are open stand with their solution over the statement (`BoardItemCard`). Kept by the page and not by the
 * card: «Решение и ответ» takes the sheet of a phone away, and after «решила» the sheet came back with the photo under the statement, half behind the
 * marks (Анна, round 10). `worked` — undefined, once his numbers are closed.
 */
export function useOpenedForSolution(worked: LessonBoardParticipant | undefined, isUnseen: (item: LessonBoardItem) => boolean): (itemId: string) => boolean {
  const [opened, setOpened] = useState(NOBODY);
  const waiting = (worked?.items ?? []).filter((item) => itemAttention(item) !== null || isUnseen(item)).map((item) => item.id);
  const next = openedForSolution(opened, worked?.id ?? null, waiting);
  if (next !== opened) setOpened(next);
  return (itemId) => next.ids.includes(itemId);
}
