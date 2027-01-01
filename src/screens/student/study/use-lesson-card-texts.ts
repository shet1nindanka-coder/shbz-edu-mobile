import { useMemo } from 'react';

import { useI18n } from '@/i18n';
import type { Dictionary } from '@/lib/i18n/dictionary';

type SeatsTexts = Record<'seatsFree' | 'seatsFreeNone' | 'seatsUnlimited' | 'seatsUnlimitedNone', string>;

/**
 * The site's words of a lesson of the schedule with the app's own ones over them (`m.student.schedule.card`): in Russian the same, in
 * English the ones that cannot be read two ways. With them the words of a lesson without a limit of places, which are the app's own in both.
 */
export function useLessonCardTexts(): Dictionary['schedule']['card'] & SeatsTexts {
  const { dict, m } = useI18n();
  return useMemo(() => {
    const copy = m.student.schedule;
    return {
      ...dict.schedule.card,
      ...copy.card,
      seatsFree: copy.seatsFree,
      seatsFreeNone: copy.seatsFreeNone,
      seatsUnlimited: copy.seatsUnlimited,
      seatsUnlimitedNone: copy.seatsUnlimitedNone,
    };
  }, [dict, m]);
}
