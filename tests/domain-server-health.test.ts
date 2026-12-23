// Ported from the site (tests/server-health.test.ts): only the cases of the ported pure part — incidents (gaps,
// restart / reboot tolerance, availability series), `bucketSeries` and `bucketAvailability` (93-sync-developer §6).
// `parseMeminfo` and `healthProblems` are server-only and not ported.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  HEALTH_GAP_MS,
  HEALTH_SAMPLE_INTERVAL_MS,
  availabilityIncidents,
  bucketAvailability,
  bucketSeries,
  buildServerIncidents,
  healthSampleIncidents,
  type ServerHealthValues,
  type TimedAvailabilityCheck,
  type TimedHealthSample,
} from "@/domain/server-health";

const HEALTHY: ServerHealthValues = {
  cpuCount: 2,
  load1: 0.2,
  load5: 0.1,
  memTotalMb: 3914,
  memAvailableMb: 2257,
  swapTotalMb: 2048,
  swapUsedMb: 1,
  diskTotalGb: 39,
  diskUsedPct: 38,
  processRssMb: 420,
  heapUsedMb: 180,
  eventLoopP99Ms: 20,
  eventLoopMaxMs: 40,
  dbLatencyMs: 2,
  processUptimeSec: 1000,
  systemUptimeSec: 100_000,
};

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 8, 12, 0) + minutes * 60_000);

function sample(minutes: number, processUptimeSec: number, systemUptimeSec = 100_000 + minutes * 60): TimedHealthSample {
  return { ...HEALTHY, createdAt: at(minutes), processUptimeSec, systemUptimeSec };
}

test("константы снимков: раз в 5 минут, пропуск — дольше 15", () => {
  assert.equal(HEALTH_SAMPLE_INTERVAL_MS, 5 * 60_000);
  assert.equal(HEALTH_GAP_MS, 15 * 60_000);
});

test("healthSampleIncidents: пропуск — простой, перезапуск процесса, перезагрузка ВМ", () => {
  const samples = [
    sample(0, 1000),
    sample(5, 1300),
    // Выкатка: процесс перезапустили за 30 с до снимка.
    sample(10, 30),
    sample(15, 330),
    // Перезапуск сразу после прошлого снимка — аптайм почти полный интервал.
    sample(20, 270),
    // Процесс не писал 40 минут.
    sample(60, 120),
    // ВМ перезагрузили (аптайм системы маленький) — это перезагрузка, а не перезапуск.
    sample(65, 100, 150),
  ];

  assert.deepEqual(healthSampleIncidents(samples), [
    { kind: "restart", from: new Date(at(10).getTime() - 30_000), to: null },
    { kind: "restart", from: new Date(at(20).getTime() - 270_000), to: null },
    { kind: "gap", from: at(20), to: at(60) },
    { kind: "reboot", from: new Date(at(65).getTime() - 150_000), to: null },
  ]);
});

test("healthSampleIncidents: допуск в минуту и порядок снимков не важен", () => {
  // Аптайм вырос на 4 минуты 30 секунд за 5 минут — в пределах допуска, не перезапуск.
  assert.deepEqual(healthSampleIncidents([sample(5, 1270), sample(0, 1000)]), []);
  // Ровно 15 минут без снимков — ещё не пропуск.
  assert.deepEqual(healthSampleIncidents([sample(0, 1000), sample(15, 1900)]), []);
  assert.deepEqual(healthSampleIncidents([sample(0, 1000)]), []);
});

function check(minutes: number, status: TimedAvailabilityCheck["status"], ok = status === "UP" ? 20 : 4): TimedAvailabilityCheck {
  return { createdAt: at(minutes), status, okCount: ok, totalCount: 20, ruOk: 1, ruTotal: 4, abroadOk: ok - 1, abroadTotal: 16 };
}

test("availabilityIncidents: серия плохих проверок — один инцидент с худшей долей; UNKNOWN не рвёт серию", () => {
  const incidents = availabilityIncidents([
    check(0, "UP"),
    check(10, "DEGRADED", 14),
    check(20, "UNKNOWN", 0),
    check(30, "DOWN", 2),
    check(40, "DEGRADED", 12),
    check(50, "UP"),
    check(60, "DEGRADED", 15),
  ]);

  assert.equal(incidents.length, 2);
  assert.deepEqual(incidents[0], {
    kind: "unreachable",
    from: at(10),
    to: at(50),
    okCount: 2,
    totalCount: 20,
    ruOk: 1,
    ruTotal: 4,
    abroadOk: 1,
    abroadTotal: 16,
  });
  assert.equal(incidents[1]!.kind, "degraded");
  assert.equal(incidents[1]!.to, null);
});

test("buildServerIncidents: всё вместе, свежие сверху", () => {
  const incidents = buildServerIncidents([sample(0, 1000), sample(60, 100)], [check(0, "UP"), check(30, "DOWN"), check(70, "UP")]);
  assert.deepEqual(
    incidents.map((incident) => [incident.kind, incident.from.toISOString()]),
    [
      ["unreachable", at(30).toISOString()],
      ["gap", at(0).toISOString()],
    ],
  );
});

test("bucketSeries: худшее в корзине, пустая корзина — разрыв", () => {
  const points = [
    { at: 0, value: 1 },
    { at: 10, value: 5 },
    { at: 25, value: 2 },
    { at: 35, value: null },
    { at: 99, value: 7 },
    { at: 100, value: 100 },
  ];
  assert.deepEqual(bucketSeries(points, 0, 100, 4), [
    { at: 0, value: 5 },
    { at: 25, value: 2 },
    { at: 50, value: null },
    { at: 75, value: 7 },
  ]);
  assert.deepEqual(bucketSeries(points, 0, 100, 2, "avg"), [
    { at: 0, value: 8 / 3 },
    { at: 50, value: 7 },
  ]);
  assert.equal(bucketSeries(points, 0, 100, 1, "min")[0]!.value, 1);
});

test("bucketAvailability: худшая проверка интервала, пустой интервал — без данных", () => {
  const from = at(0).getTime();
  const slots = bucketAvailability(
    [check(1, "UP"), check(5, "DOWN", 3), check(7, "UNKNOWN", 0), check(12, "UNKNOWN", 0), check(25, "DEGRADED", 15)],
    from,
    from + 30 * 60_000,
    3,
  );
  assert.deepEqual(
    slots.map((slot) => [slot.status, slot.okCount]),
    [
      ["DOWN", 3],
      ["UNKNOWN", 0],
      ["DEGRADED", 15],
    ],
  );
  assert.equal(bucketAvailability([], from, from + 60_000, 2)[1]!.status, null);
});
