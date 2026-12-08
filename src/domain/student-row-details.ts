// Ported from the site (lib/student-row-details.ts) — the pure part. [MOBILE] differences:
// - `loadStudentRowFacts` (two Prisma queries) is not ported: the mock computes the same two facts per row
//   (`lastActiveAt` = max ProgressStatusEvent.createdAt, `homeworkDueAt` = min deadlineAt ≥ now);
// - the zone is a `DisplayZone` (the device zone by default), and the «7 дек.» date comes from the
//   `dates.ts` tables instead of `Intl`.
//
// Приглушённая строка деталей в списках учеников — «ДЗ до 7 дек. · занимался вчера».
// Общая для «Учеников» учителя и «Аккаунтов» разработчика: строки должны читаться одинаково.
import type { Dictionary } from "@/lib/i18n/dictionary";
import { format, plural } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locale";

import { formatInZone } from "./dates";
import { DEVICE_ZONE, zonedDayNumber, type DisplayZone } from "./time-zone";

type DateInput = Date | string | number;

/** The two facts of one row, as instants (the DTOs carry them, the client formats). */
export type StudentRowDetailFacts = {
  homeworkDueAt: DateInput | null;
  lastActiveAt: DateInput | null;
};

/** «сегодня», «вчера», «5 дней назад» — по календарным дням пользователя, а не по 24 часам. */
export function studentRowRelativeDay(
  value: DateInput,
  now: DateInput,
  locale: Locale,
  t: Dictionary["students"]["row"],
  zone: DisplayZone = DEVICE_ZONE
): string {
  const days = zonedDayNumber(now, zone) - zonedDayNumber(value, zone);

  if (days <= 0) {
    return t.today;
  }

  if (days === 1) {
    return t.yesterday;
  }

  return plural(locale, days, t.daysAgo);
}

/** The details line of one row («ДЗ до 7 дек. · занимался вчера»); "" when neither fact exists. */
export function studentRowDetails(
  facts: StudentRowDetailFacts,
  now: DateInput,
  locale: Locale,
  t: Dictionary["students"]["row"],
  zone: DisplayZone = DEVICE_ZONE
): string {
  const homeworkDue = facts.homeworkDueAt === null ? null : formatInZone(facts.homeworkDueAt, "dayMonthShort", locale, zone);

  return [
    homeworkDue ? format(t.homeworkInWork, { date: homeworkDue }) : null,
    facts.lastActiveAt !== null
      ? format(t.lastActive, { when: studentRowRelativeDay(facts.lastActiveAt, now, locale, t, zone) })
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
