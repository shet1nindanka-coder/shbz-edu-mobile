// Ported 1:1 from the site (lib/schedule-view.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE]: a `DisplayZone` replaces the IANA zone name.
import { LESSON_OPEN_AFTER_MS, LESSON_OPEN_BEFORE_MS } from "./lesson-status";
import { DEVICE_ZONE, zonedDayKey, zonedDayNumber, type DisplayZone } from "./time-zone";

/*
 * Чистые правила экрана «Расписание» (ученик — /student/deadlines, учитель — /teacher/schedule):
 * сетка месяца, группировка занятий по дням, «следующее занятие» с отсчётом, ближайший дедлайн.
 * Без базы и без React — тесты tests/schedule-view.test.ts.
 */

/* ── Сетка месяца ────────────────────────────────────────────────────────── */

/** Ключ календарного дня «ГГГГ-ММ-ДД» — тот же вид, что у zonedDayKey. */
export function dayKeyOf(year: number, monthIndex: number, day: number) {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Недели месяца, понедельник первым. Дней соседних месяцев в сетке нет (null): пустая клетка
 * честнее серой цифры, по которой нельзя нажать. Строк столько, сколько нужно месяцу — 4–6.
 */
export function buildMonthWeeks(year: number, monthIndex: number): (number | null)[][] {
  // [MOBILE] UTC calendar arithmetic: the same days as the site's local `Date`, without the machine zone.
  const firstWeekday = (new Date(Date.UTC(year, monthIndex, 1)).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1)
  ];

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  const weeks: (number | null)[][] = [];

  for (let index = 0; index < cells.length; index += 7) {
    weeks.push(cells.slice(index, index + 7));
  }

  return weeks;
}

/** Ближайший день с событиями не раньше `fromKey`; null — впереди ничего нет. */
export function nearestDayKey(dayKeys: Iterable<string>, fromKey: string): string | null {
  let nearest: string | null = null;

  for (const key of dayKeys) {
    if (key >= fromKey && (nearest === null || key < nearest)) {
      nearest = key;
    }
  }

  return nearest;
}

/* ── Дни ─────────────────────────────────────────────────────────────────── */

/** На сколько календарных дней `date` отстоит от `now` в поясе пользователя: 0 — сегодня, 1 — завтра. */
export function dayOffset(date: Date, now: Date, zone: DisplayZone = DEVICE_ZONE) {
  return zonedDayNumber(date, zone) - zonedDayNumber(now, zone);
}

/** Раскладывает события по дням пользователя; дни и события внутри дня — по времени. */
export function groupByDay<T>(
  items: readonly T[],
  getDate: (item: T) => Date,
  zone: DisplayZone = DEVICE_ZONE
): { dayKey: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  const sorted = [...items].sort((left, right) => getDate(left).getTime() - getDate(right).getTime());

  for (const item of sorted) {
    const key = zonedDayKey(getDate(item), zone);
    const list = groups.get(key) ?? [];

    list.push(item);
    groups.set(key, list);
  }

  return [...groups].map(([dayKey, dayItems]) => ({ dayKey, items: dayItems }));
}

/* ── Следующее занятие ───────────────────────────────────────────────────── */

type TimedLesson = {
  startsAt: string;
  durationMinutes: number;
  status: string;
  /** Урок был открыт для работы, когда сервер собирал расписание (с запасом до и после). */
  openForWork: boolean;
};

/**
 * Что сейчас с занятием для его участника:
 * upcoming — впереди; entry — вход открыт (за 5 минут до начала); live — идёт по расписанию;
 * overtime — время вышло, но ещё 20 минут можно досдать; null — занятие закрыто.
 * Считается по часам браузера, чтобы кнопка входа появилась без перезагрузки страницы;
 * досрочное завершение учителем браузер узнаёт от сервера (status FINISHED и openForWork false).
 */
export type LessonPhase = "upcoming" | "entry" | "live" | "overtime";

export function lessonPhase(lesson: TimedLesson, now: number): LessonPhase | null {
  const start = new Date(lesson.startsAt).getTime();
  const end = start + Math.max(0, lesson.durationMinutes) * 60_000;

  if (lesson.status === "FINISHED" || now >= end) {
    // Сервер уже считал урок прошедшим: открыт он только во время досдачи.
    const stillOpen = lesson.status === "FINISHED" ? lesson.openForWork : true;

    return stillOpen && now < end + LESSON_OPEN_AFTER_MS ? "overtime" : null;
  }

  if (now >= start) {
    return "live";
  }

  return now >= start - LESSON_OPEN_BEFORE_MS ? "entry" : "upcoming";
}

/** Занятие для карточки «Следующее занятие»: открытое сейчас или ближайшее впереди. */
export function pickNextLesson<T extends TimedLesson>(lessons: readonly T[], now: number): { lesson: T; phase: LessonPhase } | null {
  const candidates = lessons
    .flatMap((lesson) => {
      const phase = lessonPhase(lesson, now);

      return phase ? [{ lesson, phase }] : [];
    })
    .sort((left, right) => new Date(left.lesson.startsAt).getTime() - new Date(right.lesson.startsAt).getTime());

  // Из двух уроков подряд показываем идущий по расписанию, а не тот, что досдают (как на вкладке «Урок»).
  return (
    candidates.find((candidate) => candidate.phase === "live") ??
    candidates.find((candidate) => candidate.phase === "overtime") ??
    candidates[0] ??
    null
  );
}

/** Сколько осталось до момента: дни, часы и минуты, округление минут вверх. */
export function countdownParts(msLeft: number): { days: number; hours: number; minutes: number } {
  const totalMinutes = Math.max(0, Math.ceil(msLeft / 60_000));

  return {
    days: Math.floor(totalMinutes / (24 * 60)),
    hours: Math.floor((totalMinutes % (24 * 60)) / 60),
    minutes: totalMinutes % 60
  };
}

/* ── Ближайший дедлайн ───────────────────────────────────────────────────── */

type DeadlineLike = { deadlineAt: string; status: "DONE" | "IN_PROGRESS" | "NOT_STARTED" };

/**
 * ДЗ для карточки «Ближайший дедлайн»: несданное с ближайшим сроком впереди; если впереди
 * таких нет — самое свежее просроченное. Выполненные ДЗ не показываются.
 */
export function pickNextDeadline<T extends DeadlineLike>(items: readonly T[], now: number): { item: T; overdue: boolean } | null {
  const pending = items
    .filter((item) => item.status !== "DONE")
    .map((item) => ({ item, at: new Date(item.deadlineAt).getTime() }))
    .filter((entry) => Number.isFinite(entry.at));
  const ahead = pending.filter((entry) => entry.at >= now).sort((left, right) => left.at - right.at)[0];

  if (ahead) {
    return { item: ahead.item, overdue: false };
  }

  const missed = pending.sort((left, right) => right.at - left.at)[0];

  return missed ? { item: missed.item, overdue: true } : null;
}
