// Whose a line is [MOBILE]. Every item of the board has its author's id and nobody's name: the names are of the people on the board now,
// and for a leader also of everybody on the lesson's own page — the author of a line may have left.
import { useQuery } from '@tanstack/react-query';
import { useCallback } from 'react';

import { qk, useApi } from '@/api';
import type { WhiteboardMember } from '@/api/types';

/** `wanted` — some name is asked for now: the page of the lesson is not read before. */
export function useBoardAuthors(input: { lessonId: string; leader: boolean; members: readonly WhiteboardMember[]; wanted: boolean }): (authorId: string) => string | null {
  const { lessonId, leader, members, wanted } = input;
  const api = useApi();
  const { data } = useQuery({
    queryKey: qk('planner', 'getLessonBoard', lessonId),
    queryFn: () => api.planner.getLessonBoard(lessonId),
    enabled: leader && wanted,
    // The page of the lesson keeps it fresh; a name does not change.
    staleTime: Infinity,
    retry: false,
  });
  const names = leader ? data : undefined;
  return useCallback(
    (authorId) =>
      members.find((member) => member.userId === authorId)?.name ??
      names?.participants.find((participant) => participant.studentId === authorId)?.studentName ??
      names?.leaders.find((entry) => entry.id === authorId)?.name ??
      null,
    [members, names],
  );
}
