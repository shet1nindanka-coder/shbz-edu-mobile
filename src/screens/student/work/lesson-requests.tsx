import type { ScheduleLessonDto } from '@/api/types';

import { ScheduleRequests } from '../study/schedule-requests';
import { useLessonSheet } from '../study/use-lesson-sheet';
import { openRequests } from './sync-model';

export type LessonRequestsProps = {
  /** The whole schedule; undefined — not read yet. */
  lessons: readonly ScheduleLessonDto[] | undefined;
  /** The lesson that is on: let into it a moment ago, he is here, and a schedule that still says «Ждём ответа учителя» is late. */
  currentId: string;
  /** The server-corrected now. */
  nowMs: number;
};

/**
 * The requests to join other lessons while a lesson of the student's own is on: the card of «Обзор», first under the header. The tab
 * had them only while it waited — Даша came here from «Попроситься на занятие», saw her own lesson alone and decided that nothing
 * had been sent. A row opens the window of its lesson, with «Отозвать просьбу», over this page. Without «Как только пустят, занятие
 * откроется здесь»: while his own one is on, that is not so.
 */
export function LessonRequests({ lessons, currentId, nowMs }: LessonRequestsProps) {
  const lessonSheet = useLessonSheet({ inLessonTab: true });
  const requests = openRequests(lessons ?? [], nowMs).filter((lesson) => lesson.id !== currentId);
  return (
    <>
      <ScheduleRequests lessons={requests} now={nowMs} onOpenLesson={(lesson) => lessonSheet.open(lesson.id)} testID="lesson-request" />
      {/* Not inside the card: a request taken back leaves the page with its row, and the window is still there to say so. */}
      {lessonSheet.sheet}
    </>
  );
}
