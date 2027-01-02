// What was drawn on a whiteboard without the connection, on the disk of the phone (src/services/board-outbox/board-disk.ts; Мария, round 10: the pill
// promised «Отправим, когда появится связь», and a closed app lost the line).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { test } from "node:test";

import { BOARD_DISK_STORAGE_KEY, createBoardDisk, type BoardOp } from "@/services/board-outbox/board-disk";

const PLACE = "ilya les";
const line = (id: string, points = 2): BoardOp => ({
  type: "create",
  items: [{ id, page: 0, kind: "STROKE", data: { points: Array.from({ length: points * 2 }, () => 1), color: "#000000", width: 4 } as never }],
});
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A storage that outlives the app; `writes` — every change of it. */
function phone() {
  const rows = new Map<string, string>();
  const writes: string[] = [];
  return {
    rows,
    writes,
    storage: {
      getItem: async (key: string) => rows.get(key) ?? null,
      setItem: async (key: string, value: string) => {
        writes.push(value);
        rows.set(key, value);
      },
      removeItem: async (key: string) => {
        writes.push("");
        rows.delete(key);
      },
    },
  };
}
const ids = (ops: BoardOp[]) => ops.flatMap((op) => (op.type === "create" ? op.items.map(({ id }) => id) : [op.type]));

test("the lines are there for the next start of the app, in their order, each board its own", async () => {
  const { storage } = phone();
  const disk = createBoardDisk({ storage, pauseMs: 5 });
  disk.save(PLACE, [line("a"), { type: "update", id: "a", data: { points: [] } as never }, { type: "remove", ids: ["b"] }]);
  disk.save("ilya other", [line("c")]);
  await wait(20);
  const next = createBoardDisk({ storage });
  assert.deepEqual(ids(await next.read(PLACE)), ["a", "update", "remove"]);
  assert.deepEqual(ids(await next.read("ilya other")), ["c"]);
  assert.deepEqual(await next.read("polina les"), []);
});

test("the first line is written at once, the next ones together after the pause", async () => {
  const { storage, writes } = phone();
  const disk = createBoardDisk({ storage, pauseMs: 30 });
  disk.save(PLACE, [line("a")]);
  await wait(5);
  assert.equal(writes.length, 1);
  for (const more of ["b", "c", "d"]) disk.save(PLACE, [line("a"), line(more)]);
  // What is not written yet is known all the same.
  assert.deepEqual(ids(await disk.read(PLACE)), ["a", "d"]);
  assert.equal(writes.length, 1);
  await wait(50);
  assert.equal(writes.length, 2);
  assert.deepEqual(ids(await createBoardDisk({ storage }).read(PLACE)), ["a", "d"]);
});

test("sent, forgotten, signed out: nothing is left on the disk", async () => {
  const { storage, rows } = phone();
  const disk = createBoardDisk({ storage, pauseMs: 2 });
  disk.save(PLACE, [line("a")]);
  await wait(10);
  disk.save(PLACE, []);
  await wait(10);
  assert.equal(rows.size, 0);
  disk.save(PLACE, [line("a")]);
  await wait(10);
  disk.forget(PLACE);
  await wait(10);
  assert.equal(rows.size, 0);
  disk.save(PLACE, [line("a")]);
  disk.save("ilya other", [line("b")]);
  await disk.forgetAll();
  assert.equal(rows.size, 0);
  await wait(10);
  assert.equal(rows.size, 0, "nor is it written after that");
  assert.deepEqual(await disk.read(PLACE), []);
});

test("a day later, and of a broken value, there is nothing", async () => {
  const { storage, rows } = phone();
  let now = 1_000;
  const disk = createBoardDisk({ storage, now: () => now, pauseMs: 2 });
  disk.save(PLACE, [line("a")]);
  await wait(10);
  now += 24 * 60 * 60_000;
  assert.equal((await createBoardDisk({ storage, now: () => now }).read(PLACE)).length, 1);
  now += 1;
  assert.deepEqual(await createBoardDisk({ storage, now: () => now }).read(PLACE), []);
  for (const broken of ["{", "[]", "null", JSON.stringify({ [PLACE]: { at: now, ops: [{ type: "create", items: [{}] }] } }), JSON.stringify({ [PLACE]: { at: "now", ops: [] } })]) {
    rows.set(BOARD_DISK_STORAGE_KEY, broken);
    assert.deepEqual(await createBoardDisk({ storage, now: () => now }).read(PLACE), [], broken);
  }
});

test("a board that has grown too long keeps its beginning; the lock and the sheet of the class are not kept", async () => {
  const { storage, rows } = phone();
  const disk = createBoardDisk({ storage, pauseMs: 2 });
  disk.save(PLACE, [{ type: "state", studentsLocked: true }, { type: "state", teacherPage: 1 }, ...["a", "b", "c", "d"].map((id) => line(id, 20_000))]);
  await wait(20);
  const kept = await createBoardDisk({ storage }).read(PLACE);
  assert.deepEqual(ids(kept), ["a", "b", "c"]);
  assert.ok((rows.get(BOARD_DISK_STORAGE_KEY)?.length ?? 0) < 257 * 1024);
});

test("the page an older app has added is dropped alone: the lines beside it are still sent", async () => {
  const { storage, rows } = phone();
  const old = [{ type: "state", pageCount: 3 }, line("a", 10), line("b", 10)];
  rows.set(BOARD_DISK_STORAGE_KEY, JSON.stringify({ [PLACE]: { at: Date.now(), ops: old } }));
  assert.deepEqual(ids(await createBoardDisk({ storage }).read(PLACE)), ["a", "b"]);
  rows.set(BOARD_DISK_STORAGE_KEY, JSON.stringify({ [PLACE]: { at: Date.now(), ops: old.slice(0, 1) } }));
  assert.deepEqual(await createBoardDisk({ storage }).read(PLACE), []);
});

test("a storage that fails takes nothing down with it", async () => {
  const failing = { getItem: () => Promise.reject(new Error("io")), setItem: () => Promise.reject(new Error("full")), removeItem: () => Promise.reject(new Error("io")) };
  const disk = createBoardDisk({ storage: failing, pauseMs: 2 });
  disk.save(PLACE, [line("a")]);
  await wait(10);
  assert.deepEqual(ids(await disk.read(PLACE)), ["a"], "of this run it is still known");
  await disk.forgetAll();
  assert.deepEqual(await createBoardDisk({ storage: failing }).read(PLACE), []);
});
