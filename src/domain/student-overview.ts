// Ported 1:1 from the site (lib/student-overview.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
import { numberLevel } from "./number-level";
import { SCHOOL_ZONE, zonedDayKey, zonedDayNumber, type DisplayZone } from "./time-zone";
import { buildWeekBuckets, countByWeek } from "./week-buckets";

/*
 * Сводка об ученике для вкладки «Об ученике» (решение владельца 01.12.2026): учитель, который
 * видит ученика впервые, за минуту понимает, что тот решает, какого он уровня и темпа, где
 * ошибается и как у него с дисциплиной, — и спокойно ведёт занятие.
 *
 * Здесь только факты: чистая функция из данных, которые уже собирает досье ИИ-подбора
 * (getLessonPlanContext), плюс отметки посещаемости. Без БД и без ИИ — покрыто тестами
 * tests/student-overview.test.ts. Резюме словами пишет ИИ отдельно (lib/student-portrait.ts)
 * по этим же фактам.
 */

const DAY_MS = 86_400_000;
/** Сколько тем показывать в «Что решает сейчас»: свежие по активности. */
export const OVERVIEW_TOPICS_LIMIT = 4;
const OVERVIEW_LESSONS_LIMIT = 3;
const OVERVIEW_HOMEWORKS_LIMIT = 3;
const OVERVIEW_WEEKS = 4;
const OVERVIEW_MISTAKES_LIMIT = 4;
/** Окно для темпа и дисциплины. */
export const ACTIVITY_WINDOW_DAYS = 30;
const DISCIPLINE_WINDOW_DAYS = 60;

type NumberStatus = "GREEN" | "YELLOW" | "RED" | null;

/**
 * Из чего собирается название занятия при показе: автоназвание («Математика, среда 10:18») —
 * на языке и в поясе читателя (lessonDisplayTitle), а не снимок Lesson.title на языке создателя
 * (QA ночь 10.12.2026: в русском интерфейсе «Об ученике» стояло «Maths, Wednesday 10:18»).
 * [MOBILE] The mock renders the display title itself (94 R1), so it never fills `titleSource`; the type and
 * `lessonHistoryForModel` are kept for the 1:1 port.
 */
export type LessonHistoryTitleSource = { autoTitle: boolean; subject: string | null; startsAt: Date | null };

/**
 * История занятий для запроса к модели — без названия (решение 26.12.2026). Учитель называет занятие как угодно, бывает и по
 * имени ученика, а модели оно не нужно: дата, темы и итоги номеров идут своими полями. [MOBILE] `nameNearTime` is a name, too.
 */
export function lessonHistoryForModel<T extends { title?: string | null; titleSource?: LessonHistoryTitleSource; nameNearTime?: string | null }>(
  lessons: readonly T[]
): Omit<T, "title" | "titleSource" | "nameNearTime">[] {
  return lessons.map(({ title: _title, titleSource: _titleSource, nameNearTime: _nameNearTime, ...facts }) => facts);
}

const isSolved = (status: NumberStatus) => status === "GREEN" || status === "YELLOW";

/** Занятие в «Последних занятиях»: сколько номеров было и чем они кончились; total 0 — номеров не давали. */
export type OverviewLesson = {
  title: string | null;
  /** Для названия на языке читателя; без него показывается title. */
  titleSource?: LessonHistoryTitleSource;
  /** [MOBILE] The name beside the day, rendered by the server like `title` (98 R13). */
  nameNearTime?: string | null;
  date: Date;
  topics: string[];
  total: number;
  solved: number;
  partial: number;
  notSolved: number;
  skipped: number;
  unmarked: number;
};

