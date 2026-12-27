import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react';

import { failedActionText, isNetworkError, qk, useApi } from '@/api';
import type { AiMode } from '@/api/types';
import { syncPageAiMode, type PageAiMode } from '@/domain/consent';
import { useI18n } from '@/i18n';
import { CONSENT_VERSION } from '@/lib/legal/documents/consent';

import { AiConsentSheet, type AiConsentAnswer } from './ai-consent-sheet';

/** What is read again once the student has answered: everything of his that carries `aiMode`. */
const AFTER_ANSWER = [
  qk('consent'),
  qk('studentWork', 'listHomeworks'),
  qk('studentWork', 'getHomework'),
  qk('studentWork', 'getLiveLesson'),
  qk('studentStudy', 'getHomeworkDeadlines'),
  qk('studentStudy', 'getNumberDetail'),
] as const;

export type AiConsent = {
  /** What is true on this page now: his own answer, until the server sends another value. */
  mode: AiMode;
  /**
   * Shows the window and waits until it has gone. «dismissed» — closed without an answer: nothing is sent, he is asked at the next press. The caller goes
   * on with what was begun only after «on» or «off».
   */
  ask: () => Promise<AiConsentAnswer>;
  /** He has answered in another way («Выключить проверку нейросетью» in his settings). */
  answered: (mode: 'on' | 'off') => void;
  /** The window: a sibling of `<Screen>`, or inside the window it lies over. */
  sheet: ReactElement;
};

/**
 * The student's consent to the AI on a page that gives it his work (100 §5): `serverMode` — `aiMode` of the page's data, null while it is not read. While
 * it is «ask» the page calls `ask()` at the press that would send a solution, and then does what was pressed.
 */
export function useAiConsent(serverMode: AiMode | null | undefined): AiConsent {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict } = useI18n();
  const failed = dict.consent.student.failed;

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

  const ask = useCallback(() => {
    finish();
    return new Promise<AiConsentAnswer>((resolve) => {
      waiting.current = resolve;
      setAsking(true);
    });
  }, [finish]);

  const answered = useCallback((mode: 'on' | 'off') => setRemembered((known) => ({ ...known, answered: mode })), []);

  const send = async (allow: boolean): Promise<string | null> => {
    try {
      const saved = await api.consent.setAiConsent({ allow, version: CONSENT_VERSION });
      // Written, and yet it has not turned the AI on: the words of this app are older than the oldest ones that count (100 R7). Gone on as after a
      // «yes», the check would be refused, and he would be asked the same thing at every press.
      if (allow && saved.mode !== 'on') return failed;
    } catch (error) {
      // Only the answer may have been lost: when the server has what he pressed, it is written.
      const known = isNetworkError(error) ? await api.consent.getAiConsent().catch(() => null) : null;
      if (known?.mode !== (allow ? 'on' : 'off')) return failedActionText(error, failed);
    }
    for (const queryKey of AFTER_ANSWER) void queryClient.invalidateQueries({ queryKey });
    return null;
  };

  const settle = (answer: AiConsentAnswer) => {
    settled.current = answer;
    if (answer !== 'dismissed') answered(answer);
    setAsking(false);
  };

  return {
    mode: page.answered ?? page.server,
    ask,
    answered,
    // The answer is told when the window has gone: what comes next may be a window too, and iOS shows only one at a time.
    sheet: <AiConsentSheet visible={asking} send={send} onSettle={settle} onClosed={finish} />,
  };
}
