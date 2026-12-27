import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { qk, useApi } from '@/api';
import type { LessonSubmissionDto } from '@/api/types';
import { keepLessonRecords, type LessonRecordOf, type LessonRecordsOf } from '@/domain/lesson-record';
import { PERSIST_MAX_AGE_MS } from '@/services/query';

import { dataBeganAt } from './demo';

/** What a lesson has said of a number: the hand-in as the student saw it there, and the mark. */
export type LessonRecord = LessonRecordOf<LessonSubmissionDto>;

// Not `qk(…)`: there is no such method. The shape of the key is what lets the entry onto the disk; a sign-out takes it with the rest.
const RECORDS_KEY = ['studentWork', 'lessonRecords'] as const;
const NONE: LessonRecordsOf<LessonSubmissionDto> = {};

/**
 * Notes what the live lesson says of every hand-in, for the time when there is no live lesson. Mounted once for a student
 * (`ShellEffects`): he may be on the board or on «обзор» when the answer comes. Nothing is requested.
 */
export function useKeepLessonRecords(): void {
  const api = useApi();
  const queryClient = useQueryClient();
  const lesson = useQuery({ queryKey: qk('studentWork', 'getLiveLesson'), queryFn: () => api.studentWork.getLiveLesson(), enabled: false }).data;
  useEffect(() => {
    if (!lesson) return;
    const kept = queryClient.getQueryData<LessonRecordsOf<LessonSubmissionDto>>(RECORDS_KEY) ?? NONE;
    const records = keepLessonRecords(kept, lesson.active, Date.now());
    if (records !== kept) queryClient.setQueryData(RECORDS_KEY, records);
  }, [lesson, queryClient]);
}

/** What the last lesson with a hand-in of this number has said of it; null — none this phone has seen within a week. */
export function useLessonRecord(homeworkNumberId: string): LessonRecord | null {
  return useLessonRecords()(homeworkNumberId);
}

/** The same of many numbers. */
export function useLessonRecords(): (homeworkNumberId: string) => LessonRecord | null {
  const { data = NONE } = useQuery<LessonRecordsOf<LessonSubmissionDto>>({ queryKey: RECORDS_KEY, queryFn: skipToken, staleTime: Infinity, gcTime: PERSIST_MAX_AGE_MS });
  return (homeworkNumberId) => {
    const record = data[homeworkNumberId];
    // New demo data have the same ids and know nothing of that lesson.
    return record && record.seenAt >= dataBeganAt() ? record : null;
  };
}
