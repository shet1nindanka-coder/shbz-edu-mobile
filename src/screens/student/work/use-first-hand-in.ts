import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';

/**
 * He has never handed in anything: no homework of his has had a check, and none has photos that went to the teacher without the AI. Then the pages say plainly what he is to do, solve it in the notebook
 * and take a photo — three newcomers of three wrote their answers into the only field there was (Глеб, Алиса, Вера, round 8); later it is a
 * hint. The homeworks as the app has them (`studentWork` events and the hand-in itself keep them fresh), read only when it has none; not read
 * yet, nothing is claimed.
 */
export function useFirstHandIn(): boolean {
  const api = useApi();
  const { data } = useQuery({
    queryKey: qk('studentWork', 'listHomeworks'),
    queryFn: ({ signal }) => api.studentWork.listHomeworks({ signal }),
    staleTime: Infinity,
  });
  if (data === undefined) return false;
  return data.assignments.every((homework) => homework.latestCheckStatus === null && !homework.photosReviewed && !(data.aiMode === 'off' && homework.photosCount > 0));
}
