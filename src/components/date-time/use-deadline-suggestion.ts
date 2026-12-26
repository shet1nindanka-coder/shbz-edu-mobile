import { useSyncExternalStore } from 'react';

import { shortDateTime, weekdayShort } from '@/domain/dates';
import { keepWhen } from '@/domain/keep-together';
import { toLocalDateTimeInput, zonedParts } from '@/domain/time-zone';
import { format, useI18n } from '@/i18n';
import { lastDeadline, subscribeLastDeadline } from '@/services/homework-memory';
import type { DateTimeSuggestion } from '@/ui';

const snapshot = () => lastDeadline();

/**
 * «Как в прошлый раз: ср, 30 дек., 20:00» — the deadline of the teacher's last homework for the date sheet of the next one:
 * `<DateTimeField suggestion={useDeadlineSuggestion()} />` in «Выдать», «Новое ДЗ» and «Новый срок сдачи» alike. The day and
 * the hour are the device's. Null — nothing given yet, or that deadline has passed. The homework says its own deadline with
 * `rememberDeadline` (`@/services/homework-memory`).
 */
export function useDeadlineSuggestion(): DateTimeSuggestion | null {
  const { m, locale, zone } = useI18n();
  const deadline = useSyncExternalStore(subscribeLastDeadline, snapshot, snapshot);
  if (deadline === null) return null;
  const when = `${weekdayShort(zonedParts(deadline, zone).weekday, locale)}, ${shortDateTime(deadline, locale, zone)}`;
  return { label: format(m.common.deadline.again, { when: keepWhen(when) }), value: toLocalDateTimeInput(deadline, zone) };
}
