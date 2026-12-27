import type { HomeworkSummaryDto } from '@/api/types';
import { isMarkOfOtherWork } from '@/domain/check-record';
import { useI18n } from '@/i18n';
import { useKeptCheckRecords, useLessonRecords, useUnsentHomeworks } from '@/providers';
import type { HomeworkNews } from '@/screens/shell';

import { homeworkRowState } from './logic';

type RowHomework = Pick<HomeworkSummaryDto, 'id' | 'photosCount' | 'latestCheckStatus' | 'totalNumbers' | 'solvedCount' | 'numbers'>;

/** What stands before the deadline of a homework: `text` in bold; `running` — in place of the deadline, a check is on. */
export type HomeworkRowWords = { text: string; running: boolean };

/**
 * The state of a homework in words, the same in «дз», on «Обзор» and in «Расписание»; null — the deadline alone. `homeworks` — the ones it is
 * asked about: what the phone remembers of their checks tells whether a red number is to be done again (`isMarkOfOtherWork`), as the page
 * of the homework says it.
 */
export function useHomeworkRowWords(homeworks: readonly Pick<RowHomework, 'id'>[]): (homework: RowHomework, news: HomeworkNews | undefined) => HomeworkRowWords | null {
  const { dict, m } = useI18n();
  const onPhone = useUnsentHomeworks();
  const records = useKeptCheckRecords(homeworks.map((homework) => homework.id));
  const ofLesson = useLessonRecords();
  const t = m.studentWork.list;
  const words = { running: dict.student.check.running, unsent: t.unsent, changed: t.changed, redo: t.redo, checked: t.checked, new: t.isNew };
  return (homework, news) => {
    const isOlder = (id: string) => ofLesson(id) === null && isMarkOfOtherWork(records.get(homework.id) ?? [], id, 'RED');
    const state = homeworkRowState(homework, news, onPhone.has(homework.id), isOlder);
    return state === null ? null : { text: words[state], running: state === 'running' };
  };
}
