// Ported from the site (tests/whiteboard-own-page.test.ts): the same cases; the storage of the app is asynchronous.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { OWN_PAGE_KEY, readOwnPage, saveOwnPage, type OwnPageStorage } from "@/domain/whiteboard-own-page";
import { countOnPage, dropPage, takeLastOnPage } from "@/domain/whiteboard-undo";
import { createBoardOwnSheet } from "@/services/board-outbox/own-sheet";

function memoryStorage(): OwnPageStorage {
  const values = new Map<string, string>();

  return {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => void values.set(key, value),
    removeItem: async (key) => void values.delete(key)
  };
}

const polina = { lessonId: "lesson-1", userId: "polina" };

test("свой лист: после перезапуска доска открывается на нём", async () => {
  const storage = memoryStorage();
  await saveOwnPage(polina, 2, storage);

  assert.equal(OWN_PAGE_KEY, "shbz-board-page");
  assert.equal(await readOwnPage(polina, storage), 2);
  // Пошёл за учителем — своего листа больше нет.
  await saveOwnPage(polina, null, storage);
  assert.equal(await readOwnPage(polina, storage), null);
});

test("свой лист: чужая запись, другое занятие и несуществующий лист не в счёт", async () => {
  const storage = memoryStorage();
  await saveOwnPage(polina, 4, storage);

  assert.equal(await readOwnPage({ ...polina, userId: "artem" }, storage), null);
  assert.equal(await readOwnPage({ ...polina, lessonId: "lesson-2" }, storage), null);

  await storage.setItem(OWN_PAGE_KEY, "не JSON");
  assert.equal(await readOwnPage(polina, storage), null);
  await storage.setItem(OWN_PAGE_KEY, JSON.stringify({ ...polina, page: 60 }));
  assert.equal(await readOwnPage(polina, storage), null);
  await storage.setItem(OWN_PAGE_KEY, JSON.stringify({ ...polina, page: "1" }));
  assert.equal(await readOwnPage(polina, storage), null);
});

test("свой лист: закрытое хранилище доску не роняет", async () => {
  const closed = async () => {
    throw new Error("the storage is closed");
  };
  const storage: OwnPageStorage = { getItem: closed, setItem: closed, removeItem: closed };

  await saveOwnPage(polina, 1, storage);
  await saveOwnPage(polina, null, storage);
  assert.equal(await readOwnPage(polina, storage), null);
});

test("отмена берёт последнее действие открытого листа, а не последнее вообще", () => {
  const history = [
    { id: "a", page: 0 },
    { id: "b", page: 2 },
    { id: "c", page: 0 },
    { id: "d", page: 2 }
  ];

  assert.equal(takeLastOnPage(history, 0)?.id, "c");
  assert.equal(takeLastOnPage(history, 0)?.id, "a");
  assert.equal(takeLastOnPage(history, 0), undefined);
  assert.deepEqual(history.map((entry) => entry.id), ["b", "d"]);
  assert.equal(countOnPage(history, 2), 2);
  // Новое действие на листе стирает «Вернуть» только у него.
  assert.deepEqual(dropPage([{ page: 0 }, { page: 2 }, { page: 0 }], 0), [{ page: 2 }]);
});

// [MOBILE] The storage of the app answers later: `services/board-outbox/own-sheet`.
test("свой лист: записи идут по очереди, выход из аккаунта стирает последнюю", async () => {
  const values = new Map<string, string>();
  const later = () => new Promise<void>((resolve) => setTimeout(resolve, Math.round(3 * values.size)));
  const own = createBoardOwnSheet({
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      await later();
      values.set(key, value);
    },
    removeItem: async (key) => void values.delete(key)
  });
  own.save(polina, 1);
  own.save(polina, 3);
  assert.equal(await own.read(polina), 3);
  own.save(polina, null);
  assert.equal(await own.read(polina), null);
  own.save(polina, 2);
  await own.forget();
  assert.equal(values.size, 0);
  assert.equal(await own.read(polina), null);
});
