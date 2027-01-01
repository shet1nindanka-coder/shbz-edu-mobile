import { useQueries } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { TeacherHomeworkAssignment } from '@/api/types';

import { doubtCandidates, doubtKey, isDoubtOpen, type OpenDoubts } from './review-logic';

/**
 * The marked numbers that wait for the teacher all the same: the AI could not judge them and no mark has been made since
 * (`doubtCandidates`). By homework id. The answer is in the history of the number, its first page is enough — the newest
 * entries; while it is on its way, and when it did not come, the number does not wait: a chip that goes out by itself is worse
 * than one that comes a moment later. `answered` — the doubts the teacher has answered on this page (`doubtKey`). `read` — every one of
 * those histories has come, or will not.
 */
export function useOpenDoubts(
  studentId: string,
  assignments: readonly TeacherHomeworkAssignment[],
  answered: ReadonlySet<string>,
): { open: ReadonlyMap<string, OpenDoubts>; read: boolean } {
  const api = useApi();
  const candidates = doubtCandidates(assignments);
  const numberIds = [...new Set(candidates.map((candidate) => candidate.homeworkNumberId))];
  const histories = useQueries({
    queries: numberIds.map((homeworkNumberId) => ({
      queryKey: qk('teacherStudents', 'getProgressHistory', studentId, homeworkNumberId),
      queryFn: () => api.teacherStudents.getProgressHistory(studentId, homeworkNumberId),
    })),
  });
  const open = new Map<string, Set<string>>();
  for (const candidate of candidates) {
    const history = histories[numberIds.indexOf(candidate.homeworkNumberId)]?.data;
    if (!history || answered.has(doubtKey(candidate)) || !isDoubtOpen(candidate.checkedAt, history.entries)) continue;
    const ids = open.get(candidate.assignmentId) ?? new Set<string>();
    open.set(candidate.assignmentId, ids.add(candidate.homeworkNumberId));
  }
  return { open, read: histories.every((history) => !history.isPending) };
}
