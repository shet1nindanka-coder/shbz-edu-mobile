import type { HomeworkSummaryDto } from '@/api/types';
import { isMarkOfOtherWork } from '@/domain/check-record';
import { useI18n } from '@/i18n';
import { useKeptCheckRecords, useLessonRecords, useUnsentHomeworks } from '@/providers';
import type { HomeworkNews } from '@/screens/shell';

import { leftToTeacher } from './check-model';
import { homeworkRowState } from './logic';

type RowHomework = Pick<HomeworkSummaryDto, 'id' | 'photosCount' | 'latestCheckStatus' | 'totalNumbers' | 'solvedCount' | 'numbers'>;

/**
 * What stands before the deadline of a homework: `text` in bold; `running` — in place of the deadline: a check is on, or all of it is with the
 * teacher (`withTeacher`).
 */
export type HomeworkRowWords = { text: string; running: boolean; withTeacher: boolean };

/**
 * The homeworks with nothing left of the student's own (`leftToTeacher`): their row says «у учителя» and no deadline, and nothing else may
 * call to him about them — a red «Просрочено: 1» over the list led to one (the review of round 8).
 */
export function useLeftToTeacher(homeworks: readonly Pick<RowHomework, 'id' | 'numbers'>[]): ReadonlySet<string> {
  const records = useKeptCheckRecords(homeworks.map((homework) => homework.id));
  return new Set(homeworks.filter((homework) => leftToTeacher(homework.numbers, records.get(homework.id) ?? []).all).map((homework) => homework.id));
}

/**
 * The state of a homework in words, the same in «дз», on «Обзор» and in «Расписание»; null — the deadline alone. `homeworks` — the ones it is
 * asked about: what the phone remembers of their checks tells whether a red number is to be done again (`isMarkOfOtherWork`) and what waits
 * for the teacher (`leftToTeacher`), as the page of the homework says it. `isOverdue` — the row stands by the clock and may say that the
 * homework is still taken.
 */
export function useHomeworkRowWords(homeworks: readonly Pick<RowHomework, 'id'>[]): (homework: RowHomework, news: HomeworkNews | undefined, isOverdue?: boolean) => HomeworkRowWords | null {
  const { dict, m } = useI18n();
  const onPhone = useUnsentHomeworks();
  const records = useKeptCheckRecords(homeworks.map((homework) => homework.id));
  const ofLesson = useLessonRecords();
  const t = m.studentWork.list;
  const words = {
    running: dict.student.check.running,
    unsent: t.unsent,
    changed: t.changed,
    teacher: t.withTeacher,
    redo: t.redo,
    checked: t.checked,
    new: t.isNew,
    stillOpen: t.stillOpen,
  };
  return (homework, news, isOverdue) => {
    const known = records.get(homework.id) ?? [];
    const left = leftToTeacher(homework.numbers, known);
    const state = homeworkRowState(homework, news, {
      onPhone: onPhone.has(homework.id),
      withTeacher: left.all,
      notRedo: (id) => left.ids.has(id) || (ofLesson(id) === null && isMarkOfOtherWork(known, id, 'RED')),
      isOverdue,
    });
    return state === null ? null : { text: words[state], running: state === 'running' || state === 'teacher', withTeacher: state === 'teacher' };
  };
}
