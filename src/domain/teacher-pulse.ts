// Ported 1:1 from the site (lib/teacher-students-pulse.ts) — the pure part; only the imports differ.
// Re-port instead of hand-editing; anything the app changes on purpose is marked [MOBILE]:
// - the loader (`getTeacherStudentsPulse`, Prisma) is not ported: the mock builds the rows with these rules;
// - the zone is a `DisplayZone`, the clock comes from the `dates.ts` tables instead of `Intl`;
// - a student who has not been active for more than a week is named by his next lesson too, when he has one (test people, round 9).
import type { Dictionary } from "@/lib/i18n/dictionary";
import { format, plural } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/locale";

import { formatClockTime } from "./dates";
import { deriveScheduledLessonStatus } from "./lesson-status";
import { describeHomeworkDue, describeNextLesson } from "./student-row-details";
import { nextZonedMidnight, type DisplayZone } from "./time-zone";

/*
 * Главная учителя, блок «Ученики»: кому нужна помощь. Красные номера — текущие статусы
 * (как в списке учеников), решено за 7 дней и огонёк — из таймлайна «Статистики группы»,
 * давность активности — та же, что в списке учеников (lib/student-last-activity.ts).
 */

type PulseTexts = Dictionary["teacherHome"]["pulse"];

const DAY_MS = 24 * 60 * 60_000;
// Дальше месяца точное число дней учителю ничего не добавляет.
const LONG_AGO_DAYS = 30;
/** [MOBILE] Дольше недели без активности: ближайшее занятие говорит о нём больше, чем число дней. */
export const PULSE_IDLE_DAYS = 7;

/** Сколько учеников видно в блоке сразу; остальные раскрывает «Показать ещё N». */
export const PULSE_LIMIT = 8;
/** «Показать ещё» раскрывает остальных на месте, но не без предела: каждой строке нужен свой таймлайн. */
export const PULSE_EXPANDED_LIMIT = 40;

/** Календарных суток (в поясе пользователя) от date до now: 0 — сегодня, 1 — вчера; null — даты нет. */
export function calendarDaysAgo(date: Date | null, now: Date, timeZone: DisplayZone): number | null {
  if (!date) {
    return null;
  }

  const todayStart = nextZonedMidnight(now, timeZone).getTime() - DAY_MS;

  return date.getTime() >= todayStart ? 0 : Math.ceil((todayStart - date.getTime()) / DAY_MS);
}

type PulseRank = { name: string; redCount: number; daysAgo: number | null };

/** Без отметок вовсе — дольше всех без активности. */
function idleRank(daysAgo: number | null) {
  return daysAgo ?? Number.POSITIVE_INFINITY;
}

/** «Кому нужна помощь»: больше красных → дольше без активности → по имени. */
export function sortStudentsPulse<T extends PulseRank>(students: readonly T[]): T[] {
  return [...students].sort(
    (left, right) =>
      right.redCount - left.redCount ||
      // Оба без активности: ∞ − ∞ = NaN, сравнение уходит к имени.
      idleRank(right.daysAgo) - idleRank(left.daysAgo) ||
      left.name.localeCompare(right.name, "ru")
  );
}

/** «сегодня», «вчера», «3 дня назад», «больше месяца назад». */
export function describeLastActivity(daysAgo: number, locale: Locale, t: PulseTexts) {
  if (daysAgo <= 0) {
    return t.today;
  }

  if (daysAgo === 1) {
    return t.yesterday;
  }

  return daysAgo > LONG_AGO_DAYS ? t.longAgo : plural(locale, daysAgo, t.daysAgoForms);
}

type RowTexts = Dictionary["students"]["row"];

/**
 * Вторая строка ученика: занятие сегодня важнее активности; иначе «4 за 7 дней · сегодня».
 * У ученика без отметок вместо «пока без отметок» — ближайшее занятие или срок ДЗ (QA 09.12.2026):
 * «занятие завтра в 17:00», «ДЗ до 12 дек.». [MOBILE] Ближайшее занятие стоит и у того, кто не занимался больше недели: «занятие 1 янв. в 17:00»
 * вместо «активность 18 дней назад» (на слух — и то и другое).
 * sr — то же словами для скринридера: «4 за 7 дней» без подписи непонятно на слух.
 */
export function describePulseMeta(
  row: {
    solved7: number;
    daysAgo: number | null;
    lessonAt: Date | null;
    nextLessonAt?: Date | null;
    homeworkDueAt?: Date | null;
  },
  locale: Locale,
  t: PulseTexts,
  timeZone: DisplayZone,
  upcoming?: { rowTexts: RowTexts; now: Date }
): { text: string; sr: string } {
  if (row.lessonAt) {
    const text = format(t.lessonToday, { time: formatClockTime(row.lessonAt, locale, timeZone) });

    return { text, sr: text };
  }

  if (row.daysAgo === null) {
    const next =
      upcoming && row.nextLessonAt
        ? describeNextLesson(row.nextLessonAt, upcoming.now, locale, timeZone, upcoming.rowTexts)
        : upcoming && row.homeworkDueAt
          ? describeHomeworkDue(row.homeworkDueAt, locale, timeZone, upcoming.rowTexts)
          : null;

    return next ? { text: next, sr: `${t.noActivity}, ${next}` } : { text: t.noActivity, sr: t.noActivity };
  }

  const last = describeLastActivity(row.daysAgo, locale, t);

  if (row.daysAgo > PULSE_IDLE_DAYS && upcoming && row.nextLessonAt) {
    const next = describeNextLesson(row.nextLessonAt, upcoming.now, locale, timeZone, upcoming.rowTexts);

    return { text: next, sr: `${format(t.metaSr, { n: row.solved7, last })}, ${next}` };
  }

  // «0 за 7 дней» не пишем: остаётся, когда ученик занимался в последний раз.
  return { text: format(row.solved7 > 0 ? t.meta : t.metaIdle, { n: row.solved7, last }), sr: format(t.metaSr, { n: row.solved7, last }) };
}

/** Инициал для аватара: «Кирилл Тестовый» → «К». */
export function studentInitial(name: string) {
  const [first] = Array.from(name.trim());

  // [MOBILE] toUpperCase: the same result for Cyrillic and Latin, without locale data.
  return first ? first.toUpperCase() : "?";
}

export type PulseLessonInput = {
  startsAt: Date | null;
  durationMinutes: number;
  status: string;
  finishedAt: Date | null;
  participants: readonly { studentId: string }[];
};

/**
 * Ближайшее занятие каждого ученика сегодня (по календарю пользователя), пока оно не началось: идущее и прошедшее
 * учитель и так видит, а к предстоящему стоит подготовиться. Урок без времени — не «сегодня»,
 * досрочно завершённый до начала — уже не предстоящий; из двух уроков ученика — более ранний.
 */
export function pickLessonsToday(
  lessons: readonly PulseLessonInput[],
  now: Date,
  timeZone: DisplayZone
): Map<string, Date> {
  const dayEnd = nextZonedMidnight(now, timeZone).getTime();
  const lessonAtByStudent = new Map<string, Date>();

  for (const lesson of lessons) {
    const { startsAt } = lesson;

    if (!startsAt || startsAt.getTime() >= dayEnd || deriveScheduledLessonStatus(lesson, now.getTime()) !== "PLANNED") {
      continue;
    }

    for (const { studentId } of lesson.participants) {
      const current = lessonAtByStudent.get(studentId);

      if (!current || startsAt.getTime() < current.getTime()) {
        lessonAtByStudent.set(studentId, startsAt);
      }
    }
  }

  return lessonAtByStudent;
}
