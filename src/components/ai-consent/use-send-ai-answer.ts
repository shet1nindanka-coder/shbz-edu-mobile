import { useQueryClient } from '@tanstack/react-query';

import { failedActionText, hasErrorCode, isNetworkError, qk, useApi } from '@/api';
import type { StudentAiConsent } from '@/api/types';
import { useI18n } from '@/i18n';
import { CONSENT_VERSION } from '@/lib/legal/documents/consent';

/** The pupil's answer as the server has it: whether he is asked at the entry, what his profile says. */
export const AI_CONSENT_KEY = qk('consent', 'getAiConsent');

/** What is read again once the student has answered: everything of his that carries `aiMode`. */
const AFTER_ANSWER = [
  qk('consent'),
  qk('studentWork', 'listHomeworks'),
  qk('studentWork', 'getHomework'),
  qk('studentWork', 'getLiveLesson'),
  qk('studentStudy', 'getHomeworkDeadlines'),
  qk('studentStudy', 'getNumberDetail'),
] as const;

/**
 * Writes the pupil's answer about the AI, from the window at the entry and from the one at a hand-in alike. Resolves with the text of the refusal; null —
 * it is written, and known to every page at once: who has pressed «Разрешаю» and then «Сдать» is not asked twice.
 */
export function useSendAiAnswer(): (allow: boolean) => Promise<string | null> {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict } = useI18n();
  const failed = dict.consent.student.failed;

  return async (allow) => {
    const readAgain = () => {
      for (const queryKey of AFTER_ANSWER) void queryClient.invalidateQueries({ queryKey });
    };
    let saved: StudentAiConsent;
    try {
      saved = await api.consent.setAiConsent({ allow, version: CONSENT_VERSION });
      // Written, and yet it has not turned the AI on: the words of this app are older than the oldest ones that count (100 R7). Gone on as after a
      // «yes», the check would be refused, and he would be asked the same thing at every press.
      if (allow && saved.mode !== 'on') return failed;
    } catch (error) {
      // Only the answer may have been lost: when the server has what he pressed, it is written.
      const known = isNetworkError(error) ? await api.consent.getAiConsent().catch(() => null) : null;
      if (known?.mode !== (allow ? 'on' : 'off')) {
        // A parent or the school has said «no» meanwhile: there is nothing to ask any more, and the pages say so.
        if (hasErrorCode(error, 'aiConsentBlocked')) readAgain();
        return failedActionText(error, failed);
      }
      saved = known;
    }
    queryClient.setQueryData<StudentAiConsent>(AI_CONSENT_KEY, saved);
    readAgain();
    return null;
  };
}
