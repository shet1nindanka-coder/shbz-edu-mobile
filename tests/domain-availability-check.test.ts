// Ported from the site (tests/availability-check.test.ts): only the cases of the ported pure part —
// `summarizeOutcomes` and `classifyAvailability` (93-sync-developer §6). The check-host parsing, node picking and
// the Telegram incident state are server-only and not ported.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  DOWN_RATIO,
  MIN_NODES_FOR_VERDICT,
  UP_RATIO,
  classifyAvailability,
  hasBrokenRegion,
  summarizeOutcomes,
  type AvailabilitySummary,
} from "@/domain/availability-check";

test("summarizeOutcomes: Россия отдельно от заграницы, среднее время — по успешным", () => {
  const summary = summarizeOutcomes([
    { node: "ru1", country: "ru", ok: true, timeMs: 100, error: null },
    { node: "de1", country: "de", ok: true, timeMs: 300, error: null },
    { node: "us1", country: "us", ok: false, timeMs: 3000, error: "Connection timed out" },
  ]);
  assert.deepEqual(summary, {
    okCount: 2,
    totalCount: 3,
    ruOk: 1,
    ruTotal: 1,
    abroadOk: 1,
    abroadTotal: 2,
    avgMs: 200,
    failures: [{ node: "us1", country: "us", error: "Connection timed out" }],
  });
});

test("summarizeOutcomes: без успешных узлов среднего нет; причина без текста — пустая строка", () => {
  const summary = summarizeOutcomes([
    { node: "ru1", country: "ru", ok: false, timeMs: null, error: null },
    { node: "ru2", country: "ru", ok: true, timeMs: null, error: null },
  ]);
  assert.equal(summary.avgMs, null);
  assert.deepEqual(summary.failures, [{ node: "ru1", country: "ru", error: "" }]);
  assert.deepEqual(summarizeOutcomes([]), {
    okCount: 0, totalCount: 0, ruOk: 0, ruTotal: 0, abroadOk: 0, abroadTotal: 0, avgMs: null, failures: [],
  });
});

function summary(ok: number, total: number, ru: [number, number] = [0, 0]): AvailabilitySummary {
  return {
    okCount: ok,
    totalCount: total,
    ruOk: ru[0],
    ruTotal: ru[1],
    abroadOk: ok - ru[0],
    abroadTotal: total - ru[1],
    avgMs: null,
    failures: [],
  };
}

test("classifyAvailability: доли узлов и отвалившийся регион", () => {
  assert.equal(classifyAvailability(summary(20, 20)), "UP");
  assert.equal(classifyAvailability(summary(18, 20)), "UP");
  assert.equal(classifyAvailability(summary(15, 20)), "DEGRADED");
  assert.equal(classifyAvailability(summary(9, 20)), "DOWN");
  // В сумме 17/20, но вся Россия (3 узла) не открывает — это «частично».
  assert.equal(classifyAvailability(summary(17, 20, [0, 3])), "DEGRADED");
  // Два российских узла — слишком мало, чтобы судить о регионе отдельно.
  assert.equal(classifyAvailability(summary(18, 20, [0, 2])), "UP");
  // Ответило меньше пяти узлов — проверка не удалась.
  assert.equal(classifyAvailability(summary(0, 4)), "UNKNOWN");
});

test("classifyAvailability: границы долей", () => {
  assert.deepEqual([MIN_NODES_FOR_VERDICT, UP_RATIO, DOWN_RATIO], [5, 0.85, 0.5]);
  // Ровно 85 % — «доступен», ровно половина — ещё «частично».
  assert.equal(classifyAvailability(summary(17, 20)), "UP");
  assert.equal(classifyAvailability(summary(10, 20)), "DEGRADED");
  // Заграница отвалилась целиком при живой России — тоже «частично».
  assert.equal(classifyAvailability({ ...summary(10, 20, [10, 10]), abroadOk: 0, abroadTotal: 10 }), "DEGRADED");
  assert.equal(classifyAvailability(summary(5, 5)), "UP");
});

test("hasBrokenRegion: Россия или заграница целиком — от трёх узлов и меньше половины", () => {
  const summary = (ru: [number, number], abroad: [number, number]): AvailabilitySummary => ({
    okCount: ru[0] + abroad[0],
    totalCount: ru[1] + abroad[1],
    ruOk: ru[0],
    ruTotal: ru[1],
    abroadOk: abroad[0],
    abroadTotal: abroad[1],
    avgMs: null,
    failures: [],
  });
  assert.equal(hasBrokenRegion(summary([3, 8], [7, 7])), true);
  assert.equal(hasBrokenRegion(summary([4, 8], [7, 7])), false);
  assert.equal(hasBrokenRegion(summary([5, 5], [1, 7])), true);
  // Two nodes say nothing about a region.
  assert.equal(hasBrokenRegion(summary([0, 2], [7, 7])), false);
});
