// Ported from the site (lib/student-row-details.ts) — the pure part. [MOBILE] differences:
// - the Prisma loaders (`loadOpenHomeworkDue`, `loadStudentUpcomingFacts`, `loadStudentRowFacts`) are not
//   ported: the mock computes the same facts per row (`q.filterFacts`, `q.nextLessonAt`) with
//   `earliestByStudent` / `nearestOpenHomeworkDue` below, and the DTOs carry them as instants;
// - the site's `studentRowDetailsFormatter` (maps of facts by student id) becomes `studentRowDetailParts` /
//   `studentRowDetails` over one row's `StudentRowDetailFacts`; a phone row shows only the first part
//   (93 teacher-students §2.3);
// - the zone is a `DisplayZone` (the device zone by default), and the «12 дек.» / «17:00» texts come from
//   the `dates.ts` tables instead of `Intl`;
// - from 31 days on `relativeDay` gives the date (test people, round 9: «занимался 278 дней назад» says nothing to anybody).
import type { Dictionary } from "@/lib/i18n/dictionary";
import { format, plural } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locale";

import { getMobileDictionary } from "@/i18n/mobile";

import { formatDayMonth, formatInZone } from "./dates";
import { guessNameGender } from "./person-name";
import { DEVICE_ZONE, zonedDayNumber, type DisplayZone } from "./time-zone";

/*
 * Приглушённая строка деталей в списках учеников — «занятие завтра в 17:00 · ДЗ до 7 дек. ·
 * не решено: 2 · занимался вчера». Общая для «Учеников» учителя и «Аккаунтов» разработчика: строки
 * должны читаться одинаково. Ближайшее занятие и «ДЗ до…» видны и у ученика без отметок
 * (QA 09.12.2026: по строке «Все ученики» не было видно, кто отстаёт и когда занятие).
 */

type DateInput = Date | string | number;

type RowTexts = Dictionary["students"]["row"];

/** Ближайшее занятие ученика берём не дальше двух недель: дальше оно в строке не помогает. */
export const NEXT_LESSON_WINDOW_MS = 14 * 24 * 60 * 60_000;

/** Самое раннее время каждого ученика из пар «ученик — время». */
export function earliestByStudent(rows: readonly { studentId: string; at: Date | null }[]): Map<string, Date> {
  const result = new Map<string, Date>();

  for (const { studentId, at } of rows) {
    if (!at) {
      continue;
    }

    const current = result.get(studentId);

    if (!current || at.getTime() < current.getTime()) {
      result.set(studentId, at);
    }
  }

  return result;
}

/**
 * Ближайший срок невыполненного ДЗ каждого ученика. Выполненное ДЗ (все номера решены верно или
 * с ошибками — как «Выполнено» в карточке ДЗ) срока не даёт: иначе строка показывала «ДЗ до 14 дек.»
 * у сделанного ДЗ, а висящее «до 17 дек.» не было видно (QA ночь 10.12.2026). ДЗ без номеров
 * выполненным не считается.
 */
export function nearestOpenHomeworkDue(
  assignments: readonly { studentId: string; deadlineAt: Date | null; numberIds: readonly string[] }[],
  solvedKeys: ReadonlySet<string>
): Map<string, Date> {
  return earliestByStudent(
    assignments
      .filter(
        (assignment) =>
          assignment.numberIds.length === 0 ||
          assignment.numberIds.some((numberId) => !solvedKeys.has(`${assignment.studentId}:${numberId}`))
      )
      .map((assignment) => ({ studentId: assignment.studentId, at: assignment.deadlineAt }))
  );
}

/** [MOBILE] Up to a month the days are counted, then the date is said. */
const COUNTED_DAYS = 30;

const daysSince = (value: DateInput, now: DateInput, zone: DisplayZone) => zonedDayNumber(now, zone) - zonedDayNumber(value, zone);

/**
 * «сегодня», «вчера», «5 дней назад» — по календарным дням пользователя, а не по 24 часам. [MOBILE] Дальше месяца — дата: «25 марта»,
 * «22 июня 2025» (год по `yearMatters`).
 */
