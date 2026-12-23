// Ported from the site (tests/lesson-form-limits.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { MAX_PLAN_ITEMS } from "@/domain/lesson-plan";
import { parseFutureStartsAt } from "@/domain/lesson-starts-at";
import { planItemsOverLimit, planItemsRoom } from "@/domain/plan-items-limit";

const NOW = Date.parse("2026-12-18T12:00:00.000Z");

test("parseFutureStartsAt: пусто — required, мусор — invalid", () => {
  assert.deepEqual(parseFutureStartsAt(undefined, NOW), { ok: false, error: "required" });
  assert.deepEqual(parseFutureStartsAt("   ", NOW), { ok: false, error: "required" });
  assert.deepEqual(parseFutureStartsAt(42, NOW), { ok: false, error: "required" });
  assert.deepEqual(parseFutureStartsAt("завтра", NOW), { ok: false, error: "invalid" });
  // Дату с годом за пределами четырёх цифр база не сохранит.
  assert.deepEqual(parseFutureStartsAt("+275760-09-13T00:00:00.000Z", NOW), { ok: false, error: "invalid" });
});

test("parseFutureStartsAt: прошедшее и текущее время — past, будущее — ok", () => {
  assert.deepEqual(parseFutureStartsAt("2026-12-18T11:59:00.000Z", NOW), { ok: false, error: "past" });
  assert.deepEqual(parseFutureStartsAt("2026-12-18T12:00:00.000Z", NOW), { ok: false, error: "past" });
  assert.deepEqual(parseFutureStartsAt("2026-12-18T15:00:00+03:00", NOW), { ok: false, error: "past" });

  // Время с поясом пользователя: 16:00 по Москве — 13:00 UTC, на час позже «сейчас».
  const result = parseFutureStartsAt(" 2026-12-18T16:00:00+03:00 ", NOW);

  assert.equal(result.ok, true);
  assert.equal(result.ok ? result.startsAt.toISOString() : null, "2026-12-18T13:00:00.000Z");
});

test("parseFutureStartsAt: минута вперёд — уже можно", () => {
  const result = parseFutureStartsAt("2026-12-18T12:01:00.000Z", NOW);

  assert.equal(result.ok, true);
});

test("planItemsOverLimit: потолок отдельно для основной и дополнительной части", () => {
  assert.equal(MAX_PLAN_ITEMS, 40);
  assert.equal(planItemsOverLimit({ main: 40, extra: 40 }), null);
  assert.equal(planItemsOverLimit({ main: 41, extra: 0 }), "main");
  assert.equal(planItemsOverLimit({ main: 10, extra: 41 }), "extra");
  assert.equal(planItemsOverLimit({ main: 41, extra: 41 }), "main");
});

test("planItemsOverLimit: набор больше потолка можно сокращать и переставлять, но не наращивать", () => {
  const current = { main: 45, extra: 3 };

  assert.equal(planItemsOverLimit({ main: 44, extra: 3 }, current), null);
  assert.equal(planItemsOverLimit({ main: 45, extra: 3 }, current), null);
  assert.equal(planItemsOverLimit({ main: 46, extra: 3 }, current), "main");
  assert.equal(planItemsOverLimit({ main: 44, extra: 41 }, current), "extra");
});

test("planItemsRoom: место в каждой части и предел выбора — большее из двух", () => {
  assert.deepEqual(planItemsRoom(0, 0), { main: 40, extra: 40, pick: 40 });
  assert.deepEqual(planItemsRoom(38, 5), { main: 2, extra: 35, pick: 35 });
  assert.deepEqual(planItemsRoom(40, 40), { main: 0, extra: 0, pick: 0 });
  assert.deepEqual(planItemsRoom(45, 12), { main: 0, extra: 28, pick: 28 });
});
