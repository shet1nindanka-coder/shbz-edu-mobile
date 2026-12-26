import type { HomeworkSummaryDto } from '@/api/types';
import { useI18n } from '@/i18n';
import { useUnsentHomeworks } from '@/providers';
import type { HomeworkNews } from '@/screens/shell';

import { homeworkRowState } from './logic';

type RowHomework = Pick<HomeworkSummaryDto, 'id' | 'photosCount' | 'latestCheckStatus' | 'totalNumbers' | 'solvedCount'>;

/** What stands before the deadline of a homework: `text` in bold; `running` — in place of the deadline, a check is on. */
export type HomeworkRowWords = { text: string; running: boolean };

/** The state of a homework in words, the same in «дз», on «Обзор» and in «Расписание»; null — the deadline alone. */
export function useHomeworkRowWords(): (homework: RowHomework, news: HomeworkNews | undefined) => HomeworkRowWords | null {
  const { dict, m } = useI18n();
  const onPhone = useUnsentHomeworks();
  const t = m.studentWork.list;
  const words = { running: dict.student.check.running, unsent: t.unsent, checked: t.checked, new: t.isNew, changed: t.changed };
  return (homework, news) => {
    const state = homeworkRowState(homework, news, onPhone.has(homework.id));
    return state === null ? null : { text: words[state], running: state === 'running' };
  };
}
