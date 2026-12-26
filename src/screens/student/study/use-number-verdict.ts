import { skipToken, useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { HomeworkNumberStatus } from '@/api/types';
import { isMissingIn } from '@/domain/check-record';
import { useCheckRecords } from '@/providers';

import { isEarlierVerdict, numberVerdict } from '../work/check-model';
import type { NumberCheckLinesProps } from '../work/number-check-lines';
import { useKeptVerdicts } from '../work/use-kept-verdicts';

/**
 * What the checks have said about a number, for its own page: the words of its card in the homework that the page names
 * (`numberPlace`), «на фото не нашли» among them. The page of that homework is read once when the phone has none — a red number
 * opened from «Мой прогресс» on another device has its answer and its remark as well. Null — nothing has been said, or the mark
 * is newer (`numberVerdict`).
 */
export function useNumberVerdict(
  assignmentId: string | null,
  number: { id: string; status: HomeworkNumberStatus | null } | undefined,
): Omit<NumberCheckLinesProps, 'number'> | null {
  const api = useApi();
  const homework = useQuery({
    queryKey: qk('studentWork', 'getHomework', assignmentId ?? ''),
    queryFn: assignmentId === null ? skipToken : ({ signal }) => api.studentWork.getHomework(assignmentId, { signal }),
    staleTime: Infinity,
  });
  const check = homework.data?.assignment.latestCheck;
  const verdicts = useKeptVerdicts(assignmentId ?? '', check);
  const records = useCheckRecords(assignmentId ?? '', homework.data?.assignment);
  if (assignmentId === null || !number) return null;
  const kept = verdicts[number.id];
  const verdict = numberVerdict(number.status, kept?.result);
  // The page of the number may have a mark that the page of the homework has not read yet.
  const unsolved = number.status === null || number.status === 'RED';
  const notFound = unsolved && check?.status === 'DONE' && isMissingIn(records.find((record) => record.id === check.id), number.id);
  return verdict || notFound ? { verdict, result: kept?.result, earlier: isEarlierVerdict(kept, check), notFound } : null;
}
