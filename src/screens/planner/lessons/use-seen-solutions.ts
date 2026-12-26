import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import type { LessonBoardItem } from '@/api/types';
import { PERSIST_MAX_AGE_MS } from '@/services/query';

import { withSeen, type SeenSolutions } from './board-logic';

const NOTHING: SeenSolutions = {};

// Not `qk(…)`: there is no such method. The shape of the key is what lets the entry onto the disk; a sign-out takes them all.
const seenKey = (lessonId: string) => ['planner', 'seenSolutions', lessonId] as const;

/** The solutions of one lesson this device has shown to the teacher (`unseenSolution`), in a running lesson too. */
export function useSeenSolutions(lessonId: string): SeenSolutions {
  const { data: seen = NOTHING } = useQuery<SeenSolutions>({ queryKey: seenKey(lessonId), queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS });
  return seen;
}

/**
 * Notes what he has looked at. `openId` — whose numbers are open, `shown` — the number whose card is on the screen. It is written down when
 * he leaves that student: while the sheet is open the outline stays on the number, or it would go out under his eyes.
 */
export function useNoteSeen(lessonId: string, openId: string | null, shown: Pick<LessonBoardItem, 'id' | 'submission'> | null): void {
  const queryClient = useQueryClient();
  const looked = useRef<Record<string, string>>({});

  // Before the effect that notes the shown one: a change of the student first writes down what was seen of the last one.
  useEffect(
    () => () => {
      const before = queryClient.getQueryData<SeenSolutions>(seenKey(lessonId)) ?? NOTHING;
      const after = withSeen(before, looked.current);
      looked.current = {};
      if (after !== before) queryClient.setQueryData<SeenSolutions>(seenKey(lessonId), after);
    },
    [lessonId, openId, queryClient],
  );
  const itemId = shown?.id;
  const submittedAt = shown?.submission?.submittedAt;
  useEffect(() => {
    if (itemId !== undefined && submittedAt !== undefined) looked.current[itemId] = submittedAt;
  }, [itemId, submittedAt, openId]);
}
