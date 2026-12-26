import { useMemo } from 'react';

import { useI18n } from '@/i18n';
import type { Dictionary } from '@/lib/i18n/dictionary';

/**
 * The site's words of a lesson of the schedule with the app's own ones over them (`m.student.schedule.card`): in Russian the same, in
 * English the ones that cannot be read two ways.
 */
export function useLessonCardTexts(): Dictionary['schedule']['card'] {
  const { dict, m } = useI18n();
  return useMemo(() => ({ ...dict.schedule.card, ...m.student.schedule.card }), [dict, m]);
}
