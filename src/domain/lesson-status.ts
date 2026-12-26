// Ported 1:1 from the site (lib/lesson-status.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
// Статус урока — производная от расписания, а не хранимое состояние.
// Урок открыт дольше, чем идёт по расписанию (решение владельца 01.12.2026): ученик может
// зайти за 5 минут до начала и досдать решения ещё 20 минут после конца — не останавливаться
// на полуслове. Поэтому статусов два:
// - deriveLessonStatus — «открыт ли урок для работы»: «Идёт» от startsAt − 5 мин до
//   startsAt + duration + 20 мин. По нему живут вкладка «Урок» ученика, приём сдач, доска
//   учителя и закрытие итогов (итоги закрываются только после этих 20 минут);
// - deriveScheduledLessonStatus — строго по расписанию: startsAt…startsAt + duration.
//   По нему живут правила «до начала» (запись на открытое занятие, отказ ведущего,
//   уведомление об отмене), календарь и «следующий урок» на главной учителя.
// У урока без даты остаётся статус из БД (исторические уроки и ручные сборки без расписания).
// Единственное перекрытие: finishedAt — учитель завершил урок досрочно,
// расписание и запас после конца после этого не имеют значения.

export type DerivedLessonStatus = "PLANNED" | "ACTIVE" | "FINISHED";

/** За сколько до начала по расписанию урок открывается ученику. */
export const LESSON_OPEN_BEFORE_MS = 5 * 60_000;
/** Сколько после конца по расписанию урок остаётся открытым: доделать и досдать. */
export const LESSON_OPEN_AFTER_MS = 20 * 60_000;

const KNOWN_STATUSES: DerivedLessonStatus[] = ["PLANNED", "ACTIVE", "FINISHED"];

type LessonTimingInput = {
  startsAt: Date | string | null;
  durationMinutes: number;
  status: string;
  finishedAt?: Date | string | null;
};

function statusWithin(lesson: LessonTimingInput, now: number, beforeMs: number, afterMs: number): DerivedLessonStatus {
  if (lesson.finishedAt) {
    const finished = new Date(lesson.finishedAt).getTime();

    if (Number.isFinite(finished) && finished <= now) {
      return "FINISHED";
    }
  }

  const start = lesson.startsAt ? new Date(lesson.startsAt).getTime() : Number.NaN;

  if (!Number.isFinite(start)) {
    return KNOWN_STATUSES.includes(lesson.status as DerivedLessonStatus)
      ? (lesson.status as DerivedLessonStatus)
      : "PLANNED";
  }

  if (now < start - beforeMs) {
    return "PLANNED";
  }

  const durationMs = Math.max(0, lesson.durationMinutes) * 60_000;

  if (now < start + durationMs + afterMs) {
    return "ACTIVE";
  }

  return "FINISHED";
}

/** Открыт ли урок для работы: «Идёт» — с запасом до начала и после конца по расписанию. */
export function deriveLessonStatus(lesson: LessonTimingInput, now: number = Date.now()): DerivedLessonStatus {
  return statusWithin(lesson, now, LESSON_OPEN_BEFORE_MS, LESSON_OPEN_AFTER_MS);
}

/** Статус строго по расписанию, без запасов: для правил «до начала» и календаря. */
export function deriveScheduledLessonStatus(lesson: LessonTimingInput, now: number = Date.now()): DerivedLessonStatus {
  return statusWithin(lesson, now, 0, 0);
}

/**
 * Можно ли назначить или перенести время занятия: только до начала по расписанию (решение владельца
 * 09.12.2026). Старому занятию без времени — пока оно не завершено.
 */
export function canRescheduleLesson(lesson: LessonTimingInput, now: number = Date.now()): boolean {
  const status = deriveScheduledLessonStatus(lesson, now);

  return lesson.startsAt ? status === "PLANNED" : status !== "FINISHED";
}

/**
 * [MOBILE] The homework «по итогам» is given from the start of the lesson on: before it there are no results, and without a time
 * there is no start (test people, rounds 3 and 4). For the page of a lesson and for the lesson in the student card.
 */
export function homeworkTooEarly(lesson: { status: string; startsAt: string | null }, now: number): boolean {
  if (lesson.status === "FINISHED") return false;
  return lesson.startsAt === null || now < Date.parse(lesson.startsAt);
}

/** Когда урок открывается ученику: за LESSON_OPEN_BEFORE_MS до начала по расписанию. */
export function lessonOpensAt(startsAt: Date | string): Date {
  return new Date(new Date(startsAt).getTime() - LESSON_OPEN_BEFORE_MS);
}

/**
 * Когда урок закрывается для сдач: конец по расписанию плюс LESSON_OPEN_AFTER_MS.
 * Досрочное завершение (finishedAt) закрывает сразу. null — у урока нет даты.
 */
export function lessonClosesAt(lesson: {
  startsAt: Date | string | null;
  durationMinutes: number;
  finishedAt?: Date | string | null;
}): Date | null {
  if (lesson.finishedAt) {
    return new Date(lesson.finishedAt);
  }

  if (!lesson.startsAt) {
    return null;
  }

  return new Date(
    new Date(lesson.startsAt).getTime() + Math.max(0, lesson.durationMinutes) * 60_000 + LESSON_OPEN_AFTER_MS
  );
}

