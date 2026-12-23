// Ported 1:1 from the site (lib/teacher-hours.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
// Area-only file of the statistics (96 R41): imported by path — `lessonLeaderIds`, `formatDuration` are other functions in
// the domain index.
import { deriveScheduledLessonStatus } from "./lesson-status";
import { inRange, type StatsRanges, type TimeRange } from "./stats-period";

/*
 * Часы занятий учителей — для оплаты (решения владельца 21.12.2026). Чистые правила без базы,
 * тесты — tests/domain-teacher-hours.test.ts, чтение — lib/teacher-hours-data.ts, выгрузка в Excel —
 * lib/teacher-hours-export.ts. Образцы: payroll-отчёты Pike13 и Mindbody (сводка по сотрудникам
 * плюс строка на каждое занятие), «Download Hours» в Teachworks.
 *
 * - Засчитано занятие, время которого по расписанию прошло (или учитель завершил его раньше) и на
 *   котором хотя бы один ученик отмечен пришедшим или опоздавшим. Никто не пришёл или присутствие не
 *   отмечено — не засчитано, но видно отдельно: отметку можно поправить на доске занятия (как
 *   «Unconfirmed attendance» в Pike13).
 * - Длительность — по расписанию (durationMinutes), а не по кнопке «Завершить».
 * - Групповое — открытое занятие или занятие с несколькими учениками; остальное — индивидуальное.
 * - Занятие с несколькими ведущими засчитывается каждому полностью; в итоге платформы — один раз.
 */

export type AttendanceValue = "UNKNOWN" | "PRESENT" | "LATE" | "ABSENT" | "EXCUSED";

export type HoursLessonInput = {
  id: string;
  teacherId: string | null;
  coTeacherIds: readonly string[];
  isOpen: boolean;
  startsAt: Date | null;
  durationMinutes: number;
  status: string;
  finishedAt: Date | null;
  /** Отметки присутствия записавшихся учеников, по одной на ученика; удалённые потом ученики — тоже. */
  attendance: readonly AttendanceValue[];
};

export type LessonFormat = "group" | "individual";

/** «Засчитано» / «никто не пришёл» / «присутствие не отмечено» / «никто не записался» (открытое без записи). */
export type LessonCredit = "credited" | "absent" | "unmarked" | "empty";

export type HoursBucket = { minutes: number; lessons: number };

export type HoursTotals = { group: HoursBucket; individual: HoursBucket; all: HoursBucket };

export type TeacherHoursRow = {
  id: string;
  name: string;
  /** Вёл не учитель, а разработчик: строка подписывается, чтобы не путать с учителями. */
  isDeveloper: boolean;
  group: HoursBucket;
  individual: HoursBucket;
  total: HoursBucket;
};

export type HoursSummary = {
  /** Ведущие с засчитанными занятиями — больше часов выше; при равенстве — по имени. */
  rows: TeacherHoursRow[];
  /** Учителя без засчитанных занятий за период — одной строкой под таблицей. */
  idleTeachers: { id: string; name: string }[];
  /** Итог платформы: каждое занятие один раз, сколько бы ведущих у него ни было. */
  total: HoursTotals;
  previous: HoursTotals;
  /** Засчитанные занятия без ведущего: удалённый учитель или открытое, которое никто не взял. */
  withoutLeader: HoursBucket;
  notCredited: { absent: HoursBucket; unmarked: HoursBucket; empty: HoursBucket };
  /** Идут сейчас по расписанию, с учениками: засчитаются после конца. */
  live: number;
};

/** Когда занятие было: по расписанию, а у старых уроков без времени — момент завершения. */
export function lessonMoment(lesson: Pick<HoursLessonInput, "startsAt" | "finishedAt">): Date | null {
  return lesson.startsAt ?? lesson.finishedAt;
}

/** Ведущие занятия: основной и соведущие, без повторов. */
export function lessonLeaderIds(lesson: Pick<HoursLessonInput, "teacherId" | "coTeacherIds">): string[] {
  return Array.from(new Set([...(lesson.teacherId ? [lesson.teacherId] : []), ...lesson.coTeacherIds]));
}

export function lessonFormat(lesson: Pick<HoursLessonInput, "isOpen" | "attendance">): LessonFormat {
  return lesson.isOpen || lesson.attendance.length > 1 ? "group" : "individual";
}

export function lessonCredit(attendance: readonly AttendanceValue[]): LessonCredit {
  if (attendance.length === 0) {
    return "empty";
  }

  if (attendance.some((value) => value === "PRESENT" || value === "LATE")) {
    return "credited";
  }

  return attendance.some((value) => value === "UNKNOWN") ? "unmarked" : "absent";
}

/** Сколько учеников пришло (вовремя или опоздав). */
export function presentCount(attendance: readonly AttendanceValue[]): number {
  return attendance.filter((value) => value === "PRESENT" || value === "LATE").length;
}

/**
 * Занятие прошло в отрезке: время по расписанию вышло или учитель завершил его раньше. Открытое
 * занятие без записавшихся тоже здесь — не засчитано («никто не записался»), но видно: иначе
 * учитель искал бы его и не находил (перепроверка 21.12.2026).
 */
export function isPastLessonIn(lesson: HoursLessonInput, range: TimeRange, now: number): boolean {
  return inRange(lessonMoment(lesson), range) && deriveScheduledLessonStatus(lesson, now) === "FINISHED";
}