export type OverviewInput = {
  now: Date;
  /**
   * Пояс читателя — для «сегодня / вчера / N дней назад»; без него — пояс по умолчанию.
   * [MOBILE] a `DisplayZone` instead of an IANA name; the default is the school zone (Moscow) as on the site.
   */
  zone?: DisplayZone;
  speed: number | null;
  /** Темы банка с номерами в порядке решения и статусом ученика по каждому. */
  topics: readonly {
    id: string;
    title: string;
    numbers: readonly { number: string; status: NumberStatus; statusChangedAt: Date | null }[];
  }[];
  /**
   * Свёртка ошибок автопроверки по темам за 30 дней. Проблемы фото (не разобрать, нет на фото,
   * обрезано — группа photo в ERROR_KIND_GROUP) сюда не попадают: это не ошибки ученика.
   */
  errorProfile: readonly { topic: string; conceptual: number; technical: number; incomplete: number; checks: number }[];
  /**
   * Сколько раз за 30 дней встретился каждый вид ошибки (SIGN, ARITHMETIC, BRACKETS… — словарь
   * ERROR_KINDS). Сводка называет ошибки прямо, а не группами «концептуальные / технические».
   */
  errorKinds: readonly { kind: string; count: number }[];
  /** Последние ошибки автопроверки с разбором — тоже без проблем фото. */
  recentMistakes: readonly { topic: string | null; number: string | null; note: string | null }[];
  /** Последние занятия, на которых у ученика были номера, от нового к старому. */
  lessonHistory: readonly OverviewLesson[];
  /**
   * Занятия, на которых ученик был, а номеров ему не давали (разбирали на доске). Без них рядом с «присутствие 16»
   * стояло «Занятий пока не было» (тестировщики, 23.12.2026).
   */
  lessonsWithoutNumbers?: readonly Pick<OverviewLesson, "title" | "titleSource" | "nameNearTime" | "date">[];
  /** Все ДЗ ученика, от нового к старому: «ДЗ за 2 месяца» считает их, а не последние несколько. */
  homeworkHistory: readonly {
    topic: string | null;
    issuedAt: Date;
    deadlineAt: Date | null;
    total: number;
    green: number;
    yellow: number;
    red: number;
    untouched: number;
    /**
     * [MOBILE] Sent in time and waiting for the teacher (`q.isHandedIn`): overdue nowhere (owner 26.12.2026, 100 R22). The site counts it
     * as overdue here still.
     */
    handedIn?: boolean;
  }[];
  /** Отметки посещаемости занятий за последние месяцы (UNKNOWN — не отмечено). */
  attendance: readonly { startsAt: Date; attendance: "UNKNOWN" | "PRESENT" | "LATE" | "ABSENT" | "EXCUSED" }[];
  /** Когда ученик занимался: все моменты за ACTIVITY_WINDOW_DAYS дней (`activityRows` of the mock). */
  activityTimes: readonly Date[];
  /** Последний раз за всё время; null — ещё не занимался (`q.lastActivityAt` of the mock). */
  lastActivityAt: Date | null;
};

export type OverviewTopic = {
  id: string;
  title: string;
  total: number;
  green: number;
  yellow: number;
  red: number;
  /** Доля решённого (верно и с ошибками), 0–100. */
  solvedPercent: number;
  /** Сколько дней назад ученик работал с темой. */
  daysSinceActivity: number;
  /**
   * Уровень номеров, которые ученик решает в теме сейчас: уровень последних отмеченных номеров
   * (нет дат — самый высокий из решённых). Это только факт о решённом: про уровни, номера
   * которых ученик не решал, он ничего не говорит — ни «пройдены», ни «не знает», задания
   * распределял учитель. Следующий номер сводка не называет: что решать дальше, учитель
   * определяет сам (решения владельца 01.12.2026).
   */
  workingLevel: number | null;
  /** Самый высокий уровень среди решённых номеров темы. */
  maxSolvedLevel: number | null;
  /** [MOBILE] The instant behind `daysSinceActivity` (the DTO sends instants; the client counts days). */
  lastActivityAt: Date | null;
};

/** Уровень номеров, которые ученик решает в теме сейчас; null — отметок с уровнем нет. */
export function resolveWorkingLevel(
  numbers: readonly { number: string; status: NumberStatus; statusChangedAt: Date | null }[]
): number | null {
  let latest: { time: number; level: number } | null = null;
  let maxSolvedLevel: number | null = null;

  for (const entry of numbers) {
    const level = numberLevel(entry.number);

    if (level === null || entry.status === null) {
      continue;
    }

    if (isSolved(entry.status) && (maxSolvedLevel === null || level > maxSolvedLevel)) {
      maxSolvedLevel = level;
    }

    const time = entry.statusChangedAt?.getTime();

    // Проверка ДЗ отмечает номера одним моментом — из одновременных берём уровень повыше.
    if (time !== undefined && (!latest || time > latest.time || (time === latest.time && level > latest.level))) {
      latest = { time, level };
    }
  }

  return latest?.level ?? maxSolvedLevel;
}

