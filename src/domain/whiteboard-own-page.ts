// Ported from the site (lib/whiteboard-own-page.ts): the key, the record and the checks are 1:1. [MOBILE] The storage of the app is asynchronous and is
// given by the caller (`AsyncStorage`, or `localStorage` on the web): the domain imports nothing of the device. A sign-out erases the record
// (docs/spec/101-sync-contract.md §9). Writes are awaited one after the other by the caller: «sheet 4», then «none», must not end as «sheet 4».
/*
 * Свой лист ученика: тот, который он выбрал сам или на котором начал писать. Учитель, листая, с него не уводит, и после
 * перезагрузки или возврата с «Занятия» доска открывается на нём же. Помним одну доску — последнюю.
 */

import { WHITEBOARD_PAGE_CEILING } from "./whiteboard";

export const OWN_PAGE_KEY = "shbz-board-page";

type Owner = { lessonId: string; userId: string };
export type OwnPageStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

/** Есть ли уже такой лист, решает доска: сохранённый ответ `getBoard` про новые листы ещё не знает. */
export async function readOwnPage({ lessonId, userId }: Owner, storage: OwnPageStorage): Promise<number | null> {
  try {
    const saved = JSON.parse((await storage.getItem(OWN_PAGE_KEY)) ?? "null") as { lessonId?: unknown; userId?: unknown; page?: unknown } | null;
    const page = saved?.lessonId === lessonId && saved.userId === userId ? saved.page : null;

    return typeof page === "number" && Number.isInteger(page) && page >= 0 && page < WHITEBOARD_PAGE_CEILING ? page : null;
  } catch {
    // Нет доступа к хранилищу или чужая запись — доска откроется на листе учителя.
    return null;
  }
}

/** page null — ученик снова идёт за учителем, своего листа нет. */
export async function saveOwnPage({ lessonId, userId }: Owner, page: number | null, storage: OwnPageStorage): Promise<void> {
  try {
    if (page === null) {
      await storage.removeItem(OWN_PAGE_KEY);
    } else {
      await storage.setItem(OWN_PAGE_KEY, JSON.stringify({ lessonId, userId, page }));
    }
  } catch {
    // Хранилище закрыто — не запоминаем.
  }
}
