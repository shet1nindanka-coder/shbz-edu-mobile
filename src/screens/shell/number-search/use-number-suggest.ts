import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { qk, useApi, type ApiClient } from '@/api';
import type { NumberSuggestion } from '@/api/types';

import { readNumberInput, SUGGEST_DELAY_MS, type SuggestAnswer } from './logic';

function suggestOptions(api: ApiClient, query: string) {
  return queryOptions({
    queryKey: qk('shell', 'suggestNumbers', query),
    // The answer carries its question: the rows of an older one stay on the screen until the next arrives.
    queryFn: async (): Promise<SuggestAnswer> => ({ query, ...(await api.shell.suggestNumbers(query)) }),
    // Said at once: who types looks at the panel, «Найти» asks again.
    retry: false,
  });
}

export type NumberSuggest = {
  /** What stands in the field: digits. */
  typed: string;
  /** Letters were typed or pasted last: the field does not take them. */
  letters: boolean;
  onChangeText: (raw: string) => void;
  /** The last answer that arrived — while the next one is on its way, the one before it; null — nothing to show. */
  answer: SuggestAnswer | null;
  /** Why the digits in the field have no answer. */
  failure: { error: unknown } | null;
  /** «Найти» was pressed and its answer is on its way. */
  finding: boolean;
  find: () => void;
};

/**
 * Suggestions of the number search (99 §7.1). 120 ms after the last digit the numbers are asked for; the rows of the previous
 * answer stay until the next one comes, so nothing flickers between two digits. `onFound` — «Найти» of the keyboard: the first
 * FOUND number, also when it was pressed before the answer; a number only close to the typed one is not it (99 R3).
 */
export function useNumberSuggest(onFound: (item: NumberSuggestion) => void): NumberSuggest {
  const api = useApi();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState('');
  const [letters, setLetters] = useState(false);
  /** The digits asked about: `typed` after the pause. */
  const [asked, setAsked] = useState('');
  const [shown, setShown] = useState<SuggestAnswer | null>(null);
  const [findingFor, setFindingFor] = useState<string | null>(null);
  // Read in handlers and after an await, where the last render's values are old.
  const latest = useRef({ typed: '', finding: null as string | null });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const query = useQuery({ ...suggestOptions(api, asked), enabled: asked !== '' });
  if (query.data !== undefined && query.data !== shown) setShown(query.data);

  const askNow = (digits: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setAsked(digits);
  };

  const onChangeText = (raw: string) => {
    const input = readNumberInput(raw);
    setLetters(input.letters);
    if (input.digits === latest.current.typed) return;
    latest.current = { typed: input.digits, finding: null };
    setTyped(input.digits);
    setFindingFor(null);
    if (input.digits === '') {
      // An empty field has no rows, and the next digit does not bring back the old ones.
      askNow('');
      setShown(null);
      return;
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => askNow(input.digits), SUGGEST_DELAY_MS);
  };

  const find = async () => {
    const digits = latest.current.typed;
    if (digits === '' || latest.current.finding === digits) return;
    latest.current.finding = digits;
    setFindingFor(digits);
    askNow(digits);
    const answer = await queryClient.fetchQuery(suggestOptions(api, digits)).catch(() => null);
    // Another digit was typed meanwhile: it is a new question. (A failure is drawn by the query itself.)
    if (latest.current.finding !== digits) return;
    latest.current.finding = null;
    setFindingFor(null);
    const first = answer?.items[0];
    if (first) onFound(first);
  };

  return {
    typed,
    letters,
    onChangeText,
    answer: typed === '' ? null : shown,
    failure: asked !== '' && asked === typed && query.isError ? { error: query.error } : null,
    finding: findingFor !== null && findingFor === typed,
    find: () => void find(),
  };
}
