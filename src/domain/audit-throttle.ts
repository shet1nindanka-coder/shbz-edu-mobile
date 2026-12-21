// Ported 1:1 from the site (lib/audit-throttle.ts) — only the imports differ.
/*
 * Сдерживание повторяющихся записей журнала: одно и то же событие (ошибка сервера, блокировка
 * входа по одному логину, отказ ИИ по бюджету) пишется не чаще раза в cooldown, остальные
 * считаются и уходят числом в следующую запись. Без этого подбор пароля или упавшая база
 * за минуту заполнили бы журнал одинаковыми строками. Состояние — в памяти процесса
 * (один инстанс, как у троттлинга Telegram).
 */

export type AuditThrottle = {
  lastAt: Map<string, number>;
  suppressed: Map<string, number>;
};

export type AuditThrottleDecision = { write: true; suppressed: number } | { write: false };

export function createAuditThrottle(): AuditThrottle {
  return { lastAt: new Map(), suppressed: new Map() };
}

// Ключей немного (события, логины под перебором), но без потолка перебор случайных логинов
// раздувал бы карту. Старые ключи вычищаются, когда их больше этого числа.
const MAX_KEYS = 2_000;

function prune(state: AuditThrottle, now: number, cooldownMs: number) {
  if (state.lastAt.size <= MAX_KEYS) {
    return;
  }

  for (const [key, at] of state.lastAt) {
    if (now - at >= cooldownMs) {
      state.lastAt.delete(key);
      state.suppressed.delete(key);
    }
  }
}

/** Писать ли запись по ключу сейчас; при записи возвращает, сколько повторов было пропущено. */
export function takeAuditSlot(state: AuditThrottle, key: string, now: number, cooldownMs: number): AuditThrottleDecision {
  const last = state.lastAt.get(key);

  if (last !== undefined && now - last < cooldownMs) {
    state.suppressed.set(key, (state.suppressed.get(key) ?? 0) + 1);
    return { write: false };
  }

  prune(state, now, cooldownMs);

  const suppressed = state.suppressed.get(key) ?? 0;
  state.suppressed.delete(key);
  state.lastAt.set(key, now);

  return { write: true, suppressed };
}
