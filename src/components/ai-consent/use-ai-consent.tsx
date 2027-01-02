import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';

import type { AiMode, StudentAiConsent } from '@/api/types';
import { syncPageAiMode, type PageAiMode } from '@/domain/consent';

import { AiConsentSheet, type AiConsentAnswer } from './ai-consent-sheet';
import { AI_CONSENT_KEY, useSendAiAnswer } from './use-send-ai-answer';

export type AiConsent = {
  /** What is true on this page now: his own answer, until the server sends another value. */
  mode: AiMode;
  /**
   * Shows the window and waits until it has gone. «dismissed» — closed without an answer: nothing is sent, he is asked at the next press. The caller goes
   * on with what was begun only after «on» or «off». One who has just answered as he came in, before the page was read again, is not asked twice: his
   * answer comes at once.
   */
  ask: () => Promise<AiConsentAnswer>;
  /** He has answered in another way («Выключить проверку нейросетью» in his settings). */
  answered: (mode: 'on' | 'off') => void;
  /** The window: a sibling of `<Screen>`, or inside the window it lies over. */
  sheet: ReactElement;
};

/**
 * The student's consent to the AI on a page that gives it his work (100 §5): `serverMode` — `aiMode` of the page's data, null while it is not read. While
 * it is «ask» the page calls `ask()` at the press that would send a solution, and then does what was pressed. Most are asked as they come in
 * (`AiConsentEntry`, 101 §7); this is for the rest: a board opened by a link, an answer that could not be recorded, an only permission that was cancelled.
 */
export function useAiConsent(serverMode: AiMode | null | undefined): AiConsent {
  const queryClient = useQueryClient();
  const send = useSendAiAnswer();

  // Not read yet: as it was before the consents — nobody is asked, the server decides.
  const server = serverMode ?? 'on';
  const [remembered, setRemembered] = useState<PageAiMode>({ server, answered: null });
  const page = syncPageAiMode(remembered, server);
  // While drawing, not in an effect: the earlier answer would be seen for a moment.
  if (page !== remembered) setRemembered(page);

  const [asking, setAsking] = useState(false);
  const waiting = useRef<((answer: AiConsentAnswer) => void) | null>(null);
  const settled = useRef<AiConsentAnswer>('dismissed');
  const finish = useCallback(() => {
    waiting.current?.(settled.current);
    waiting.current = null;
    settled.current = 'dismissed';
  }, []);
  // The page was left with the window open: closed without an answer. Answered a moment ago — the answer.
  useEffect(() => finish, [finish]);

  const answered = useCallback((mode: 'on' | 'off') => setRemembered((known) => ({ ...known, answered: mode })), []);

  const mode = page.answered ?? page.server;
  const ask = useCallback(() => {
    finish();
    // Of a page that would ask him, and only of it: «Включить проверку нейросетью» after an own «no» is a question again.
    const known = mode === 'ask' ? queryClient.getQueryData<StudentAiConsent>(AI_CONSENT_KEY)?.mode : undefined;
    if (known === 'on' || known === 'off') {
      answered(known);
      return Promise.resolve<AiConsentAnswer>(known);
    }
    return new Promise<AiConsentAnswer>((resolve) => {
      waiting.current = resolve;
      setAsking(true);
    });
  }, [answered, finish, mode, queryClient]);

  const settle = (answer: AiConsentAnswer) => {
    settled.current = answer;
    if (answer !== 'dismissed') answered(answer);
    setAsking(false);
  };

  return {
    mode,
    ask,
    answered,
    // The answer is told when the window has gone: what comes next may be a window too, and iOS shows only one at a time.
    sheet: <AiConsentSheet visible={asking} send={send} onSettle={settle} onClosed={finish} />,
  };
}
