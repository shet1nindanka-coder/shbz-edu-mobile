import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';

import { parseExamKind, type ExamKind } from '@/domain/exam-kind';
import { PERSIST_MAX_AGE_MS } from '@/services/query';

// Not `qk(…)`: there is no such method. The shape of the key is what lets the entry onto the disk; a sign-out takes it with the rest.
const LAST_EXAM_KEY = ['studentStudy', 'lastExam'] as const;

/**
 * The exam whose tables were looked at last, kept on this device: the dock and the profile open «Баллы» without an address, and a
 * ninth-grader was given ЕГЭ every time (Даша, Тимур, round 7). ЕГЭ until one is chosen.
 */
export function useLastExam(): { exam: ExamKind; remember: (exam: ExamKind) => void } {
  const queryClient = useQueryClient();
  const { data } = useQuery<ExamKind>({ queryKey: LAST_EXAM_KEY, queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS });
  return { exam: parseExamKind(data), remember: (exam) => void queryClient.setQueryData<ExamKind>(LAST_EXAM_KEY, exam) };
}
