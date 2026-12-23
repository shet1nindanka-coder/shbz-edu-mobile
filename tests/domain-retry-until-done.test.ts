// Ported from the site (tests/retry-until-done.test.ts): the same cases against the ported module, and the [MOBILE] answer
// `{ waitMs }` (the server named a wait).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { retryUntilDone } from "@/domain/retry-until-done";

const settle = () => new Promise<void>((resolve) => setImmediate(() => resolve()));

function setup(answers: (boolean | { waitMs: number } | Error)[]) {
  const log = { attempts: 0, timers: [] as { run: () => void; ms: number }[] };
  const task = retryUntilDone(
    async () => {
      log.attempts += 1;
      const answer = answers.shift() ?? true;

      if (answer instanceof Error) {
        throw answer;
      }

      return answer;
    },
    { setTimer: (run, ms) => log.timers.push({ run, ms }), clearTimer: () => undefined }
  );

  return { task, log };
}

test("дошло с первого раза — больше не отправляем, даже когда сеть вернулась ещё раз", async () => {
  const { task, log } = setup([true]);
  await settle();
  task.retryNow();
  await settle();

  assert.deepEqual([log.attempts, log.timers.length], [1, 0]);
});

test("не дошло — повторы с растущей паузой до успеха", async () => {
  const { log } = setup([new Error("нет сети"), false, true]);
  await settle();
  log.timers[0].run();
  await settle();
  assert.ok(log.timers[1].ms > log.timers[0].ms);
  log.timers[1].run();
  await settle();

  assert.deepEqual([log.attempts, log.timers.length], [3, 2]);
});

test("сеть вернулась — повтор сразу, не дожидаясь паузы", async () => {
  const { task, log } = setup([false, true]);
  await settle();
  task.retryNow();
  await settle();

  assert.equal(log.attempts, 2);
});

test("ушли со страницы — повторов больше нет", async () => {
  const { task, log } = setup([false]);
  await settle();
  task.stop();
  log.timers[0].run();
  await settle();

  assert.equal(log.attempts, 1);
});

test("[MOBILE] the server named a wait: the next pause is not shorter, and the usual one stays when it is longer", async () => {
  const { log } = setup([{ waitMs: 45_000 }, { waitMs: 1_000 }, new Error("нет сети"), true]);
  await settle();
  log.timers[0].run();
  await settle();
  log.timers[1].run();
  await settle();

  assert.deepEqual(log.timers.map((timer) => timer.ms), [45_000, 10_000, 30_000]);

  log.timers[2].run();
  await settle();
  assert.deepEqual([log.attempts, log.timers.length], [4, 3]);
});

test("паузы: 3, 10, 30 секунд, дальше — раз в минуту", async () => {
  const { log } = setup([false, false, false, false, false, true]);
  await settle();

  for (let index = 0; index < 5; index += 1) {
    log.timers[index].run();
    await settle();
  }

  assert.deepEqual(log.timers.map((timer) => timer.ms), [3_000, 10_000, 30_000, 60_000, 60_000]);
  assert.equal(log.attempts, 6);
});
