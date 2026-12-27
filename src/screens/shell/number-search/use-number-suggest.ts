import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { qk, useApi, type ApiClient } from '@/api';
import type { NumberSuggestion } from '@/api/types';
import type { NumberSuggestTopic } from '@/domain/number-suggest';

import { numberToOpen, readNumberInput, SUGGEST_DELAY_MS, withoutLeadingZeros, type SuggestAnswer } from './logic';

function suggestOptions(api: ApiClient, query: string) {
  return queryOptions({
    queryKey: qk('shell', 'suggestNumbers', query),
    // The answer carries its question: the rows of an older one stay on the screen until the next arrives.
    queryFn: async (): Promise<SuggestAnswer> => {
      const answer = await api.shell.suggestNumbers(query);
      // «0204»: a zero one types himself is kept, and there is no such number. 204 is what he looks for.
      const digits = answer.items.length > 0 ? null : withoutLeadingZeros(query);
      const again = digits === null ? null : await api.shell.suggestNumbers(digits);
      return again && again.items.length > 0 ? { ...again, near: [], query } : { ...answer, query };
    },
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
  /** «Найти» has met several numbers and none of them is the typed one: it says so until the next digit. */
  missed: boolean;
  find: () => void;
};

/**
 * Suggestions of the number search (99 §7.1). 120 ms after the last digit the numbers are asked for; the rows of the previous
 * answer stay until the next one comes, so nothing flickers between two digits. `onFound` — «Найти» of the keyboard: the typed number or
 * the only one there is (`numberToOpen`), also when it was pressed before the answer. `start` — the digits the field begins with.
 */
export function useNumberSuggest({ start = '', bank, onFound }: { start?: string; bank: readonly NumberSuggestTopic[]; onFound: (item: NumberSuggestion) => void }): NumberSuggest {
  const api = useApi();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState(start);
  const [letters, setLetters] = useState(false);
  /** The digits asked about: `typed` after the pause. */
  const [asked, setAsked] = useState(start);
  const [shown, setShown] = useState<SuggestAnswer | null>(null);
  const [findingFor, setFindingFor] = useState<string | null>(null);
  const [missedFor, setMissedFor] = useState<string | null>(null);
  // Read in handlers and after an await, where the last render's values are old.
  const latest = useRef({ typed: start, finding: null as string | null });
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
    setMissedFor(null);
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
    if (answer === null) return;
    const found = numberToOpen(answer, bank);
    if (found) onFound(found);
    else setMissedFor(digits);
  };

  return {
    typed,
    letters,
    onChangeText,
    answer: typed === '' ? null : shown,
    failure: asked !== '' && asked === typed && query.isError ? { error: query.error } : null,
    finding: findingFor !== null && findingFor === typed,
    missed: missedFor !== null && missedFor === typed,
    find: () => void find(),
  };
}
