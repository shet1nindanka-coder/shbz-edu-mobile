// What a list that comes in portions («Ученики», «Звонки», «Занятия», the developer's «Расписание») shows while it is
// asked for more, for something else, or when the answer did not arrive. No React — unit-tested in
// tests/list-portions.test.ts; the hook is `use-list-page.ts`.

/** The part of a query result this file reads (TanStack Query with `placeholderData: keepPreviousData`). */
export type ListPageQuery<T> = {
  data?: T;
  isPlaceholderData: boolean;
  isError: boolean;
  error: unknown;
  failureReason?: unknown;
  fetchStatus: 'fetching' | 'paused' | 'idle';
};

/** The last answer that arrived, and the question it was given to. */
export type AnsweredPage<T> = { question: string; data: T | undefined };

export type ListPage<T> = {
  /** What stands on the screen: the answer, or the previous one while the next is on its way. */
  page: T | undefined;
  /** The question whose answer `page` is — the reset key of the rows seen. */
  question: string;
  /** The rows of the previous question while the new one loads: they are dimmed (the site's `.shbz-list-results`). */
  switching: boolean;
  /** «Показать ещё» is on its way: the rows stay as they are, only the button spins. */
  growing: boolean;
  /** «Показать ещё» did not arrive: the rows stay, the footer says why and asks again. */
  growFailure: { error: unknown } | null;
};

/** The answer of this very request; undefined while the previous one stands in for it, and after a failure. */
function answerOf<T>(query: ListPageQuery<T>): T | undefined {
  return query.isPlaceholderData ? undefined : query.data;
}

/** The memory after a render; the same object when there is no news. */
export function rememberAnswer<T>(answered: AnsweredPage<T>, query: ListPageQuery<T>, question: string): AnsweredPage<T> {
  const answer = answerOf(query);
  if (answer === undefined || (answered.question === question && answered.data === answer)) return answered;
  return { question, data: answer };
}

/**
 * `question` — what the list was asked for without the size of the portion (the tab, the search, the filters): a larger
 * portion of the same question never dims, drops or moves the rows that are already read; a new question starts afresh.
 */
export function listPageOf<T>(answered: AnsweredPage<T>, query: ListPageQuery<T>, question: string): ListPage<T> {
  const answer = answerOf(query);
  const same = answered.question === question;
  const page = query.data ?? (same ? answered.data : undefined);
  // Offline the request waits for the connection instead of failing: say so, do not spin forever.
  const parked = query.isPlaceholderData && query.fetchStatus === 'paused';
  const failed = same && page !== undefined && answer === undefined && (query.isError || parked);
  return {
    page,
    question: same ? question : answered.question,
    switching: query.isPlaceholderData && !same,
    growing: query.isPlaceholderData && same && !parked,
    growFailure: failed ? { error: query.isError ? query.error : (query.failureReason ?? null) } : null,
  };
}
