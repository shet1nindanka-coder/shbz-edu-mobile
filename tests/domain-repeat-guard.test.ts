// Ported from the site (tests/repeat-guard.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { createRecentMemory, createRepeatGuard } from "@/domain/repeat-guard";

test("createRepeatGuard: повтор получает результат первого раза, в том числе пока тот ещё идёт", async () => {
  let runs = 0;
  const once = createRepeatGuard<{ ok: boolean; login: string }>(1000, (result) => result.ok);
  const create = async () => {
    runs += 1;

    return { ok: true, login: `ivanov${runs}` };
  };

  const [first, second] = await Promise.all([once("a", create), once("a", create)]);

  assert.deepEqual([first, second, await once("a", create)].map((result) => result.login), ["ivanov1", "ivanov1", "ivanov1"]);
  assert.equal((await once("b", create)).login, "ivanov2");
  assert.equal(runs, 2);
});

test("createRepeatGuard: отказ и сбой повторить можно", async () => {
  const answers: ({ ok: boolean } | Error)[] = [{ ok: false }, new Error("база не ответила"), { ok: true }];
  const once = createRepeatGuard<{ ok: boolean }>(1000, (result) => result.ok);
  const run = async () => {
    const answer = answers.shift()!;

    if (answer instanceof Error) {
      throw answer;
    }

    return answer;
  };

  assert.deepEqual(await once("a", run), { ok: false });
  await assert.rejects(once("a", run));
  assert.deepEqual(await once("a", run), { ok: true });
  assert.deepEqual(await once("a", run), { ok: true });
});

test("createRecentMemory: запись живёт своё время и не продлевается чтением", () => {
  let now = 0;
  const memory = createRecentMemory<string>(100, () => now);

  memory.set("a", "файл");
  now = 100;
  assert.equal(memory.get("a"), "файл");
  now = 101;
  assert.equal(memory.get("a"), null);
});