export type OverviewHomeworkState = "done" | "partial" | "untouched";

export type StudentOverview = {
  /** Данных об ученике ещё нет: ни отметок, ни занятий, ни ДЗ. */
  isEmpty: boolean;
  /**
   * Есть ли факты о работе ученика: отметки номеров, итоги или посещаемость занятий, начатое или
   * просроченное ДЗ. Только что выданное и нетронутое ДЗ (или урок без итогов) фактом не считается:
   * резюме ИИ по такому ученику писало «за месяц не решил ни одного номера» про аккаунт, которому
   * несколько минут (QA 09.12.2026), и тратило бюджет ИИ впустую.
   */
  hasWorkFacts: boolean;
  current: {
    topics: OverviewTopic[];
    lessons: OverviewLesson[];
    /** Последние занятия с номерами — материал для резюме ИИ. */
    lessonsWithNumbers: OverviewLesson[];
    homeworks: (OverviewInput["homeworkHistory"][number] & { state: OverviewHomeworkState; overdue: boolean })[];
  };
  level: {
    speed: number | null;
    /** Всего по банку: решено верно, с ошибками, не решено. */
    green: number;
    yellow: number;
    red: number;
    /** Доля решённого верно среди всех отмеченных номеров, 0–100; null — отметок нет. */
    cleanPercent: number | null;
    /** Решено по неделям, от старой к новой; последняя — текущая. */
    solvedByWeek: number[];
    weekStarts: Date[];
    solvedLast7Days: number;
    solvedLast30Days: number;
    /** В среднем номеров на занятие и из них решено (по занятиям с отметками); null — занятий не было. */
    lessonAverage: { total: number; solved: number; lessons: number } | null;
  };
  weak: {
    /** В чём ученик ошибался в ДЗ за 30 дней: вид ошибки и сколько раз, от частых к редким. */
    mistakes: { kind: string; count: number }[];
    /** Темы, где ошибок больше всего. */
    errorTopics: { topic: string; count: number }[];
    /** Темы с нерешёнными (красными) номерами. */
    redTopics: { id: string; title: string; red: number }[];
    /** Не решено на последних занятиях. */
    lessonNotSolved: number;
    /** Разборы последних ошибок: на вкладке не показываются (решение владельца 01.12.2026), это материал для резюме ИИ. */
    notes: { topic: string | null; number: string | null; note: string }[];
  };
  discipline: {
    /** Посещаемость за два месяца; total — отмеченные занятия. */
    attendance: { present: number; late: number; absent: number; excused: number; total: number };
    /** ДЗ, срок которых прошёл за два месяца. */
    /**
     * ДЗ за два месяца, включая текущие (срок ещё впереди). overdue — сколько из
     * незавершённых уже просрочено: только это и говорит о дисциплине.
     */
    homework: { total: number; done: number; partial: number; untouched: number; overdue: number };
    /** В скольких днях из последних 30 ученик занимался. */
    activeDays30: number;
    /** Сколько дней назад занимался последний раз; null — ещё не занимался. */
    daysSinceActivity: number | null;
    /** [MOBILE] The instant behind `daysSinceActivity` = the input (the DTO sends instants; the client counts days). */
    lastActivityAt: Date | null;
  };
};

function homeworkState(homework: { total: number; green: number; yellow: number; red: number }): OverviewHomeworkState {
  const solved = homework.green + homework.yellow;

  if (homework.total > 0 && solved >= homework.total) {
    return "done";
  }

  // Начато — есть хотя бы одна отметка, даже «не решил»: ученик за ДЗ уже брался.
  return solved + homework.red > 0 ? "partial" : "untouched";
}

