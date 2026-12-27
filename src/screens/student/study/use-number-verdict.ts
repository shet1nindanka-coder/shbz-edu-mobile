import { skipToken, useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { HomeworkNumberStatus, HomeworkSummaryDto } from '@/api/types';
import { isLookedAt, isMarkOfOtherWork } from '@/domain/check-record';
import { useCheckRecords } from '@/providers';

import { hasSeenChecks, isEarlierVerdict, isOlderMark, missingKind, numberVerdict } from '../work/check-model';
import type { NumberCheckLinesProps } from '../work/number-check-lines';
import { useKeptVerdicts } from '../work/use-kept-verdicts';

/**
 * `reading` — the page of the homework is on its way: what the checks have said will stand under the statement in a moment. `at` — when
 * that check was handed in.
 */
export type ReadNumberVerdict = { check: Omit<NumberCheckLinesProps, 'number'> | null; at: string | null; reading: boolean };

/**
 * What the checks have said about a number, for its own page: the words of its card in the homework that the page names
 * (`numberPlace`), «ещё не сдан» and «на фото не нашли» among them. The page of that homework is read once when the phone has none — a red number
 * opened from «Мой прогресс» on another device has its answer and its remark as well. `check` is null when nothing has been said,
 * or the mark is newer (`numberVerdict`). What was wrong before it was solved, and that a mark is older than the homework, are told here
 * too (`KeptVerdict.wrong`, `isOlderMark`). A homework that has never been checked has nothing to wait for, and a read that has
 * failed is waited for no longer. `spoken` — a lesson has judged the number (`useHasLessonSpoken`).
 *
 * Without the AI there are no more checks: what the last one has said is «Прошлая проверка: …», and that its photos had nothing about the
 * number is said no longer — the photos of now are of the whole homework, and the teacher will find it in them (100 §5.6).
 */
export function useNumberVerdict(
  assignment: Pick<HomeworkSummaryDto, 'id' | 'latestCheckStatus'> | null,
  number: { id: string; status: HomeworkNumberStatus | null } | null,
  spoken: boolean,
): ReadNumberVerdict {
  const api = useApi();
  const assignmentId = assignment?.id ?? null;
  const homework = useQuery({
    queryKey: qk('studentWork', 'getHomework', assignmentId ?? ''),
    queryFn: assignmentId === null ? skipToken : ({ signal }) => api.studentWork.getHomework(assignmentId, { signal }),
    staleTime: Infinity,
  });
  const check = homework.data?.assignment.latestCheck;
  const verdicts = useKeptVerdicts(assignmentId ?? '', check);
  const records = useCheckRecords(assignmentId ?? '', homework.data?.assignment);
  if (assignment === null || !number) return { check: null, at: null, reading: false };
  const kept = verdicts[number.id];
  const verdict = numberVerdict(number.status, kept?.result, isLookedAt(records, number.id, number.status));
  // The page of the number may have a mark that the page of the homework has not read yet.
  const unsolved = number.status === null || number.status === 'RED';
  const byTeacher = homework.data?.aiMode === 'off';
  const missing = !byTeacher && unsolved && check?.status === 'DONE' ? missingKind(records.find((record) => record.id === check.id), number.id) : null;
  if (verdict || missing) {
    const gallery = homework.data?.assignment.photoGallery;
    const markIsOlder = isOlderMark({ ofOtherWork: isMarkOfOtherWork(records, number.id, number.status), notFound: missing !== null, kept, spoken, seenAll: gallery !== undefined && hasSeenChecks(gallery, records) });
    return {
      check: { verdict, result: kept?.result, earlier: isEarlierVerdict(kept, check, byTeacher), missing, markIsOlder, wrong: kept?.wrong },
      at: (missing ? check?.createdAt : kept?.at) ?? null,
      reading: false,
    };
  }
  return { check: null, at: null, reading: homework.isLoading && assignment.latestCheckStatus !== null };
}