/** Идёт сейчас по расписанию и с учениками (досрочно завершённое — уже нет). */
export function isLiveLesson(lesson: HoursLessonInput, now: number): boolean {
  return lesson.attendance.length > 0 && deriveScheduledLessonStatus(lesson, now) === "ACTIVE";
}

/** Длительность в минутах: отрицательная или пустая не считается. */
export function lessonMinutes(lesson: Pick<HoursLessonInput, "durationMinutes">): number {
  return Number.isFinite(lesson.durationMinutes) ? Math.max(0, Math.round(lesson.durationMinutes)) : 0;
}

function emptyBucket(): HoursBucket {
  return { minutes: 0, lessons: 0 };
}

function emptyTotals(): HoursTotals {
  return { group: emptyBucket(), individual: emptyBucket(), all: emptyBucket() };
}

function addTo(bucket: HoursBucket, minutes: number) {
  bucket.minutes += minutes;
  bucket.lessons += 1;
}

function addToTotals(totals: HoursTotals, format: LessonFormat, minutes: number) {
  addTo(totals[format], minutes);
  addTo(totals.all, minutes);
}

/** Прошедшее занятие отрезка с выводами: формат, зачёт, длительность, ведущие. */
export type ClassifiedLesson<T extends HoursLessonInput = HoursLessonInput> = {
  lesson: T;
  format: LessonFormat;
  credit: LessonCredit;
  minutes: number;
  leaderIds: string[];
};

export function classifyLessons<T extends HoursLessonInput>(
  lessons: readonly T[],
  range: TimeRange,
  now: number
): ClassifiedLesson<T>[] {
  return lessons
    .filter((lesson) => isPastLessonIn(lesson, range, now))
    .map((lesson) => ({
      lesson,
      format: lessonFormat(lesson),
      credit: lessonCredit(lesson.attendance),
      minutes: lessonMinutes(lesson),
      leaderIds: lessonLeaderIds(lesson)
    }));
}

export function summarizeTeacherHours(input: {
  lessons: readonly HoursLessonInput[];
  ranges: StatsRanges;
  /** Все учителя платформы: у кого нет засчитанных занятий, попадает в idleTeachers. */
  teachers: readonly { id: string; name: string }[];
  /** Прочие ведущие (разработчики) по id — их часы видны отдельными строками с пометкой. */
  otherLeaders: ReadonlyMap<string, string>;
  now: number;
}): HoursSummary {
  const { ranges, now } = input;
  const teacherNames = new Map(input.teachers.map((teacher) => [teacher.id, teacher.name]));
  const byLeader = new Map<string, TeacherHoursRow>();
  const total = emptyTotals();
  const previous = emptyTotals();
  const withoutLeader = emptyBucket();
  const notCredited = { absent: emptyBucket(), unmarked: emptyBucket(), empty: emptyBucket() };

  for (const item of classifyLessons(input.lessons, ranges.previous, now)) {
    if (item.credit === "credited") {
      addToTotals(previous, item.format, item.minutes);
    }
  }

  for (const item of classifyLessons(input.lessons, ranges.current, now)) {
    if (item.credit !== "credited") {
      addTo(notCredited[item.credit], item.minutes);
      continue;
    }

    addToTotals(total, item.format, item.minutes);

    const leaders = item.leaderIds.filter((id) => teacherNames.has(id) || input.otherLeaders.has(id));

    if (leaders.length === 0) {
      addTo(withoutLeader, item.minutes);
      continue;
    }

    for (const leaderId of leaders) {
      const row =
        byLeader.get(leaderId) ??
        ({
          id: leaderId,
          name: teacherNames.get(leaderId) ?? input.otherLeaders.get(leaderId) ?? "",
          isDeveloper: !teacherNames.has(leaderId),
          group: emptyBucket(),
          individual: emptyBucket(),
          total: emptyBucket()
        } satisfies TeacherHoursRow);

      addTo(row[item.format], item.minutes);
      addTo(row.total, item.minutes);
      byLeader.set(leaderId, row);
    }
  }

  const rows = [...byLeader.values()].sort(
    (left, right) => right.total.minutes - left.total.minutes || left.name.localeCompare(right.name, "ru")
  );
  const idleTeachers = input.teachers
    .filter((teacher) => !byLeader.has(teacher.id))
    .sort((left, right) => left.name.localeCompare(right.name, "ru"));

  return {
    rows,
    idleTeachers,
    total,
    previous,
    withoutLeader,
    notCredited,
    live: input.lessons.filter((lesson) => isLiveLesson(lesson, now)).length
  };
}

/** Часы числом для таблиц и Excel: минуты / 60, не больше двух знаков после запятой. */
export function minutesToHours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100;
}

export type DurationTexts = { hours: string; minutes: string; both: string };

/**
 * Длительность точно, часами и минутами: «24 ч», «1 ч 35 мин», «50 мин». Десятичные часы на странице
 * округлялись бы (95 минут = 1,58 ч), и сумма строк расходилась бы с итогом.
 */
export function formatDuration(minutes: number, texts: DurationTexts): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;

  if (hours === 0) {
    return texts.minutes.replace("{m}", String(rest));
  }

  return rest === 0 ? texts.hours.replace("{h}", String(hours)) : texts.both.replace("{h}", String(hours)).replace("{m}", String(rest));
}
