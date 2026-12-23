// Reading the lesson board again until it works (95-sync-whiteboard C7): the site's `tests/whiteboard-sync.test.ts`,
// verbatim (only `settle` is typed for this project).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { createSnapshotLoader, snapshotRetryDelay, type SnapshotOutcome } from "../src/domain/whiteboard-sync";

const settle = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

function setup(answers: (SnapshotOutcome | Error)[]) {
  const log = { loads: 0, failing: [] as boolean[], timers: [] as { run: () => void; ms: number; cleared: boolean }[] };
  let release: (() => void) | null = null;
  const hold = { on: false };
  const loader = createSnapshotLoader({
    load: async () => {
      log.loads += 1;
      const answer = answers.shift() ?? "ok";

      if (hold.on) {
        await new Promise<void>((resolve) => (release = resolve));
      }

      if (answer instanceof Error) {
        throw answer;
      }

      return answer;
    },
    onFailing: (failing) => log.failing.push(failing),
    setTimer: (run, ms) => log.timers[log.timers.push({ run, ms, cleared: false }) - 1],
    clearTimer: (timer) => {
      if (timer) (timer as { cleared: boolean }).cleared = true;
    }
  });

  return { loader, log, hold, release: () => release?.() };
}

test("снимок пришёл с ошибкой или не разобрался — говорим об этом и повторяем, пока не получится", async () => {
  const { loader, log } = setup(["retry", new Error("не JSON"), "ok"]);

  loader.request();
  await settle();
  assert.deepEqual(log.failing, [true]);

  log.timers[0].run();
  await settle();
  log.timers[1].run();
  await settle();

  assert.equal(log.loads, 3);
  assert.deepEqual(log.failing, [true, true, false]);
  assert.equal(log.timers.length, 2);
});

test("поток переподключился — снимок берём сразу, отложенный повтор снимается", async () => {
  const { loader, log } = setup(["retry", "ok"]);

  loader.request();
  await settle();
  loader.request();
  await settle();

  assert.equal(log.loads, 2);
  assert.equal(log.timers[0].cleared, true);
  assert.deepEqual(log.failing, [true, false]);
});

test("просьбы во время запроса сливаются в один повтор после него: два снимка сразу не идут", async () => {
  const { loader, log, hold, release } = setup(["ok", "ok"]);

  hold.on = true;
  loader.request();
  loader.request();
  loader.request();
  await settle();
  assert.equal(log.loads, 1);

  hold.on = false;
  release();
  await settle();
  assert.equal(log.loads, 2);
});

test("доска закрылась или страницу сменили — больше не просим", async () => {
  const closed = setup(["stop"]);
  closed.loader.request();
  await settle();
  assert.equal(closed.log.timers.length, 0);

  const left = setup(["retry"]);
  left.loader.request();
  left.loader.dispose();
  await settle();
  left.loader.request();
  await settle();
  assert.equal(left.log.loads, 1);
  assert.equal(left.log.timers.length, 0);
});

test("пауза растёт до 15 секунд и у каждого своя", () => {
  assert.equal(snapshotRetryDelay(1, () => 0.5), 1_500);
  assert.equal(snapshotRetryDelay(3, () => 0.5), 6_000);
  assert.equal(snapshotRetryDelay(9, () => 0.5), 15_000);
  assert.notEqual(snapshotRetryDelay(1, () => 0), snapshotRetryDelay(1, () => 1));
});
