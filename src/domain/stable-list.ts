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

/** Порядок по первому появлению: известные — в запомненном порядке, новые — следом, в порядке сервера. */
export function keepFirstSeenOrder<T>(items: readonly T[], seenOrder: readonly string[], keyOf: (item: T) => string): T[] {
  const position = new Map(seenOrder.map((key, index) => [key, index] as const));
  const known: T[] = [];
  const fresh: T[] = [];

  for (const item of items) {
    if (position.has(keyOf(item))) {
      known.push(item);
    } else {
      fresh.push(item);
    }
  }

  known.sort((left, right) => position.get(keyOf(left))! - position.get(keyOf(right))!);

  return [...known, ...fresh];
}

/** Запомненный порядок плюс ключи, которых в нём ещё нет (в порядке items); тот же массив, если нового нет. */
export function rememberOrder<T>(seenOrder: readonly string[], items: readonly T[], keyOf: (item: T) => string): readonly string[] {
  const known = new Set(seenOrder);
  const added = items.map(keyOf).filter((key) => !known.has(key));

  return added.length === 0 ? seenOrder : [...seenOrder, ...added];
}

/**
 * Группа элемента по первому появлению: элемент остаётся в той группе, где его увидели впервые,
 * даже если по свежим данным он уже относится к другой. Новые элементы — в свою «естественную» группу.
 */
export function keepFirstSeenGroup<T, G extends string>(
  items: readonly T[],
  seenGroups: ReadonlyMap<string, G>,
  keyOf: (item: T) => string,
  naturalGroup: (item: T) => G
): Map<G, T[]> {
  const result = new Map<G, T[]>();

  for (const item of items) {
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