/**
 * Дата занятия для истории («Последние занятия», досье ИИ-подбора и резюме): время по
 * расписанию, а не создания урока. Урок, который ещё не начался, в историю не идёт — null.
 * Урок без времени не начнётся, пока его не назначат, поэтому в истории он только тогда, когда
 * следы занятия есть (итог номера или сдача — старые записи до появления времени у уроков), и
 * датируется созданием; без следов — null.
 */
export function lessonHistoryDate(
  lesson: { startsAt: Date | null; createdAt: Date },
  now: number,
  hasActivity: boolean
): Date | null {
  if (!lesson.startsAt) {
    return hasActivity ? lesson.createdAt : null;
  }

  return lesson.startsAt.getTime() > now ? null : lesson.startsAt;
}

/**
 * Какой урок показать ученику, если открыто сразу два (занятия подряд: одно ещё «досдаётся»,
 * другое уже началось или вот-вот начнётся). Идущий по расписанию важнее всего; затем тот, что
 * досдаётся (доделать начатое важнее раннего входа); затем открытый заранее.
 */
export function pickOpenLesson<T extends LessonTimingInput>(lessons: readonly T[], now: number): T | null {
  const open = lessons.filter((lesson) => deriveLessonStatus(lesson, now) === "ACTIVE");

  return (
    open.find((lesson) => deriveScheduledLessonStatus(lesson, now) === "ACTIVE") ??
    open.find((lesson) => deriveScheduledLessonStatus(lesson, now) === "FINISHED") ??
    open[0] ??
    null
  );
}

/** Предел setTimeout: больший delay (от 2^31 мс ≈ 24,8 суток) браузер выполняет сразу. */
export const MAX_TIMER_DELAY_MS = 2_147_483_647;

/** Как часто видимая вкладка «Урок» сверяется со стенными часами — страховка таймера начала. */
export const LESSON_START_CHECK_INTERVAL_MS = 30_000;

// Запас после startsAt: refresh должен прийти, когда сервер уже считает урок идущим.
const LESSON_START_REFRESH_GRACE_MS = 1000;

// Ожидание до перерисовки без предела setTimeout; null — дата битая или свежий рендер уже после начала.
function lessonStartWaitMs(startsAt: Date | string, serverNow: number, clientNow?: number): number | null {
  const start = new Date(startsAt).getTime();
  const now = clientNow === undefined ? serverNow : Math.max(serverNow, clientNow);

  if (!Number.isFinite(start) || !Number.isFinite(now) || (clientNow === undefined && start <= serverNow)) {
    return null;
  }

  return Math.max(0, start - now) + LESSON_START_REFRESH_GRACE_MS;
}

/**
 * Через сколько мс перерисовать пустую вкладку «Урок», чтобы застать начало урока.
 * serverNow — время рендера страницы по часам сервера (снятое до запроса данных),
 * clientNow — Date.now() устройства.
 * Первый показ мог прийти из кэша роутера («Назад», staleTimes) со старым serverNow,
 * поэтому берём более позднее из двух. Свежий ответ на refresh передаётся без clientNow:
 * верим серверу, иначе спешащие часы устройства гоняли бы refresh по кругу до начала.
 * null — таймер не ставим: дата битая, урок дальше предела setTimeout или свежий
 * рендер уже после начала (refresh ничего не изменит, а повтор зациклился бы).
 */
export function lessonStartRefreshDelay(
  startsAt: Date | string,
  serverNow: number,
  clientNow?: number
): number | null {
  const delay = lessonStartWaitMs(startsAt, serverNow, clientNow);

  return delay !== null && delay <= MAX_TIMER_DELAY_MS ? delay : null;
}

/** Наблюдатель начала урока на одном рендере вкладки «Урок». */
export type LessonStartWatch = {
  startsAt: Date | string;
  /** Время рендера по часам сервера. */
  serverNow: number;
  /** Date.now() устройства в момент, когда рендер смонтирован и поставлен таймер. */
  mountedAt: number;
  /** Первый показ: страница могла прийти из кэша роутера со старым serverNow. */
  firstRender: boolean;
  /** Таймер lessonStartRefreshDelay уже сработал. */
  timerFired: boolean;
  /** Этот рендер уже обновляли. */
  refreshed: boolean;
};

/**
 * Обновить ли вкладку «Урок» сейчас (now — Date.now(), hidden — document.hidden).
 * Таймер стоит, пока устройство спит, а после пробуждения ноутбука с открытой вкладкой
 * visibilitychange не приходит. Стенные часы во сне идут, поэтому вкладка сверяется с ними
 * (раз в LESSON_START_CHECK_INTERVAL_MS и при показе): прошло ли с монтирования столько, сколько
 * ждёт таймер. Date.now() со startsAt напрямую не сравниваем: при спешащих часах устройства
 * refresh шёл бы каждые полминуты до настоящего начала.
 * Один refresh на рендер: ответ на него смонтирует наблюдатель заново со свежим serverNow.
 * Скрытую вкладку не обновляем, как и realtime-слушатель, — обновимся при показе.
 */
export function shouldRefreshForLessonStart(watch: LessonStartWatch, now: number, hidden: boolean): boolean {
  if (watch.refreshed || hidden) {
    return false;
  }

  if (watch.timerFired) {
    return true;
  }

  const wait = lessonStartWaitMs(watch.startsAt, watch.serverNow, watch.firstRender ? watch.mountedAt : undefined);

  return wait !== null && now - watch.mountedAt >= wait;
}