export function relativeDay(value: DateInput, now: DateInput, locale: Locale, zone: DisplayZone, t: RowTexts) {
  const days = daysSince(value, now, zone);

  if (days <= 0) {
    return t.today;
  }

  if (days === 1) {
    return t.yesterday;
  }

  return days > COUNTED_DAYS ? formatDayMonth(value, locale, zone, now) : plural(locale, days, t.daysAgo);
}

/** «занятие сегодня в 17:00», «занятие завтра в 17:00», «занятие 12 дек. в 17:00» — по дням пользователя. */
export function describeNextLesson(startsAt: DateInput, now: DateInput, locale: Locale, zone: DisplayZone, t: RowTexts) {
  const time = formatInZone(startsAt, "time", locale, zone) ?? "";
  const days = zonedDayNumber(startsAt, zone) - zonedDayNumber(now, zone);

  if (days <= 0) {
    return format(t.lessonToday, { time });
  }

  if (days === 1) {
    return format(t.lessonTomorrow, { time });
  }

  const date = formatInZone(startsAt, "dayMonthShort", locale, zone) ?? "";

  return format(t.lessonOn, { date, time });
}

/** «ДЗ до 12 дек.» — ближайший срок невыполненного ДЗ. */
export function describeHomeworkDue(deadlineAt: DateInput, locale: Locale, zone: DisplayZone, t: RowTexts) {
  const date = formatInZone(deadlineAt, "dayMonthShort", locale, zone) ?? "";

  return format(t.homeworkInWork, { date });
}

/** «занимался вчера» / «занималась вчера», [MOBILE] «занимался 25 марта» — род по имени ученика; не угадали — без рода. */
export function describeLastActive(
  lastActive: DateInput,
  studentName: string,
  now: DateInput,
  locale: Locale,
  zone: DisplayZone,
  t: RowTexts
) {
  const gender = guessNameGender(studentName);
  // «active 25 March» of the site's template lacks its preposition.
  const texts = daysSince(lastActive, now, zone) > COUNTED_DAYS ? getMobileDictionary(locale).common.lastActiveOn : t.lastActive;
  const template = texts[gender === "female" || gender === "male" ? gender : "unknown"];

  return format(template, { when: relativeDay(lastActive, now, locale, zone, t) });
}

/** [MOBILE] The facts of one row, as instants (the DTOs carry them, the client formats). */
export type StudentRowDetailFacts = {
  nextLessonAt: DateInput | null;
  homeworkDueAt: DateInput | null;
  redCount: number;
  lastActiveAt: DateInput | null;
};

/**
 * [MOBILE] The parts of one row's details line, in the site's order (lesson → homework → not solved →
 * activity); absent facts give no part. A phone row caption shows `[0]`, the accessibility label and the
 * tablet summary the whole line (`studentRowDetails`).
 */
export function studentRowDetailParts(
  facts: StudentRowDetailFacts,
  studentName: string,
  now: DateInput,
  locale: Locale,
  t: RowTexts,
  zone: DisplayZone = DEVICE_ZONE
): string[] {
  const parts = [
    facts.nextLessonAt !== null ? describeNextLesson(facts.nextLessonAt, now, locale, zone, t) : null,
    facts.homeworkDueAt !== null ? describeHomeworkDue(facts.homeworkDueAt, locale, zone, t) : null,
    facts.redCount > 0 ? format(t.notSolved, { n: facts.redCount }) : null,
    facts.lastActiveAt !== null ? describeLastActive(facts.lastActiveAt, studentName, now, locale, zone, t) : null,
  ];

  return parts.filter((part): part is string => Boolean(part));
}

/**
 * The details line of one row (the site's `studentRowDetailsFormatter`); "" when no fact exists.
 * Внутри факта пробелы неразрывные: не поместившаяся строка (телефон) переносится между фактами, а не
 * посреди «ДЗ до 26 дек.».
 */
export function studentRowDetails(
  facts: StudentRowDetailFacts,
  studentName: string,
  now: DateInput,
  locale: Locale,
  t: RowTexts,
  zone: DisplayZone = DEVICE_ZONE
): string {
  return studentRowDetailParts(facts, studentName, now, locale, t, zone)
    .map((fact) => fact.replaceAll(" ", "\u00a0"))
    .join(" · ");
}
