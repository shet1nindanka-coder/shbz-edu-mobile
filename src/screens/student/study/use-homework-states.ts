import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';
import { useHomeworkNews } from '@/screens/shell';

import { useHomeworkRowWords, type HomeworkRowWords } from '../work/use-homework-row-state';

/** What waits in the homeworks of the page, by id. */
export type HomeworkStates = ReadonlyMap<string, HomeworkRowWords>;

/**
 * «фото не сдано», «Проверяется…», «новое» of the homeworks in «Расписание»: the words their rows have on «Обзор» and in «дз»
 * (`HomeworkCard`). The deadlines the page is made of know nothing of photos, and one homework had two different rows (Полина). The list
 * is one cache entry with those pages; while the phone has none, the rows are without the word. `query` — for the refresh of the page.
 */
export function useHomeworkStates() {
  const api = useApi();
  const news = useHomeworkNews();
  const query = useQuery({
    queryKey: qk('studentWork', 'listHomeworks'),
    queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }),
  });
  const wordsOf = useHomeworkRowWords(query.data?.assignments ?? []);
  const states: HomeworkStates = new Map(
    (query.data?.assignments ?? []).flatMap((homework) => {
      const words = wordsOf(homework, news.get(homework.id));
      return words ? [[homework.id, words] as const] : [];
    }),
  );
  return { query, states };
}
