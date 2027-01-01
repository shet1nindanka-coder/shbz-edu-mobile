import type { ScheduleLessonDto } from '@/api/types';
import { useI18n } from '@/i18n';

import { lessonWhen } from '../study/schedule-model';
import { ScheduleRequests } from '../study/schedule-requests';
import { useLessonSheet } from '../study/use-lesson-sheet';
import { requestsBeside } from './sync-model';

export type LessonRequestsProps = {
  /** The whole schedule; undefined — not read yet. */
  lessons: readonly ScheduleLessonDto[] | undefined;
  /** The lesson that is on: let into it a moment ago, he is here, and a schedule that still says «Ждём ответа учителя» is late. */
  currentId: string;
  /** The server-corrected now. */
  nowMs: number;
};

/**
 * The requests to join other lessons while a lesson of the student's own is on, first under the header (`ScheduleRequests`). The tab had them
 * only while it waited — Даша came here from «Попроситься на занятие», saw her own lesson alone and decided that nothing had been sent. Without
 * «Как только пустят, занятие откроется здесь»: while his own one is on, that is not so.
 */
export function LessonRequests({ lessons, currentId, nowMs }: LessonRequestsProps) {
  const lessonSheet = useLessonSheet({ inLessonTab: true });
  const { dict, locale, zone } = useI18n();
  const requests = requestsBeside(lessons ?? [], currentId, nowMs).map((lesson) => ({
    lessonId: lesson.id,
    name: lesson.nameNearTime,
    when: lessonWhen(lesson, nowMs, locale, zone, dict.schedule.nextUp),
    teacherNames: lesson.teacherNames,
  }));
  return (
    <>
      <ScheduleRequests requests={requests} onOpenLesson={lessonSheet.open} testID="lesson-requests" rowTestID="lesson-request" />
      {/* Not inside the card: a request taken back leaves the page with its row, and the window is still there to say so. */}
      {lessonSheet.sheet}
    </>
  );
}
