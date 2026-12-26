// Ported 1:1 from the site (lib/lesson-when.ts) — only the imports differ. Re-port instead of hand-editing; anything the
// app changes on purpose is marked [MOBILE]: a `DisplayZone` replaces the IANA zone name and the day and the time come
// from the dates.ts tables instead of `Intl`.
import type { Locale } from "@/lib/i18n/locale";

import { formatInZone, type DateStyle } from "./dates";
import type { DateInput } from "./moscow-time";
import { capitalized } from "./text";
import { DEVICE_ZONE, yearMatters, zonedDayNumber, type DisplayZone } from "./time-zone";

/*
 * День и время одной строкой — вместо заголовков «Сегодня», «Ближайшие» и дат над списками (проба 23.12.2026):
 * строка сама говорит, когда она. Дни — в поясе пользователя. Чистые функции, тесты — tests/lesson-when.test.ts.
 */

/** `dict.planner.common.days`: ближние дни словом. */
export type NearDayTexts = { yesterday: string; today: string; tomorrow: string };

function clock(date: DateInput, locale: Locale, zone: DisplayZone) {
  return formatInZone(date, "time", locale, zone) ?? "";
}

/** Дата дальше ближних дней; год — только когда без него непонятно. */
function farDay(date: DateInput, now: DateInput, locale: Locale, zone: DisplayZone, styles: { near: DateStyle; withYear: DateStyle }) {
  return formatInZone(date, yearMatters(date, now) ? styles.withYear : styles.near, locale, zone) ?? "";
}

/** Занятие: «сегодня, 17:00», «завтра, 17:00», «пт, 18 декабря, 18:30». Строка занятия и строка над доской. */
export function formatLessonWhen(startsAt: DateInput, now: DateInput, locale: Locale, days: NearDayTexts, zone: DisplayZone = DEVICE_ZONE): string {
  const offset = zonedDayNumber(startsAt, zone) - zonedDayNumber(now, zone);
  const near = offset === 0 ? days.today : offset === 1 ? days.tomorrow : offset === -1 ? days.yesterday : null;
  const day = near ?? farDay(startsAt, now, locale, zone, { near: "weekdayDayMonth", withYear: "weekdayDayMonthYear" });

  return `${day}, ${clock(startsAt, locale, zone)}`;
}

/** Запись журнала, как письма в почте: сегодня — только время, раньше — «вчера, 15:30», «14 дек., 11:20». */
export function formatPastMoment(date: DateInput, now: DateInput, locale: Locale, days: NearDayTexts, zone: DisplayZone = DEVICE_ZONE): string {
  const time = clock(date, locale, zone);
  const daysAgo = zonedDayNumber(now, zone) - zonedDayNumber(date, zone);

  if (daysAgo <= 0) {
    return time;
  }

  return `${daysAgo === 1 ? days.yesterday : farDay(date, now, locale, zone, { near: "dayMonthShort", withYear: "dayMonthShortYear" })}, ${time}`;
}

/**
 * [MOBILE] A past moment that stands alone, not in a feed of today: «сегодня, 16:30», «вчера, 16:30», «22 дек., 13:01»; the year only
 * beyond 300 days. One wording wherever the app says when something was done — of a hand-in, of a mark in the history of a number, of
 * the last look at a page — and no seconds: those are of the developer's journal.
 */
export function pastMomentInWords(at: DateInput, now: DateInput, locale: Locale, days: NearDayTexts, zone: DisplayZone = DEVICE_ZONE): string {
  const moment = formatPastMoment(at, now, locale, days, zone);
  // A device clock that is behind the server's puts a mark of this minute into «tomorrow»: it is today's all the same.
  return zonedDayNumber(at, zone) >= zonedDayNumber(now, zone) ? `${days.today}, ${moment}` : moment;
}

/**
 * [MOBILE] The day of a schedule row, over its time (98 §3.6): «Сегодня» · «Завтра» · «Пт, 18 дек.» · far «Сб, 15 ноября
 * 2025». It starts the row, so it starts with a capital. `labels` — `dict.schedule.calendar`.
 */
export function lessonRowDay(
  startsAt: DateInput,
  now: DateInput,
  locale: Locale,
  labels: { today: string; tomorrow: string },
  zone: DisplayZone = DEVICE_ZONE
): string {
  const offset = zonedDayNumber(startsAt, zone) - zonedDayNumber(now, zone);

  if (offset === 0 || offset === 1) {
    return offset === 0 ? labels.today : labels.tomorrow;
  }

  return capitalized(farDay(startsAt, now, locale, zone, { near: "weekdayDayMonthShort", withYear: "weekdayDayMonthYear" }));
}
