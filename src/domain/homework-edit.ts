// Ported 1:1 from the site (lib/homework-edit.ts) — the pure part; only the imports differ.
// Re-port instead of hand-editing; anything the app changes on purpose is marked [MOBILE]:
// - the database part (`loadLockedHomeworkNumberIds`, `loadSolvedNumberIds`, `applyHomeworkEdit`,
//   `writeHomeworkAiEditState`, `failHomeworkAiEdit`) is not ported: the mock applies `planHomeworkEdit` itself.

/*
 * Правка уже выданного ДЗ ИИ по просьбе учителя: «убери это, добавь то, добавь из другой темы».
 * Применяется сразу (решение владельца 01.12.2026): ИИ возвращает, что убрать и что добавить
 * (lib/homework-edit-generate.ts), здесь это превращается в изменение набора ДЗ.
 *
 * Состояние последней правки лежит в HomeworkAssignment.aiEdit: генерация идёт в фоновой
 * очереди, карточка ДЗ у учителя опрашивает состояние и показывает итог или ошибку.
 */

export type HomeworkAiEditState = {
  status: "pending" | "done" | "failed";
  /** Когда учитель попросил правку, ISO. */
  requestedAt: string;
  finishedAt?: string;
  /** Что изменить — как написал учитель. */
  instruction: string;
  /** Темы, из которых можно добавлять; пусто — ИИ берёт темы самого ДЗ и названные в просьбе. */
  topicIds: string[];
  /** Код ошибки (ключ planErrors) при status = failed. */
  error?: string;
  /** Пояснение ИИ: что убрано, что добавлено, что выполнить не удалось. */
  summary?: string | null;
  removed?: number;
  added?: number;
};

/** Сколько правка считается идущей: дольше — запрос уже не дубль, а осознанный повтор. */
export const HOMEWORK_EDIT_IN_FLIGHT_MS = 3 * 60_000;
/** Дольше этого «идущая» правка считается потерянной (рестарт сервера): можно просить заново. */
export const HOMEWORK_EDIT_STALE_MS = 15 * 60_000;
/** Сколько карточка ДЗ показывает итог правки: дальше это уже не новость, а шум на карточке. */
export const HOMEWORK_EDIT_RESULT_VISIBLE_MS = 60 * 60_000;

export function parseHomeworkAiEditState(raw: unknown): HomeworkAiEditState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }

  const record = raw as Record<string, unknown>;
  const status = record.status;

  if ((status !== "pending" && status !== "done" && status !== "failed") || typeof record.requestedAt !== "string") {
    return null;
  }

  const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : undefined);

  return {
    status,
    requestedAt: record.requestedAt,
    finishedAt: typeof record.finishedAt === "string" ? record.finishedAt : undefined,
    instruction: typeof record.instruction === "string" ? record.instruction : "",
    topicIds: Array.isArray(record.topicIds)
      ? record.topicIds.filter((value): value is string => typeof value === "string")
      : [],
    error: typeof record.error === "string" ? record.error : undefined,
    summary: typeof record.summary === "string" ? record.summary : null,
    removed: count(record.removed),
    added: count(record.added)
  };
}

/** Правка ещё идёт: запрошена и не старше порога «потерялась». */
export function isHomeworkEditPending(state: HomeworkAiEditState | null, now: number) {
  if (!state || state.status !== "pending") {
    return false;
  }

  const requestedAt = new Date(state.requestedAt).getTime();

  return Number.isFinite(requestedAt) && now - requestedAt < HOMEWORK_EDIT_STALE_MS;
}

/** Можно ли уже просить правку заново: прежняя не идёт или идёт дольше, чем обычно занимает. */
export function canRequestHomeworkEdit(state: HomeworkAiEditState | null, now: number) {
  if (!state || state.status !== "pending") {
    return true;
  }

  const requestedAt = new Date(state.requestedAt).getTime();

  return !Number.isFinite(requestedAt) || now - requestedAt >= HOMEWORK_EDIT_IN_FLIGHT_MS;
}

/** Что о правке видит карточка ДЗ у учителя (страница и опрос состояния отдают одно и то же). */
export function toHomeworkAiEditView(state: HomeworkAiEditState | null, now: number) {
  if (!state) {
    return null;
  }

  // «Идёт» дольше порога — задача потерялась вместе с процессом: показываем как неудачу.
  const lost = state.status === "pending" && !isHomeworkEditPending(state, now);
  // Итог (готово или не удалось) нужен учителю сразу после правки; через час карточка его
  // уже не показывает — иначе строка про давнюю правку висела бы на ней всегда.
  const finishedAt = new Date(state.finishedAt ?? state.requestedAt).getTime();

  if (state.status !== "pending" && !(now - finishedAt < HOMEWORK_EDIT_RESULT_VISIBLE_MS)) {
    return null;
  }

  if (lost && !(now - new Date(state.requestedAt).getTime() < HOMEWORK_EDIT_STALE_MS + HOMEWORK_EDIT_RESULT_VISIBLE_MS)) {
    return null;
  }

  return {
    status: lost ? ("failed" as const) : state.status,
    requestedAt: state.requestedAt,
    instruction: state.instruction,
    error: lost ? ("failed" as const) : (state.error ?? null),
    summary: state.summary ?? null,
    removed: state.removed ?? 0,
    added: state.added ?? 0,
    // Правка «идёт» подозрительно долго (сервер могли перезапустить): карточка уже предлагает
    // попросить заново — сервер такой повтор принимает.
    canRetry: canRequestHomeworkEdit(state, now)
  };
}

/**
 * Что реально убрать и добавить. Правила те же, что у выдачи и у урока:
 * - номер, с которым ученик уже работал (есть статус или вердикт проверки), не убирается;
 * - уже решённый номер (зелёный или жёлтый) повторно не выдаётся;
 * - в ДЗ остаётся не больше maxItems номеров и хотя бы один.
 * null — менять нечего или набор стал бы пустым.
 */
export function planHomeworkEdit(input: {
  current: readonly { homeworkNumberId: string; locked: boolean }[];
  removeNumberIds: readonly string[];
  addNumberIds: readonly string[];
  solvedNumberIds: ReadonlySet<string>;
  maxItems: number;
}): { remove: string[]; add: string[] } | null {
  const currentIds = new Set(input.current.map((entry) => entry.homeworkNumberId));
  const removable = new Set(input.current.filter((entry) => !entry.locked).map((entry) => entry.homeworkNumberId));
  const remove = Array.from(new Set(input.removeNumberIds)).filter((id) => removable.has(id));
  const room = Math.max(0, input.maxItems - (currentIds.size - remove.length));
  const add = Array.from(new Set(input.addNumberIds))
    .filter((id) => !currentIds.has(id) && !input.solvedNumberIds.has(id))
    .slice(0, room);

  if (remove.length + add.length === 0 || currentIds.size - remove.length + add.length === 0) {
    return null;
  }

  return { remove, add };
}
