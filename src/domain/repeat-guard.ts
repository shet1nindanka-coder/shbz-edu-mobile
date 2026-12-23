// Ported 1:1 from the site (lib/repeat-guard.ts) — only this note differs. Re-port instead of hand-editing; anything the app
// changes on purpose is marked [MOBILE]. The mock passes its own clock (`now: ctx.now`) and drops the memories together
// with the dataset (95-sync-shell §2.16).
/*
 * Повтор того же действия, когда потерялся только ответ: связь моргнула, человек нажал ещё раз — и появлялись
 * второе такое же фото или второй ученик (проверка 22.12.2026). Память процесса: инстанс один. Чистый модуль,
 * тесты — tests/repeat-guard.test.ts. Для ДЗ то же делает база — lib/homework-repeat.ts.
 */

/** Не больше стольких записей: старые вытесняются. */
const MAX_ENTRIES = 5_000;

/** Недавнее по ключу; запись живёт windowMs. */
export function createRecentMemory<Value>(windowMs: number, now: () => number = Date.now) {
  const entries = new Map<string, { value: Value; at: number }>();

  return {
    get(key: string): Value | null {
      const entry = entries.get(key);

      return entry && now() - entry.at <= windowMs ? entry.value : null;
    },
    set(key: string, value: Value) {
      // Map хранит порядок добавления: устаревшие — всегда в начале.
      for (const [oldKey, entry] of entries) {
        if (now() - entry.at <= windowMs && entries.size < MAX_ENTRIES) {
          break;
        }

        entries.delete(oldKey);
      }

      entries.delete(key);
      entries.set(key, { value, at: now() });
    },
    delete(key: string) {
      entries.delete(key);
    }
  };
}

/**
 * Выполнить один раз: повтор с тем же ключом за windowMs получает результат первого, даже если тот ещё идёт.
 * Неудачу (isDone — нет) не запоминаем: её и повторяют.
 */
export function createRepeatGuard<Result>(windowMs: number, isDone: (result: Result) => boolean, now?: () => number) {
  const runs = createRecentMemory<Promise<Result>>(windowMs, now);

  return function once(key: string, run: () => Promise<Result>): Promise<Result> {
    const earlier = runs.get(key);

    if (earlier) {
      return earlier;
    }

    const result = run();

    runs.set(key, result);
    result.then(
      (value) => {
        if (!isDone(value)) {
          runs.delete(key);
        }
      },
      () => runs.delete(key)
    );

    return result;
  };
}
