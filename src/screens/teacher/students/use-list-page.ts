import { useState } from 'react';

import { listPageOf, rememberAnswer, type AnsweredPage, type ListPage, type ListPageQuery } from './list-page';

/** `listPageOf` with its memory: the last answer is state derived during render, so no frame shows the wrong list. */
export function useListPage<T>(query: ListPageQuery<T>, question: string): ListPage<T> {
  const [memory, setMemory] = useState<AnsweredPage<T>>({ question, data: undefined });
  const answered = rememberAnswer(memory, query, question);
  if (answered !== memory) setMemory(answered);
  return listPageOf(answered, query, question);
}
