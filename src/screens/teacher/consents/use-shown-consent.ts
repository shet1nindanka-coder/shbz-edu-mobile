import type { StudentConsentRow } from '@/api/types';
import { loadFailureOf } from '@/components/load-failure';

import { useSendConsent, type SendConsent } from './use-send-consent';
import { useStudentConsent } from './use-student-consent';

export type ShownConsent = {
  row: StudentConsentRow;
  send: SendConsent;
  failure: { error: unknown } | null;
};

/**
 * One student of the list with his message: the row is here at once, the parent's link is read as he is opened. What was read last wins — after
 * «Отправить ссылку» the state is another one before the list has come again.
 */
export function useShownConsent(listed: StudentConsentRow): ShownConsent {
  const consent = useStudentConsent(listed.id);
  const send = useSendConsent(consent.data);
  return { row: consent.data ?? listed, send, failure: consent.data ? null : loadFailureOf(consent) };
}
