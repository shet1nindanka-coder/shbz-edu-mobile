import { useQuery } from '@tanstack/react-query';

import { qk, useApi } from '@/api';

/** Who is inside, who was removed, may the viewer enter: read and polled by the page, the button and the menus alike. */
export function useCallPageQuery(lessonId: string, options: { enabled: boolean; pollMs?: number | false }) {
  const api = useApi();
  return useQuery({
    queryKey: qk('lessonCalls', 'getCall', lessonId),
    queryFn: ({ signal }) => api.lessonCalls.getCall(lessonId, { signal }),
    enabled: options.enabled,
    refetchInterval: options.pollMs ?? false,
  });
}
