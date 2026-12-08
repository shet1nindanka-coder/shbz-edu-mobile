// Ported 1:1 from the site (lib/lesson-live.ts) — only the imports differ. Re-port instead of hand-editing;
// anything the app changes on purpose is marked [MOBILE].
// Чистая логика живого экрана урока: закрытость номеров, открытие доп. части,
// простой ученика и время, потраченное на номер. Без БД и без React — покрыто
// тестами tests/lesson-live.test.ts.

export const LESSON_SUBMISSION_MAX_PHOTOS = 3;
/**
 * Суммарный размер фото одной сдачи. Равен MAX_UPLOAD_SIZE_BYTES (lib/upload-validation.ts —
 * серверный модуль, в клиентский код не импортируется); равенство держит тест. Клиент проверяет
 * размер до отправки: запрос крупнее отклоняет ещё nginx (client_max_body_size 16M) страницей
 * без текста, и ученик видел бы только «Не удалось сдать решение».
 */
export const LESSON_SUBMISSION_MAX_TOTAL_BYTES = 15 * 1024 * 1024;

type LiveItemState = {
  isExtra: boolean;
  /** Итог урока, выставленный учителем или предзаполненный ИИ. */
  result: string | null;
  /** Вердикт последней завершённой ИИ-проверки сдачи. */
  latestVerdict: string | null;
};

/**
 * Номер «закрыт»: по нему есть вердикт CORRECT или учитель поставил итог
 * (кроме «не решил» — такой номер ученик может перерешать прямо на уроке).
 */
export function isLessonItemClosed(item: LiveItemState) {
  if (item.result === "SOLVED" || item.result === "PARTIAL" || item.result === "SKIPPED") {
    return true;
  }

  return item.latestVerdict === "CORRECT";
}

/** Доп. часть открывается, когда закрыт каждый номер основной части. */
export function isExtraPartUnlocked(items: LiveItemState[]) {
  const mainItems = items.filter((item) => !item.isExtra);

  if (mainItems.length === 0) {
    return true;
  }

  return mainItems.every((item) => isLessonItemClosed(item));
}

/** Сдавать можно, пока номер не закрыт «положительно» (перерешать после NOT_SOLVED — можно). */
export function canSubmitLessonItem(item: LiveItemState) {
  return !isLessonItemClosed(item);
}

export type IdleLevel = "ok" | "warn" | "alert";

/**
 * Простой ученика на уроке: сколько минут прошло с последнего действия
 * (вход на вкладку урока, сдача фото). Если действий не было вовсе,
 * якорь — начало урока. Простой считается только во время урока по расписанию
 * (до lessonEndsAt): время на досдачу после конца — добровольное, ученик вправе уйти.
 */
export function computeIdleLevel(
  input: {
    lastActivityAt: number | null;
    lessonStartedAt: number;
    /** Конец урока по расписанию; после него простой не считается. */
    lessonEndsAt?: number | null;
    warnMinutes: number;
    alertMinutes: number;
  },
  now: number
): { level: IdleLevel; idleMinutes: number } {
  if (input.lessonEndsAt != null && now >= input.lessonEndsAt) {
    return { level: "ok", idleMinutes: 0 };
  }

  const anchor = Math.max(input.lastActivityAt ?? 0, input.lessonStartedAt);
  const idleMinutes = Math.max(0, Math.floor((now - anchor) / 60_000));

  if (idleMinutes >= input.alertMinutes) {
    return { level: "alert", idleMinutes };
  }

  if (idleMinutes >= input.warnMinutes) {
    return { level: "warn", idleMinutes };
  }

  return { level: "ok", idleMinutes };
}

/**
 * Минуты, потраченные на номер: от предыдущего события участника (прошлая
 * сдача, вход в урок, старт урока) до момента сдачи. Сдачи должны приходить
 * в хронологическом порядке.
 */
export function computeSpentMinutes(
  submittedAtMs: number[],
  anchors: { lessonStartedAt: number; joinedAt: number | null }
): number[] {
  let previous = Math.max(anchors.lessonStartedAt, anchors.joinedAt ?? 0);
  const result: number[] = [];

  for (const submittedAt of submittedAtMs) {
    result.push(Math.max(0, Math.round((submittedAt - previous) / 60_000)));
    previous = Math.max(previous, submittedAt);
  }

  return result;
}

export type AutoLessonResult = "SOLVED" | "PARTIAL" | "NOT_SOLVED";

/**
 * Автоитог по вердикту ИИ-проверки сдачи (правила владельца):
 * - верно с первой попытки → SOLVED («решил»);
 * - верно после ошибочных попыток → PARTIAL («с ошибками»);
 * - неверно → NOT_SOLVED («не решил»);
 * - не распознано → итог не трогаем, решает учитель.
 * Уже закрытый положительно номер (SOLVED/PARTIAL/SKIPPED) не переписываем —
 * это либо ручная отметка учителя, либо более ранний зачёт.
 */
export function decideAutoLessonResult(input: {
  verdict: "CORRECT" | "INCORRECT" | "UNCERTAIN";
  currentResult: string | null;
  hadIncorrectBefore: boolean;
}): AutoLessonResult | null {
  const { verdict, currentResult, hadIncorrectBefore } = input;

  if (verdict === "UNCERTAIN") {
    return null;
  }

  if (currentResult === "SOLVED" || currentResult === "PARTIAL" || currentResult === "SKIPPED") {
    return null;
  }

  if (verdict === "INCORRECT") {
    return currentResult === "NOT_SOLVED" ? null : "NOT_SOLVED";
  }

  // CORRECT: прошлые ошибочные попытки или уже стоящее «не решил» — значит, решил не с первого раза.
  return hadIncorrectBefore || currentResult === "NOT_SOLVED" ? "PARTIAL" : "SOLVED";
}

/**
 * Итог по окончании урока для номера без отметки (правило владельца):
 * ученик вообще не сдавал номер — «не успел» (мог не дойти и до основной
 * части); сдавал, но решение так и не зачтено — «не решил».
 * Сдача ещё в очереди проверки — итог не ставим: его поставит сама проверка
 * по вердикту. Иначе верное с первой попытки решение, сданное за минуту до
 * конца, получало «не решил», а потом вердикт превращал его в «с ошибками».
 */
export function decideEndOfLessonResult(input: {
  currentResult: string | null;
  hasSubmission: boolean;
  hasPendingCheck?: boolean;
}): "NOT_SOLVED" | "SKIPPED" | null {
  if (input.currentResult !== null || input.hasPendingCheck) {
    return null;
  }

  return input.hasSubmission ? "NOT_SOLVED" : "SKIPPED";
}
