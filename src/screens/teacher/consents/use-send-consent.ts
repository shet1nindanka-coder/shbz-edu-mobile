import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { failedActionText, qk, useApi } from '@/api';
import type { StudentConsentView } from '@/api/types';
import { parentMessage } from '@/domain/consent-text';
import { useI18n } from '@/i18n';
import { canShareText, shareText } from '@/services/share';
import type { IconName } from '@/ui';

import { messageKind } from './words';

export type SendConsent = {
  /** «Отправить ссылку», «Напомнить»; where there is no share sheet the button copies, and is called so. */
  label: string;
  icon: IconName;
  /** The message as it is sent; null — the link is not read yet. */
  message: string | null;
  pending: boolean;
  /** «Сообщение скопировано — вставьте его в личный чат с родителем». */
  copied: string | null;
  /** The message has gone and the school does not know of it. */
  error: string | null;
  send: () => Promise<void>;
  /** The window has closed: opened again it says nothing of the last copy. */
  forget: () => void;
};

/**
 * The one button of a consent (100 §6.1): the ready message to the parent goes to the share sheet of the phone, and then the link is marked as
 * sent — «Сообщение родителю подготовила Анна, 28 дек.», for every teacher. Closed without a choice, nothing is marked.
 */
export function useSendConsent(consent: StudentConsentView | undefined): SendConsent {
  const api = useApi();
  const queryClient = useQueryClient();
  const { dict } = useI18n();
  const t = dict.consent.teacher;
  // What has been copied, until the window closes: marked as sent, a reminder becomes a message, and over «Сообщение скопировано» stood another text
  // than the one in the clipboard — copied once more, it was a second letter to the parent.
  const [copied, setCopied] = useState<'link' | 'reminder' | null>(null);
  const mark = useMutation({
    mutationFn: ({ id, kind }: { id: string; kind: 'link' | 'reminder' }) => api.consent.markConsentLinkSent(id, kind),
    onSuccess: (next) => {
      queryClient.setQueryData(qk('consent', 'getStudentConsent', next.id), next);
      void queryClient.invalidateQueries({ queryKey: qk('consent', 'listStudentConsents') });
    },
  });

  const kind = copied ?? (consent ? messageKind(consent.parent) : 'link');
  const message = consent ? parentMessage(t, consent.name, consent.parentLink, kind) : null;
  const shares = canShareText();
  const reminds = kind === 'reminder';

  const send = async () => {
    if (!consent || message === null) return;
    const how = await shareText(message);
    if (how === null) return;
    setCopied(how === 'copied' ? kind : null);
    mark.mutate({ id: consent.id, kind });
  };

  return {
    label: shares ? (reminds ? t.remind : t.send) : reminds ? t.copyReminder : t.copyLink,
    icon: shares ? 'send' : 'copy',
    message,
    pending: mark.isPending,
    copied: copied ? t.copied : null,
    error: mark.isError ? failedActionText(mark.error, t.markFailed) : null,
    send,
    forget: () => setCopied(null),
  };
}
