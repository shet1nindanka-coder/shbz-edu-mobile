// The strip about the missing connection: its words and its height. No React, no RN: tests/offline-strip.test.ts.
import { formatInZone } from '@/domain/dates';
import { zonedDayKey, type DisplayZone } from '@/domain/time-zone';
import type { MobileDictionary } from '@/i18n/mobile';
import { format } from '@/lib/i18n/format';
import type { Locale } from '@/lib/i18n/locale';

import { isServerAnswer } from '../query/clear-answers';

/** From here on an inset holds an island, a camera or the icons of Android beside it, and the words fit under them. */
const TALL_INSET = 24;
/** The words with a point under them. */
const LINE = 18;

/**
 * A header begins 12 points under the inset, an island of the whiteboard and the name in a call 8: that much of the page is free. A phone
 * with a home button has a low status bar with the clock in the middle, and the words need two more to clear it — the edge of an island,
 * not its glyphs; a browser has no inset at all.
 */
export function offlineStripHeight(insetTop: number): number {
  return Math.max(LINE, insetTop + (insetTop >= TALL_INSET ? 8 : 10));
}

/** «17:45», of another day «26 дек., 17:45». */
function moment(at: number, now: number, locale: Locale, zone: DisplayZone): string {
  const time = formatInZone(at, 'time', locale, zone) ?? '';
  return zonedDayKey(at, zone) === zonedDayKey(now, zone) ? time : `${formatInZone(at, 'dayMonthShort', locale, zone) ?? ''}, ${time}`;
}

export function offlineWords(
  /** `since` — when the connection went in this run; `dataAt` — the newest answer a start without one has found on the disk. */
  { since, dataAt, now }: { since: number | null; dataAt: number | null; now: number },
  t: Pick<MobileDictionary['common']['offline'], 'banner' | 'since' | 'dataAt'>,
  locale: Locale,
  zone: DisplayZone,
): string {
  if (since !== null) return format(t.since, { time: moment(since, now, locale, zone) });
  if (dataAt !== null) return format(t.dataAt, { time: moment(dataAt, now, locale, zone) });
  return t.banner;
}

/** When the newest kept answer of the server came, 0 — there is none. Answers of this very run do not count: an optimistic mark is no answer. */
export function newestAnswerAt(queries: readonly { queryKey: readonly unknown[]; state: { dataUpdatedAt: number } }[], before: number): number {
  return queries.reduce((newest, { queryKey, state }) => (state.dataUpdatedAt < before && isServerAnswer(queryKey) ? Math.max(newest, state.dataUpdatedAt) : newest), 0);
}