export function buildStudentOverview(input: OverviewInput): StudentOverview {
  const nowMs = input.now.getTime();
  // Календарные дни в поясе читателя, а не сутки по 24 часа: отметка «вчера в 23:00» утром —
  // это «вчера», а не «сегодня».
  const zone = input.zone ?? SCHOOL_ZONE;
  const daysAgo = (date: Date) => Math.max(0, zonedDayNumber(input.now, zone) - zonedDayNumber(date, zone));

  let green = 0;
  let yellow = 0;
  let red = 0;
  const solvedDates: Date[] = [];
  const topics: (OverviewTopic & { lastActivityMs: number })[] = [];

  for (const topic of input.topics) {
    let topicGreen = 0;
    let topicYellow = 0;
    let topicRed = 0;
    let topicLastActivity = 0;
    let maxSolvedLevel: number | null = null;

    for (const entry of topic.numbers) {
      if (entry.status === "GREEN") topicGreen += 1;
      else if (entry.status === "YELLOW") topicYellow += 1;
      else if (entry.status === "RED") topicRed += 1;

      if (isSolved(entry.status)) {
        const level = numberLevel(entry.number);

        if (level !== null && (maxSolvedLevel === null || level > maxSolvedLevel)) {
          maxSolvedLevel = level;
        }
      }

      if (entry.status !== null && entry.statusChangedAt) {
        const changedAt = entry.statusChangedAt;

        topicLastActivity = Math.max(topicLastActivity, changedAt.getTime());

        if (isSolved(entry.status)) {
          solvedDates.push(changedAt);
        }
      }
    }

    green += topicGreen;
    yellow += topicYellow;
    red += topicRed;

    if (topicGreen + topicYellow + topicRed === 0) {
      continue;
    }

    topics.push({
      id: topic.id,
      title: topic.title,
      total: topic.numbers.length,
      green: topicGreen,
      yellow: topicYellow,
      red: topicRed,
      solvedPercent: topic.numbers.length > 0 ? Math.round(((topicGreen + topicYellow) / topic.numbers.length) * 100) : 0,
      daysSinceActivity: topicLastActivity > 0 ? daysAgo(new Date(topicLastActivity)) : 0,
      workingLevel: resolveWorkingLevel(topic.numbers),
      maxSolvedLevel,
      lastActivityAt: topicLastActivity > 0 ? new Date(topicLastActivity) : null,
      lastActivityMs: topicLastActivity
    });
  }

  const currentTopics = [...topics]
    .sort((left, right) => right.lastActivityMs - left.lastActivityMs || left.title.localeCompare(right.title, "ru"))
    .slice(0, OVERVIEW_TOPICS_LIMIT)
    .map(
      (topic): OverviewTopic => ({
        id: topic.id,
        title: topic.title,
        total: topic.total,
        green: topic.green,
        yellow: topic.yellow,
        red: topic.red,
        solvedPercent: topic.solvedPercent,
        daysSinceActivity: topic.daysSinceActivity,
        workingLevel: topic.workingLevel,
        maxSolvedLevel: topic.maxSolvedLevel,
        lastActivityAt: topic.lastActivityAt
      })
    );

  const buckets = buildWeekBuckets(input.now, OVERVIEW_WEEKS);
  const markedLessons = input.lessonHistory.filter((lesson) => lesson.total - lesson.unmarked > 0);
  // Среднее — по занятиям, где отмечено всё: сданное без отметки (его приняли без проверки ИИ и ещё не смотрели)
  // считалось бы нерешённым, а без этих номеров выходило бы, что ученик делает вдвое меньше.
  const fullyMarkedLessons = markedLessons.filter((lesson) => lesson.unmarked === 0);
  const marked = green + yellow + red;
  const disciplineFrom = nowMs - DISCIPLINE_WINDOW_DAYS * DAY_MS;
  const attendance = { present: 0, late: 0, absent: 0, excused: 0, total: 0 };

  for (const entry of input.attendance) {
    if (entry.startsAt.getTime() < disciplineFrom || entry.startsAt.getTime() > nowMs || entry.attendance === "UNKNOWN") {
      continue;
    }

    attendance.total += 1;

    if (entry.attendance === "PRESENT") attendance.present += 1;
    else if (entry.attendance === "LATE") attendance.late += 1;
    else if (entry.attendance === "ABSENT") attendance.absent += 1;
    else attendance.excused += 1;
  }

  const homework = { total: 0, done: 0, partial: 0, untouched: 0, overdue: 0 };

  // [MOBILE] `!entry.handedIn`: see `OverviewInput.homeworkHistory`.
  const isPast = (entry: OverviewInput["homeworkHistory"][number]) => entry.deadlineAt !== null && entry.deadlineAt.getTime() < nowMs;
  const isOverdue = (entry: OverviewInput["homeworkHistory"][number], state: OverviewHomeworkState) => state !== "done" && isPast(entry) && !entry.handedIn;

  for (const entry of input.homeworkHistory) {
    // Срок (а без срока — выдача) в последние два месяца или ещё впереди: текущее ДЗ «в процессе»
    // тоже считается, иначе у ученика с одним начатым ДЗ сводка показывала бы ноль.
    if ((entry.deadlineAt ?? entry.issuedAt).getTime() < disciplineFrom) {
      continue;
    }

    const state = homeworkState(entry);

    homework.total += 1;
    homework[state] += 1;

    if (isOverdue(entry, state)) {
      homework.overdue += 1;
    }
  }

  const lessons = [
    ...input.lessonHistory,
    ...(input.lessonsWithoutNumbers ?? []).map(
      (lesson): OverviewLesson => ({ ...lesson, topics: [], total: 0, solved: 0, partial: 0, notSolved: 0, skipped: 0, unmarked: 0 })
    )
  ].sort((left, right) => right.date.getTime() - left.date.getTime());

  const homeworkFacts = input.homeworkHistory.some(
    (entry) => homeworkState(entry) !== "untouched" || isPast(entry)
  );

  return {
    isEmpty: marked === 0 && lessons.length === 0 && input.homeworkHistory.length === 0,
    hasWorkFacts: marked > 0 || markedLessons.length > 0 || attendance.total > 0 || homeworkFacts,
    current: {
      topics: currentTopics,
      lessons: lessons.slice(0, OVERVIEW_LESSONS_LIMIT),
      lessonsWithNumbers: input.lessonHistory.slice(0, OVERVIEW_LESSONS_LIMIT),
      homeworks: input.homeworkHistory.slice(0, OVERVIEW_HOMEWORKS_LIMIT).map((entry) => {
        const state = homeworkState(entry);

        return { ...entry, state, overdue: isOverdue(entry, state) };
      })
    },
    level: {
      speed: input.speed,
      green,
      yellow,
      red,
      cleanPercent: marked > 0 ? Math.round((green / marked) * 100) : null,
      solvedByWeek: countByWeek(solvedDates, buckets),
      weekStarts: buckets.map((bucket) => bucket.start),
      solvedLast7Days: solvedDates.filter((date) => nowMs - date.getTime() <= 7 * DAY_MS).length,
      solvedLast30Days: solvedDates.filter((date) => nowMs - date.getTime() <= 30 * DAY_MS).length,
      lessonAverage:
        fullyMarkedLessons.length > 0
          ? {
              lessons: fullyMarkedLessons.length,
              total: Math.round(fullyMarkedLessons.reduce((sum, lesson) => sum + lesson.total, 0) / fullyMarkedLessons.length),
              solved: Math.round(
                fullyMarkedLessons.reduce((sum, lesson) => sum + lesson.solved + lesson.partial, 0) / fullyMarkedLessons.length
              )
            }
          : null
    },
    weak: {
      mistakes: input.errorKinds
        .filter((entry) => entry.count > 0)
        .sort((left, right) => right.count - left.count || left.kind.localeCompare(right.kind))
        .slice(0, OVERVIEW_MISTAKES_LIMIT)
        .map(({ kind, count }) => ({ kind, count })),
      errorTopics: input.errorProfile
        .map((entry) => ({ topic: entry.topic, count: entry.conceptual + entry.technical + entry.incomplete }))
        .filter((entry) => entry.count > 0)
        .sort((left, right) => right.count - left.count)
        .slice(0, 3),
      redTopics: topics
        .filter((topic) => topic.red > 0)
        .sort((left, right) => right.red - left.red || left.title.localeCompare(right.title, "ru"))
        .slice(0, 5)
        .map((topic) => ({ id: topic.id, title: topic.title, red: topic.red })),
      lessonNotSolved: input.lessonHistory
        .slice(0, OVERVIEW_LESSONS_LIMIT)
        .reduce((sum, lesson) => sum + lesson.notSolved, 0),
      notes: input.recentMistakes
        .flatMap((entry) => (entry.note?.trim() ? [{ topic: entry.topic, number: entry.number, note: entry.note.trim() }] : []))
        .slice(0, 3)
    },
    discipline: {
      attendance,
      homework,
      // Сутки — по московскому календарю, как стрики: это правило подсчёта, а не показ.
      activeDays30: new Set(input.activityTimes.map((at) => zonedDayKey(at, SCHOOL_ZONE))).size,
      daysSinceActivity: input.lastActivityAt ? daysAgo(input.lastActivityAt) : null,
      lastActivityAt: input.lastActivityAt
    }
  };
}
