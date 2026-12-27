import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { qk, useApi } from '@/api';
import type { GetHomeworkResponse, GetHomeworksResponse, HomeworkNumberStatus, StudentNumberDetailResponse, StudentProgressTopicsResponse } from '@/api/types';
import type { NumberSuggestTopic } from '@/domain/number-suggest';
import { useCurrentUser } from '@/providers';

import { studentBank, studentMarks, type KnownNumbers } from './logic';

/** The bank changes a few times a week, and the search asks for it at every opening. */
const BANK_STALE_MS = 10 * 60_000;

const NO_TOPICS: readonly NumberSuggestTopic[] = [];
const NO_MARKS: ReadonlyMap<string, HomeworkNumberStatus> = new Map();

export type NumberBank = {
  /** What the numbers that END with the digits are looked for in; empty — not known, and nothing is said of it. */
  bank: readonly NumberSuggestTopic[];
  /** The student's own marks, by the number without its zeros; of the staff there are none. */
  marks: ReadonlyMap<string, HomeworkNumberStatus>;
  /** The pages of numbers a student has opened: all that he finds without a connection. */
  opened: readonly StudentNumberDetailResponse[];
};

/**
 * The numbers the search knows besides the answers of the server. The staff has the bank of the planner, one entry with «Добавить номер».
 * A student has only what is in his phone — «Мой прогресс» and his homeworks —, read once when the window opens; nothing is asked for.
 */
export function useNumberBank(): NumberBank {
  const api = useApi();
  const queryClient = useQueryClient();
  const isStudent = useCurrentUser().role === 'STUDENT';
  const { data } = useQuery({
    queryKey: qk('planner', 'getNumberBank'),
    queryFn: () => api.planner.getNumberBank(),
    staleTime: BANK_STALE_MS,
    enabled: !isStudent,
  });
  const own = useMemo(() => (isStudent ? knownToStudent(queryClient) : null), [isStudent, queryClient]);
  const ofStaff = useMemo(
    () => data?.topics.map(({ topicId, topicTitle, numbers }) => ({ id: topicId, title: topicTitle, homeworkNumbers: numbers })) ?? NO_TOPICS,
    [data],
  );
  return own ?? { bank: ofStaff, marks: NO_MARKS, opened: [] };
}

function knownToStudent(queryClient: QueryClient): NumberBank {
  const progress = queryClient.getQueryState<StudentProgressTopicsResponse>(qk('studentStudy', 'getProgressTopics'));
  const homeworks = queryClient.getQueryState<GetHomeworksResponse>(qk('studentWork', 'listHomeworks'));
  const known: KnownNumbers = {
    progress: progress?.data ? { topics: progress.data.topics, at: progress.dataUpdatedAt } : null,
    homeworks: homeworks?.data ? { assignments: homeworks.data.assignments, at: homeworks.dataUpdatedAt } : null,
  };
  const pages = queryClient.getQueriesData<GetHomeworkResponse>({ queryKey: qk('studentWork', 'getHomework') }).flatMap(([, page]) => page?.assignment.numbers ?? []);
  const titleOf = new Map(pages.map(({ homeworkNumberId, topicId, topicTitle }) => [homeworkNumberId, { id: topicId, title: topicTitle }]));
  const opened = queryClient.getQueriesData<StudentNumberDetailResponse>({ queryKey: qk('studentStudy', 'getNumberDetail') }).flatMap(([, detail]) => detail ?? []);
  return { bank: studentBank(known, titleOf), marks: studentMarks(known), opened };
}
