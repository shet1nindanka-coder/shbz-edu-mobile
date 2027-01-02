// Ported 1:1 from the site (lib/lesson-when.ts) — only the imports differ. Re-port instead of hand-editing; anything the
// app changes on purpose is marked [MOBILE]: a `DisplayZone` replaces the IANA zone name and the day and the time come
// from the dates.ts tables instead of `Intl`.
import type { Locale } from "@/lib/i18n/locale";

import { formatInZone, type DateStyle } from "./dates";
import { toEpochMs, type DateInput } from "./moscow-time";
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

/** What the end of a lesson is told from: a list knows its state, the page of a lesson also when it was finished. */
export type LessonTimes = { startsAt: DateInput | null; durationMinutes: number; status?: string; finishedAt?: DateInput | null };

/** The end of a lesson that has a start, by the timetable. */
const plannedEnd = ({ startsAt, durationMinutes }: { startsAt: DateInput; durationMinutes: number }) => toEpochMs(startsAt) + Math.max(0, durationMinutes) * 60_000;

/**
 * [MOBILE] The teacher has finished the lesson, and its end by the schedule is still ahead: «Сегодня, 16:05–17:35», «прошло» at 16:42 was untrue
 * (Кирилл, round 10). Only until that end: a schedule does not say when a lesson was finished, and after it nothing tells it from another one.
 */
export function endedEarly(lesson: LessonTimes & { startsAt: DateInput }, now: number): boolean {
  return (lesson.status === "FINISHED" || Boolean(lesson.finishedAt)) && now < plannedEnd(lesson);
}

/**
 * [MOBILE] The end that is said of ONE lesson in the place of its length, by the timetable (102 · 3.3): «60 мин» left everybody to count until when it is.
 * Null — it has none to say: a lesson without a time, and one that was finished before its time, as long as that end is ahead (`endedEarly`).
 */
export function lessonUntil(lesson: LessonTimes, now: number): Date | null {
  const { startsAt } = lesson;
  if (startsAt === null || endedEarly({ ...lesson, startsAt }, now)) return null;
  return new Date(plannedEnd({ startsAt, durationMinutes: lesson.durationMinutes }));
}

/** [MOBILE] The same in words, for the eye and for the ear: «до 18:25». `until` — `m.common.schedule.until`. Null — nothing is said. */
export function lessonUntilText(lesson: LessonTimes, now: number, locale: Locale, until: string, zone: DisplayZone = DEVICE_ZONE): string | null {
  const end = lessonUntil(lesson, now);
  return end && until.replace("{time}", clock(end, locale, zone));
}
