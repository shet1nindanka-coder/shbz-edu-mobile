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
 * [MOBILE] Kept as the port: the app draws whole weeks, and every day in them can be pressed (`calendarWeeks`, 102 · 4.9).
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

/**
 * Клавиатура сетки месяца (решение владельца 09.12.2026, образец — date picker WAI-ARIA): в сетку
 * попадают одним Tab, по дням ходят стрелками (←/→ — день, ↑/↓ — неделя), Home/End — начало и
 * конец недели (понедельник — воскресенье), PageUp/PageDown — тот же день соседнего месяца (31-е
 * в коротком месяце становится последним днём). Возвращает ключ нового дня или null — клавиша
 * не наша.
 */
export function calendarKeyTarget(dayKey: string, key: string): string | null {
  const [year, month, day] = dayKey.split("-").map(Number);

  if (!year || !month || !day) {
    return null;
  }

  const date = new Date(year, month - 1, day);
  const weekday = (date.getDay() + 6) % 7;
  const shiftDays = (delta: number) => {
    const next = new Date(year, month - 1, day + delta);

    return dayKeyOf(next.getFullYear(), next.getMonth(), next.getDate());
  };
  const shiftMonth = (delta: number) => {
    const first = new Date(year, month - 1 + delta, 1);
    const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();

    return dayKeyOf(first.getFullYear(), first.getMonth(), Math.min(day, daysInMonth));
  };

  switch (key) {
    case "ArrowLeft":
      return shiftDays(-1);
    case "ArrowRight":
      return shiftDays(1);
    case "ArrowUp":
      return shiftDays(-7);
    case "ArrowDown":
      return shiftDays(7);
    case "Home":
      return shiftDays(-weekday);
    case "End":
      return shiftDays(6 - weekday);
    case "PageUp":
      return shiftMonth(-1);
    case "PageDown":
      return shiftMonth(1);
    default:
      return null;
  }
}

/**
 * Списки под календарём без занятий выбранного дня (решение владельца 09.12.2026): они уже
 * открыты в панели дня, второй раз их не показываем. `hidden` — сколько убрано.
 */
export function withoutSelectedDay<T extends { startsAt: Date | string }>(
  lessons: readonly T[],
  selectedKey: string,
  zone: DisplayZone
): { rest: T[]; hidden: number } {
  const rest = lessons.filter((lesson) => zonedDayKey(new Date(lesson.startsAt), zone) !== selectedKey);

  return { rest, hidden: lessons.length - rest.length };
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

/**
 * Ближайший момент, когда расписание меняется само, без события сервера: начало занятия по
 * расписанию («Записаться» → «Попроситься», «Отказаться» пропадает) или его конец («Идёт» →
 * «Прошло»). Страница расписания перерисовывается к этому моменту (LessonStartWatcher), иначе
 * ученица жала «Записаться» на уже начавшееся занятие и получала отказ сервера (QA 10.12.2026).
 * null — впереди ничего не меняется.
 */
export function nextScheduleChangeAt(
  lessons: readonly Pick<TimedLesson, "startsAt" | "durationMinutes" | "status">[],
  now: number
): string | null {
  let next: number | null = null;

  for (const lesson of lessons) {
    if (lesson.status === "FINISHED") {
      continue;
    }

    const start = new Date(lesson.startsAt).getTime();

    if (!Number.isFinite(start)) {
      continue;
    }

    const end = start + Math.max(0, lesson.durationMinutes) * 60_000;
    const moment = start > now ? start : end > now ? end : null;

    if (moment !== null && (next === null || moment < next)) {
      next = moment;
    }
  }

  return next === null ? null : new Date(next).toISOString();
}

/** Второе занятие на главной ученика — если оно меньше чем через неделю (QA 09.12.2026). */
export const FOLLOWING_LESSON_WINDOW_MS = 7 * 24 * 60 * 60_000;

/**
 * Занятие после «Следующего»: ближайшее ещё не открывшееся, кроме уже показанного, и не дальше
 * недели от «сейчас». Без него — null: далёкое второе занятие главной не нужно, оно есть в расписании.
 *
 * [MOBILE] Открывшееся или идущее тоже считается, если показано другое: последние двадцать минут прошлого занятия карточку
 * держит оно (`pickNextLesson`), и за пять минут до начала следующее не стояло нигде, а «Потом» называло завтрашнее (Софья, круг 5).
 */
export function pickFollowingLesson<T extends TimedLesson & { id: string }>(
  lessons: readonly T[],
  next: T | null,
  now: number
): T | null {
  if (!next) {
    return null;
  }

  const nextStart = new Date(next.startsAt).getTime();

  return (
    lessons
      .filter((lesson) => {
        const start = new Date(lesson.startsAt).getTime();
        const phase = lessonPhase(lesson, now);

        return (
          lesson.id !== next.id &&
          start >= nextStart &&
          start - now < FOLLOWING_LESSON_WINDOW_MS &&
          (phase === "upcoming" || phase === "entry" || phase === "live")
        );
      })
      .sort((left, right) => new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime())[0] ?? null
  );
}

/**
 * Темы предстоящего занятия для ученика (QA 09.12.2026): тема, записанная в самом уроке, и темы
 * номеров его набора — без повторов, в порядке набора. Номера до начала ученику не показываются,
 * только названия тем.
 */
export function lessonTopicTitles(
  lessonTopic: { id: string; title: string } | null,
  itemTopics: readonly { id: string; title: string }[]
): string[] {
  const seen = new Set<string>();
  const titles: string[] = [];

  for (const topic of [...(lessonTopic ? [lessonTopic] : []), ...itemTopics]) {
    if (!seen.has(topic.id)) {
      seen.add(topic.id);
      titles.push(topic.title);
    }
  }

  return titles;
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

type DeadlineLike = { deadlineAt: string; status: "DONE" | "IN_PROGRESS" | "NOT_STARTED"; handedIn?: boolean };

/**
 * ДЗ для карточки «Ближайший дедлайн»: несданное с ближайшим сроком впереди; если впереди
 * таких нет — самое свежее просроченное. Выполненные не показываются, а сданное вовремя не становится просроченным. До
 * срока оно на месте: первое же фото — это ещё не всё ДЗ, и досылать остальное надо к тому же сроку.
 */
export function pickNextDeadline<T extends DeadlineLike>(items: readonly T[], now: number): { item: T; overdue: boolean } | null {
  const pending = items
    .filter((item) => item.status !== "DONE")
    .map((item) => ({ item, at: new Date(item.deadlineAt).getTime() }))
    .filter((entry) => Number.isFinite(entry.at) && !(entry.item.handedIn && entry.at < now));
  const ahead = pending.filter((entry) => entry.at >= now).sort((left, right) => left.at - right.at)[0];

  if (ahead) {
    return { item: ahead.item, overdue: false };
  }

  const missed = pending.sort((left, right) => right.at - left.at)[0];

  return missed ? { item: missed.item, overdue: true } : null;
}
