import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';

import type { StatsPeriodQuery, StatsPreset } from '@/api/types';

/**
 * The period of the statistics, while the app is open. It lives in the address, as on the site, and the title of the section opens the page without one:
 * «Учебный год» was «Этот месяц» again after every look at another page (the developer, round 10). In the query cache, as the list of «Ученики»: a
 * sign-out takes it, and it never comes to the disk.
 */
const PERIOD_KEY = ['stats', { period: 'memory' }] as const;
type StatsPeriod = StatsPeriodQuery & { period: StatsPreset };
const DEFAULT_PERIOD: StatsPeriod = { period: 'month' };

/**
 * The period to show: that of the address, which is then the remembered one, else the last of them. `remember` — right before the page is opened
 * again with a period that was chosen: «Этот месяц» has no params of its own.
 */
export function useStatsPeriod({ period, from, to }: StatsPeriodQuery): { asked: StatsPeriod; remember: (period: StatsPeriod) => void } {
  const queryClient = useQueryClient();
  const kept = useQuery<StatsPeriod>({ queryKey: PERIOD_KEY, queryFn: skipToken, staleTime: Infinity, gcTime: Infinity }).data;
  const remember = useCallback((next: StatsPeriod) => void queryClient.setQueryData<StatsPeriod>(PERIOD_KEY, next), [queryClient]);
  useEffect(() => {
    if (period !== undefined) remember({ period, from, to });
  }, [period, from, to, remember]);
  return { asked: period !== undefined ? { period, from, to } : (kept ?? DEFAULT_PERIOD), remember };
}
