// Ported 1:1 from the site (lib/site-settings-diff.ts) — only the imports differ.
/*
 * Что поменялось при сохранении настроек дев-панели — для журнала действий: «было → стало»
 * по каждому ключу. Ключи — как в коде (lib/site-settings.ts): журнал читает разработчик, а
 * одно имя настройки в коде и в журнале проще искать. Секретов среди этих настроек нет
 * (ключи API живут в env), поэтому значения пишутся как есть, только длинные обрезаются.
 */

export type SettingChange = { key: string; from: string; to: string };

const VALUE_MAX = 60;

function show(value: unknown) {
  const text = value === "" || value === null || value === undefined ? "—" : String(value);
  return text.length > VALUE_MAX ? `${text.slice(0, VALUE_MAX - 1)}…` : text;
}

/** Изменённые ключи в порядке настроек после сохранения. */
export function diffSiteSettings<T extends Record<string, unknown>>(before: T, after: T): SettingChange[] {
  return Object.keys(after).flatMap((key) =>
    before[key] === after[key] ? [] : [{ key, from: show(before[key]), to: show(after[key]) }]
  );
}

/** «aiModel: a → b; aiDailyLimit: 200 → 300» — одна строка для текста записи. */
export function formatSettingChanges(changes: readonly SettingChange[]) {
  return changes.map((change) => `${change.key}: ${change.from} → ${change.to}`).join("; ");
}
