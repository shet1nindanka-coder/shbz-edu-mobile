import type { StudentConsentRow } from '@/api/types';
import { useI18n } from '@/i18n';
import { useCurrentUser } from '@/providers';

import { consentLine } from './words';

/** `consentLine` for the one who is signed in, in his language and zone. */
export function useConsentLine(): (row: StudentConsentRow, now: number, options?: { list?: boolean }) => string {
  const { dict, m, locale, zone } = useI18n();
  const viewer = useCurrentUser().name;
  return (row, now, options) =>
    consentLine(row, { texts: dict.consent.teacher, own: m.teacher.consents, days: dict.planner.common.days, viewer, locale, zone, now }, options);
}
