// Ported 1:1 from the site (lib/stable-list.ts) — only the imports differ.
/*
 * Списки, которые не перестраиваются под рукой (решения владельца 09.12.2026, №16 и №26).
 *
 * Учитель ставит отметки и записывает звонки, страница после этого обновляется с сервера —
 * и карточка, которую он только что трогал, уезжала: ДЗ — в свёрнутые «Выполненные», ученик в
 * «Звонках» — вниз списка. Промах пальцем было не исправить. Теперь место элемента запоминается,
 * когда он впервые появился на экране, и держится до ухода со страницы (состояние компонента).
 * Чистые функции: компонент хранит «что уже видели», а раскладку считает здесь.
 */

/**
 * Строки по первому появлению: показанные — на своих местах, новые — следом, в порядке сервера. Данные
 * строки — свежие, если сервер их прислал. Показанная строка остаётся, даже когда в порции её больше
 * нет: ученик, которому только что позвонили, срочным быть перестал, но со страницы не пропадает.
 */
export function keepSeenRows<T>(seenRows: readonly T[], freshRows: readonly T[], keyOf: (item: T) => string): T[] {
  const freshByKey = new Map(freshRows.map((item) => [keyOf(item), item] as const));
  const seenKeys = new Set(seenRows.map(keyOf));

  return [
    ...seenRows.map((item) => freshByKey.get(keyOf(item)) ?? item),
    ...freshRows.filter((item) => !seenKeys.has(keyOf(item)))
  ];
}

/**
 * Группа и место элемента по первому появлению: элемент остаётся там, где его увидели впервые, даже
 * если по свежим данным он уже относится к другой группе или сервер прислал его в другом порядке
 * (выполненное ДЗ у сервера последнее). Новые элементы — в свою «естественную» группу, следом за
 * известными. Порядок помнит сама карта групп: ключи в ней стоят в порядке первого появления.
 */
export function keepFirstSeenGroup<T, G extends string>(
  items: readonly T[],
  seenGroups: ReadonlyMap<string, G>,
  keyOf: (item: T) => string,
  naturalGroup: (item: T) => G
): Map<G, T[]> {
  const places = new Map(Array.from(seenGroups.keys(), (key, index) => [key, index] as const));
  const placeOf = (item: T) => places.get(keyOf(item)) ?? places.size;
  const result = new Map<G, T[]>();

  for (const item of [...items].sort((left, right) => placeOf(left) - placeOf(right))) {
    const group = seenGroups.get(keyOf(item)) ?? naturalGroup(item);
    const bucket = result.get(group);

    if (bucket) {
      bucket.push(item);
    } else {
      result.set(group, [item]);
    }
  }

  return result;
}

/** Запомненные группы плюс группы новых элементов; та же карта, если нового нет. */
export function rememberGroups<T, G extends string>(
  seenGroups: ReadonlyMap<string, G>,
  items: readonly T[],
  keyOf: (item: T) => string,
  naturalGroup: (item: T) => G
): ReadonlyMap<string, G> {
  const fresh = items.filter((item) => !seenGroups.has(keyOf(item)));

  if (fresh.length === 0) {
    return seenGroups;
  }

  const next = new Map(seenGroups);

  for (const item of fresh) {
    next.set(keyOf(item), naturalGroup(item));
  }

  return next;
}
