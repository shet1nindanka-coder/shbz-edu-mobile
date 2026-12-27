import type { TeacherStudentLesson } from '@/api/types';
import { useStudentNextLessonRead } from '@/components/student-next-lesson';
import { formatLessonWhen } from '@/domain/lesson-when';
import { useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';

import { newcomerLesson } from './about-logic';
import { useTeacherScheduleRead } from './use-other-lesson';

export type ComingLessonView = {
  /** Its page; null — the lesson of another teacher. */
  lessonId: string | null;
  /** «Первое занятие», «Ближайшее занятие» once he has had one. */
  label: string;
  /** «Открытое занятие Производная», «вт, 29 декабря, 15:00», «с другим учителем»: what is known of it. */
  facts: string[];
};

/**
 * The lesson of a student who has had none yet (`newcomerLesson`), in words. `known` — what it is made of has been read: until then the
 * page must not say that there is none. A read that did not come (null) is not waited for: «Занятий пока не было» stood as a grey bar for as
 * long as the page was open.
 */
export function useComingLesson(student: { id: string; name: string }, lessons: readonly TeacherStudentLesson[] | null | undefined, now: number): { lesson: ComingLessonView | null; known: boolean } {
  const { dict, m, locale, zone } = useI18n();
  const mt = m.teacher.card;
  const schedule = useTeacherScheduleRead();
  const nextLesson = useStudentNextLessonRead(student);
  const isTeacher = useCurrentUser().role === 'TEACHER';
  const next = newcomerLesson(lessons ?? undefined, nextLesson.at, schedule ?? undefined, now);
  const known = lessons !== undefined && (schedule !== undefined || !isTeacher) && (next !== null || !nextLesson.reading);
  if (!next) return { lesson: null, known };
  const facts = [next.name, formatLessonWhen(next.at, now, locale, dict.planner.common.days, zone), next.withOther ? mt.withOther : null];
  return {
    lesson: {
      lessonId: next.lessonId,
      label: lessons?.some((lesson) => lesson.status === 'FINISHED') ? mt.nextLesson : mt.firstLesson,
      facts: facts.filter((fact): fact is string => fact !== null),
    },
    known,
  };
}
