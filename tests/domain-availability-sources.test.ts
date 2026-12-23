// Ported from the site (tests/availability-sources.test.ts) — only the imports differ; the two cases of the Globalping client
// are not ported (98 §12).
import test from "node:test";
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import type { AvailabilityStatusValue } from "@/domain/availability-check";
import {
  combineSources,
  failedSource,
  GLOBALPING_REQUESTED,
  parseStoredSources,
  sourceResult,
  sourcesLine,
  toStoredSources,
  type AvailabilitySourceName
} from "@/domain/availability-sources";

/** Источник с `ok` открывшими узлами из `total`; первые `ru` узлов — российские. */
function source(name: AvailabilitySourceName, ok: number, total: number, ru = 0) {
  const outcomes = Array.from({ length: total }, (_, index) => ({
    node: `${name}-${index}`,
    country: index < ru ? "ru" : "de",
    ok: index < ok,
    timeMs: 100,
    error: index < ok ? null : "Connection timed out"
  }));
  return sourceResult(name, outcomes, { total, ru }, `https://example.com/${name}`);
}

/** Источник по регионам: [открыли, всего] в России и за границей. */
function regional(name: AvailabilitySourceName, ru: [number, number], abroad: [number, number], requested = { total: 15, ru: 8 }) {
  const nodes = (country: string, [ok, total]: [number, number]) =>
    Array.from({ length: total }, (_, index) => ({ node: `${country}${index}`, country, ok: index < ok, timeMs: 100, error: index < ok ? null : "x" }));
  return sourceResult(name, [...nodes("ru", ru), ...nodes("de", abroad)], requested, `https://example.com/${name}`);
}

test("23.12.2026: check-host молчит всеми узлами, Globalping открывает — сайт доступен", () => {
  // [MOBILE] A silent node gives no outcome (the site's `nodeOutcomes`, a client that is not ported).
  const silent = sourceResult("check-host", [], { total: 20, ru: 5 }, null);
  assert.equal(silent.status, "UNKNOWN");
  assert.equal(silent.error, "узлы не вернули результатов");

  const combined = combineSources([silent, source("globalping", 15, 15, 8)]);
  assert.equal(combined.status, "UP");
  assert.equal(combined.summary?.okCount, 15);
  assert.equal(combined.summary?.totalCount, 15);
  assert.equal(combined.reportUrl, "https://example.com/globalping");
  assert.equal(combined.error, null);
});

test("combineSources: согласны, разошлись сильно, разошлись на пару узлов", () => {
  const cases: [number, number, AvailabilityStatusValue][] = [
    // check-host из 20, Globalping из 15 → общий вывод
    [20, 15, "UP"],
    [2, 1, "DOWN"],
    [0, 15, "DEGRADED"],
    [20, 0, "DEGRADED"],
    [0, 10, "DEGRADED"],
    [15, 12, "DEGRADED"],
    [20, 12, "UP"]
  ];

  for (const [checkHost, globalping, status] of cases) {
    const combined = combineSources([source("check-host", checkHost, 20), source("globalping", globalping, 15)]);
    assert.equal(combined.status, status, `${checkHost}/20 и ${globalping}/15`);
    assert.equal(combined.summary?.okCount, checkHost + globalping);
    assert.equal(combined.summary?.totalCount, 35);
  }

  // Отчёт — того источника, который увидел сбой.
  assert.equal(
    combineSources([source("check-host", 20, 20), source("globalping", 0, 15)]).reportUrl,
    "https://example.com/globalping"
  );
});

test("дома в России не открывается, дата-центры видят — «частично», а не «доступен»", () => {
  // Globalping: 5 домашних — нет, 3 дата-центра — да, заграница — да; check-host — всё открыл.
  const combined = combineSources([
    regional("check-host", [5, 5], [15, 15], { total: 20, ru: 5 }),
    regional("globalping", [3, 8], [7, 7])
  ]);
  assert.equal(combined.status, "DEGRADED");
});

test("горстка ответов не перевешивает отказ у второго источника", () => {
  const few = regional("check-host", [3, 3], [2, 2], { total: 20, ru: 5 });
  assert.equal(few.status, "UNKNOWN");
  assert.equal(few.error, "ответило мало узлов: 5 из 20");
  assert.equal(combineSources([few, source("globalping", 0, 15, 8)]).status, "DOWN");

  const noRussia = regional("check-host", [0, 0], [15, 15], { total: 20, ru: 5 });
  assert.equal(noRussia.status, "UNKNOWN");
  assert.equal(noRussia.error, "ответило мало российских узлов: 0 из 5");
  // Вся Россия не открывает, и второй источник о России промолчал — для учеников сайт недоступен.
  assert.equal(combineSources([noRussia, regional("globalping", [0, 8], [7, 7])]).status, "DOWN");
});

test("combineSources: ответил один — судим по нему; ни один — «неизвестно» с причинами обоих", () => {
  assert.equal(combineSources([failedSource("check-host", "HTTP 502"), source("globalping", 1, 15)]).status, "DOWN");
  assert.deepEqual(combineSources([failedSource("check-host", "HTTP 502"), regional("globalping", [3, 3], [1, 1])]), {
    status: "UNKNOWN",
    summary: null,
    reportUrl: null,
    error: "check-host: HTTP 502; Globalping: ответило мало узлов: 4 из 15"
  });
});

test("источники в базе: туда и обратно, мусор отбрасывается", () => {
  const stored = toStoredSources([source("check-host", 19, 20), failedSource("globalping", "HTTP 429")]);
  assert.deepEqual(parseStoredSources(JSON.parse(JSON.stringify(stored))), stored);
  assert.equal(sourcesLine(stored), "check-host: 19 из 20 · Globalping: нет ответа (HTTP 429)");
  assert.deepEqual(parseStoredSources(null), []);
  assert.deepEqual(parseStoredSources([{ source: "other", status: "UP" }, { source: "globalping", status: "?" }, 1]), []);
});

test("GLOBALPING_REQUESTED: 15 проверок за раз, 8 из них — из России", () => {
  assert.deepEqual(GLOBALPING_REQUESTED, { total: 15, ru: 8 });
});
