import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import type { HomeworkDeadlinesResponse } from '@/api/types';
import { homeworkWait } from '@/domain/homework-wait';
import { uncapitalized } from '@/domain/text';
import { useI18n } from '@/i18n';
import { useUnsentHomeworks } from '@/providers';
import { useHomeworkNews } from '@/screens/shell';

import { isHomeworkCompleted } from '../work/logic';
import { useHomeworkRowWords, type HomeworkRowWords } from '../work/use-homework-row-state';

/** What waits in the homeworks of the page, by the id of the homework. */
export type HomeworkStates = ReadonlyMap<string, HomeworkRowWords>;

/**
 * «фото не сдано», «Проверяется…», «можно сдать» of the homeworks in «Расписание»: the words their rows have on «Обзор» and in «дз»
 * (`HomeworkCard`). The deadlines the page is made of know nothing of photos, and one homework had two different rows (Полина). The list
 * is one cache entry with those pages; while the phone has none, the rows are without the word — but for «сдано, ждёт проверки», which the
 * deadlines know themselves (`handedIn`): a homework that was in time stood red, «просрочено», until the list came. `now` — the
 * server-corrected clock; `deadlines` — the answer the page is made of; `query` — for the refresh of the page.
 */
export function useHomeworkStates(now: number, deadlines: HomeworkDeadlinesResponse | undefined) {
  const api = useApi();
  const { dict } = useI18n();
  const onPhone = useUnsentHomeworks();
  const news = useHomeworkNews();
  const query = useQuery({
    queryKey: qk('studentWork', 'listHomeworks'),
    queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }),
  });
  const wordsOf = useHomeworkRowWords(query.data?.assignments ?? [], query.data?.aiMode ?? 'on');
  const states: HomeworkStates = new Map(
    query.data
      ? query.data.assignments.flatMap((homework) => {
          const words = wordsOf(homework, news.get(homework.id), now);
          return words ? [[homework.id, words] as const] : [];
        })
      : (deadlines?.items ?? []).flatMap((homework) => {
          const wait = homeworkWait(
            // Of photos the deadlines say only that they were in time; one that came late has its word when the list has come, and so has a large
            // homework of which only a part is sent (102 · 9.13): how many photos there are is not known here.
            { ...homework, completed: isHomeworkCompleted(homework), photosCount: 0, photosReviewed: false },
            { aiChecks: deadlines?.aiMode !== 'off', allLeftToTeacher: false, onPhone: onPhone.has(homework.id), running: false },
            now,
          );
          if (!wait) return [];
          const alone = wait.deadline === 'none';
          return [[homework.id, { text: uncapitalized(dict.student.deadlineList.handedInBadge), calm: true, running: alone, waits: alone ? 'alone' : 'beside', settled: true, unsent: false }] as const];
        }),
  );
  return { query, states };
}
