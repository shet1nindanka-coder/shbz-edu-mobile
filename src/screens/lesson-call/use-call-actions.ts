import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import { qk, useApi } from '@/api';
import type { LessonCallModeration } from '@/api/types';
import { lessonCallPath } from '@/domain/lesson-call-link';
import { SITE_HOST } from '@/domain/site-host';
import { useCopyFeedback } from '@/ui';

const FAILED_MS = 5_000;
const COPIED_MS = 2_500;
/** The address itself, when the clipboard has refused it: time enough to write it down. */
const ADDRESS_MS = 12_000;

/** What a leader does to others, and the link of the call; how it ended is one line over the picture. */
export function useCallActions(lessonId: string) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState(false);
  const [address, setAddress] = useState<string | null>(null);
  const { copied, copy } = useCopyFeedback(COPIED_MS);

  const { mutate, mutateAsync, isPending, variables } = useMutation({
    mutationFn: (input: { userId: string; action: LessonCallModeration }) => api.lessonCalls.moderateCall(lessonId, input),
    onMutate: () => setFailed(false),
    // The question about a removal stays open and says it itself.
    onError: (_error, { action }) => setFailed(action !== 'remove'),
    // The removed ones and the counter of the button come from the page of the call. The answer of the server ends the action: awaited,
    // the read stood still once the connection had gone, and «Удалить из звонка» span for ever over a question that would not close.
    onSettled: () => void queryClient.invalidateQueries({ queryKey: qk('lessonCalls', 'getCall', lessonId) }),
  });

  useEffect(() => {
    if (!failed) return;
    const timer = setTimeout(() => setFailed(false), FAILED_MS);
    return () => clearTimeout(timer);
  }, [failed]);
  useEffect(() => {
    if (!address) return;
    const timer = setTimeout(() => setAddress(null), ADDRESS_MS);
    return () => clearTimeout(timer);
  }, [address]);

  return {
    failed,
    /** undefined — nothing was copied; null — copied. */
    link: copied ? null : (address ?? undefined),
    moderate: (userId: string, action: LessonCallModeration) => mutate({ userId, action }),
    /** Whether he has been removed; never rejects. */
    remove: (userId: string): Promise<boolean> => mutateAsync({ userId, action: 'remove' }).then(() => true, () => false),
    /** The student who is being let back right now. */
    allowing: isPending && variables.action === 'allow' ? variables.userId : null,
    copyLink: () => {
      const url = `https://${SITE_HOST}${lessonCallPath(lessonId)}`;
      void copy('link', url).then((done) => setAddress(done ? null : url));
    },
  };
}

export type CallActions = ReturnType<typeof useCallActions>;
