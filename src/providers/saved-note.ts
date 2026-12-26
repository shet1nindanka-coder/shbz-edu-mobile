// A note the server has just taken, written into the pages the app keeps. No React: unit-tested in tests/student-work-cache.test.ts.
import type { QueryClient } from '@tanstack/react-query';

import { qk } from '@/api';
import type { GetHomeworkResponse, StudentNumberDetailResponse } from '@/api/types';
import { mergeQueryData } from '@/services/query/merge-query-data';

function inDetail(detail: StudentNumberDetailResponse, homeworkNumberId: string, note: string): StudentNumberDetailResponse {
  if (detail.number.id !== homeworkNumberId || detail.number.note === note) return detail;
  return { ...detail, number: { ...detail.number, note } };
}

function inHomework(homework: GetHomeworkResponse, homeworkNumberId: string, note: string): GetHomeworkResponse {
  const { numbers } = homework.assignment;
  if (!numbers.some((number) => number.homeworkNumberId === homeworkNumberId && number.note !== note)) return homework;
  return {
    ...homework,
    assignment: { ...homework.assignment, numbers: numbers.map((number) => (number.homeworkNumberId === homeworkNumberId ? { ...number, note } : number)) },
  };
}

/**
 * The page of the number and every kept homework that holds it get the note at once. A save ends after the student has left as a
 * rule (the flush on leaving, the queue after a reconnect), and the next visit starts from what is kept: the question he had just
 * written was not in the field for a second. The caller marks both stale: a write into the cache makes an entry look fresh.
 */
export function rememberSavedNote(queryClient: QueryClient, homeworkNumberId: string, note: string): void {
  for (const [key] of queryClient.getQueriesData({ queryKey: qk('studentStudy', 'getNumberDetail') })) {
    mergeQueryData<StudentNumberDetailResponse>(queryClient, key, (detail) => inDetail(detail, homeworkNumberId, note));
  }
  for (const [key] of queryClient.getQueriesData({ queryKey: qk('studentWork', 'getHomework') })) {
    mergeQueryData<GetHomeworkResponse>(queryClient, key, (homework) => inHomework(homework, homeworkNumberId, note));
  }
}
