// Ported 1:1 from the site (lib/whiteboard-undo.ts) — only this header differs (docs/spec/101-sync-board.md §2.8).
/*
 * Отмена и повтор на доске — только на открытом листе. История одна на всю доску, а берётся из неё последнее своё действие
 * этого листа: общая отмена стирала штрих на листе, которого не видно (тестировщики, 01.01.2027).
 */

type OnPage = { page: number };

/** Последнее действие этого листа; из истории оно забирается. */
export function takeLastOnPage<T extends OnPage>(entries: T[], page: number): T | undefined {
  for (let index = entries.length - 1; index >= 0; index -= 1) {
    if (entries[index].page === page) {
      return entries.splice(index, 1)[0];
    }
  }

  return undefined;
}

export function countOnPage(entries: readonly OnPage[], page: number): number {
  return entries.filter((entry) => entry.page === page).length;
}

/** Новое действие на листе: вернуть отменённое на нём уже нельзя, на остальных листах — можно. */
export function dropPage<T extends OnPage>(entries: readonly T[], page: number): T[] {
  return entries.filter((entry) => entry.page !== page);
}
