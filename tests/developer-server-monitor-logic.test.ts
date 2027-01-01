// Pure decisions of the «Сервер» block of the developer panel's status tab
// (src/screens/developer/panel/server-monitor-logic.ts; 93-sync-developer C2, §3.5.2; 94 R24): states and
// their attention tones, numbers and durations, the metric tiles, the sparkline geometry, the availability
// strip and the incident rows — in the site's words, dates in the device zone.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import type { ServerMonitorView } from "@/api/types";
import { SCHOOL_ZONE, fixedOffsetZone } from "@/domain/time-zone";
import { getDictionary } from "@/i18n/get-dictionary";
import { getMobileDictionary } from "@/i18n/mobile";
import { createTestMock } from "@/mock/testing";
import {
  aiStateOf,
  availabilityCaption,
  availabilityStatusOf,
  availabilityTone,
  bucketStart,
  failedNodesText,
  formatDecimal,
  formatDuration,
  incidentRows,
  incidentStatus,
  lastPoint,
  metricCeiling,
  metricTiles,
  metricsNeedAttention,
  metricValueText,
  sampledAtText,
  sourceLines,
  sparkAria,
  sparkLastPoint,
  sparkPath,
  stripAria,
  stripAxis,
  stripCountsText,
  stripSlotRows,
  telegramCaption,
  telegramStateOf,
  telegramTone,
  videoNowText,
  videoStateOf,
  visibleMetrics,
} from "@/screens/developer/panel/server-monitor-logic";

const ru = getDictionary("ru").planner.devPanel.status.server;
const en = getDictionary("en").planner.devPanel.status.server;
const mru = getMobileDictionary("ru").developer.server;
const days = getDictionary("ru").planner.common.days;
const MOSCOW = SCHOOL_ZONE;
const UTC = fixedOffsetZone(0);
const NOW = "2026-12-21T11:15:00.000Z"; // 14:15 in Moscow
const now = Date.parse(NOW);

type Latest = NonNullable<ServerMonitorView["latest"]>;
type Check = NonNullable<ServerMonitorView["availability"]["latest"]>;
type Telegram = ServerMonitorView["telegram"];

const latest = (patch: Partial<Latest> = {}): Latest => ({
  at: "2026-12-21T11:10:00.000Z",
  hostname: "shbz-mock",
  cpuCount: 2,
  load1: 0.3,
  load5: 0.5,
  memTotalMb: 4096,
  memAvailableMb: 1024,
  swapTotalMb: 0,
  swapUsedMb: 0,
  diskTotalGb: 39.6,
  diskUsedPct: 41.4,
  processRssMb: 312.4,
  heapUsedMb: 120,
  eventLoopP99Ms: 21.6,
  eventLoopMaxMs: 40,
  dbLatencyMs: 3.14,
  processUptimeSec: 3 * 3600 + 5 * 60,
  systemUptimeSec: 86400,
  ...patch,
});

const check = (patch: Partial<Check> = {}): Check => ({
  at: "2026-12-21T11:05:00.000Z",
  status: "UP",
  okCount: 20,
  totalCount: 20,
  ruOk: 10,
  ruTotal: 10,
  abroadOk: 10,
  abroadTotal: 10,
  avgMs: 180,
  error: null,
  reportUrl: null,
  failures: [],
  sources: [],
  ...patch,
});

const telegram = (patch: Partial<Telegram> = {}): Telegram => ({
  configured: true,
  routes: ["direct"],
  lastSuccess: null,
  lastFailure: null,
  ...patch,
});

test("states: off without the monitor, none before the first check, else the verdict; only DOWN and DEGRADED colour", () => {
  assert.equal(availabilityStatusOf({ enabled: false, latest: check() }), "off");
  assert.equal(availabilityStatusOf({ enabled: true, latest: null }), "none");
  assert.equal(availabilityStatusOf({ enabled: true, latest: check({ status: "DEGRADED" }) }), "DEGRADED");
  assert.equal(availabilityTone("DOWN"), "red");
  assert.equal(availabilityTone("DEGRADED"), "yellow");
  for (const quiet of ["UP", "UNKNOWN", "none", "off"] as const) assert.equal(availabilityTone(quiet), null);
});

test("telegramStateOf: failing while the last failure is newer than the last success", () => {
  assert.equal(telegramStateOf(telegram({ configured: false })), "off");
  assert.equal(telegramStateOf(telegram()), "unknown");
  const ok = { at: "2026-12-21T10:00:00.000Z", route: "direct" as const };
  const fail = { at: "2026-12-21T10:30:00.000Z", error: "ETIMEDOUT" };
  assert.equal(telegramStateOf(telegram({ lastSuccess: ok })), "ok");
  assert.equal(telegramStateOf(telegram({ lastFailure: fail })), "failing");
  assert.equal(telegramStateOf(telegram({ lastSuccess: ok, lastFailure: fail })), "failing");
  assert.equal(telegramStateOf(telegram({ lastSuccess: { ...ok, at: "2026-12-21T11:00:00.000Z" }, lastFailure: fail })), "ok");
  assert.equal(telegramTone("failing"), "red");
  assert.equal(telegramTone("ok"), null);
  assert.equal(telegramTone("unknown"), null);
});

test("formatDecimal: the site's ru-RU / en-GB number with a no-break space or a comma", () => {
  assert.equal(formatDecimal(3.14, 1, "ru"), "3,1");
  assert.equal(formatDecimal(3.14, 1, "en"), "3.1");
  assert.equal(formatDecimal(1234.4, 0, "ru"), "1\u00a0234");
  assert.equal(formatDecimal(1234.4, 0, "en"), "1,234");
  assert.equal(formatDecimal(2.96, 1, "ru"), "3,0");
  assert.equal(formatDecimal(0, 0, "ru"), "0");
});

test("video server: not configured, working with the calls of now, not answering (95-sync-developer C8)", () => {
  const working = { ok: true, latencyMs: 41, calls: 2, people: 5 };
  const down = { ok: false, latencyMs: null, calls: 0, people: 0 };
  assert.deepEqual([videoStateOf(null), videoStateOf(working), videoStateOf(down)], ["off", "ok", "failing"]);
  assert.deepEqual([ru.videoStates.off, ru.videoStates.ok, ru.videoStates.failing], ["Не настроены", "Работают", "Видеосервер не отвечает"]);
  assert.equal(videoNowText(working, ru), "звонков сейчас: 2 · участников: 5 · ответ за 41 мс");
  assert.deepEqual([videoNowText(null, ru), videoNowText(down, ru)], [null, null]);
});

test("formatDuration: minutes, hours with minutes, days with hours; at least a minute", () => {
  assert.equal(formatDuration(10_000, ru.durations), "1 мин");
  assert.equal(formatDuration(7 * 60_000, ru.durations), "7 мин");
  assert.equal(formatDuration((3 * 60 + 5) * 60_000, ru.durations), "3 ч 5 мин");
  assert.equal(formatDuration(47 * 3600_000, ru.durations), "47 ч 0 мин");
  assert.equal(formatDuration((2 * 24 + 4) * 3600_000, ru.durations), "2 д 4 ч");
});

test("metrics: the site's order, swap only with a swap file, values and hints of the latest sample", () => {
  assert.deepEqual(visibleMetrics({ swapTotalMb: 0 }), ["cpu", "memory", "disk", "db", "rss", "eventLoop"]);
  assert.deepEqual(visibleMetrics({ swapTotalMb: 512 }), ["cpu", "memory", "disk", "db", "rss", "eventLoop", "swap"]);

  const tiles = metricTiles(latest(), ru, "ru");
  assert.deepEqual(
    tiles.map((tile) => [tile.key, tile.label, tile.value, tile.hint]),
    [
      ["cpu", "Процессор", "25 %", "нагрузка за 5 минут · ядер: 2"],
      ["memory", "Память", "75 %", "свободно 1,0 из 4,0 ГБ"],
      ["disk", "Диск", "41 %", "из 40 ГБ"],
      ["db", "База данных", "3,1 мс", undefined],
      ["rss", "Процесс сайта", "312 МБ", "работает 3 ч 5 мин"],
      ["eventLoop", "Заморозки сайта", "40 мс", "самая долгая за 5 минут"],
    ],
  );
  // The longest freeze, not the p99; an old sample has only the latter (95-sync-developer C8).
  const freeze = (patch: Partial<Latest>) => metricTiles(latest(patch), ru, "ru").find((tile) => tile.key === "eventLoop")?.value;
  assert.equal(freeze({ eventLoopMaxMs: 2600 }), "2\u00a0600 мс");
  assert.equal(freeze({ eventLoopMaxMs: null }), "22 мс");
  // The database without an answer, a slow database without a tenth, the swap tile.
  const down = metricTiles(latest({ dbLatencyMs: null, swapTotalMb: 1024, swapUsedMb: 64.4 }), ru, "ru");
  assert.equal(down.find((tile) => tile.key === "db")?.value, "нет ответа");
  assert.deepEqual(down.at(-1), { key: "swap", label: "Swap", value: "64 МБ", hint: "из 1024 МБ" });
  assert.equal(metricValueText("db", 12.6, ru, "ru"), "13 мс");
  assert.equal(metricValueText("db", 3.14, en, "en"), en.metrics.db.value.replace("{value}", "3.1"));
});

test("sparkline: percentages up to 100, the rest with a margin; a gap breaks the line", () => {
  assert.equal(metricCeiling("cpu", [3, 41, null]), 100);
  assert.equal(metricCeiling("disk", [120]), 120);
  assert.equal(metricCeiling("db", [2, 3]), 20);
  assert.equal(metricCeiling("db", [40]), 46);
  assert.equal(metricCeiling("eventLoop", [null]), 100);
  assert.ok(Math.abs(metricCeiling("rss", [200]) - 230) < 1e-9);

  // Four buckets 100 wide: x = 0, 33.3, 66.7, 100; a value at the ceiling sits 2 px below the top.
  assert.equal(sparkPath([0, 50, null, 100], 100, 36, 100), "M0.0,34.0L33.3,18.0M100.0,2.0");
  assert.equal(sparkPath([null, null], 100, 36, 100), "");
  assert.deepEqual(sparkLastPoint([10, null, 100, null], 90, 36, 100), { x: 60, y: 2 });
  assert.equal(sparkLastPoint([null, null], 90, 36, 100), null);

  assert.equal(sparkAria("cpu", [3, null, 41], ru, "ru"), "Процессор за период: от 3 % до 41 %");
  assert.equal(sparkAria("memory", [null], ru, "ru"), "Память: нет данных за период");
});

test("the last point of a chart: its bucket's start, the clock for the day and a date for the week", () => {
  const day = { from: "2026-12-20T11:15:00.000Z", to: NOW };
  assert.equal(bucketStart(day, 95, 96), Date.parse("2026-12-21T11:00:00.000Z"));
  const values = Array.from({ length: 96 }, (_, index) => (index === 94 ? 12.4 : null));
  assert.deepEqual(lastPoint("cpu", "day", day, values, ru, now, "ru", MOSCOW), { time: "13:45", value: "12 %" });
  assert.deepEqual(lastPoint("cpu", "day", day, values, ru, now, "ru", UTC), { time: "10:45", value: "12 %" });
  const week = { from: "2026-12-14T11:15:00.000Z", to: NOW };
  const weekValues = [5, ...Array.from({ length: 83 }, () => null)];
  assert.deepEqual(lastPoint("disk", "week", week, weekValues, ru, now, "ru", MOSCOW), { time: "14 дек., 14:15", value: "5 %" });
  assert.equal(lastPoint("cpu", "day", day, [null], ru, now, "ru", MOSCOW), null);
});

test("the strip: counts in its spoken label, the checked slots newest first, three axis labels", () => {
  const slots = [
    { status: "UP" as const, okCount: 20, totalCount: 20 },
    { status: null, okCount: 0, totalCount: 0 },
    { status: "DEGRADED" as const, okCount: 14, totalCount: 20 },
    { status: "UP" as const, okCount: 19, totalCount: 20 },
    { status: "DOWN" as const, okCount: 2, totalCount: 20 },
    { status: "UNKNOWN" as const, okCount: 0, totalCount: 0 },
    { status: "UP" as const, okCount: 20, totalCount: 20 },
    { status: "UP" as const, okCount: 20, totalCount: 20 },
  ];
  assert.equal(stripCountsText(slots, ru), "Доступен — 4, Частично — 1, Недоступен — 1, Нет данных — 1");
  assert.equal(stripAria(slots, ru), "Доступность сайта по внешним проверкам: Доступен — 4, Частично — 1, Недоступен — 1, Нет данных — 1");
  assert.equal(stripAria([{ status: null, okCount: 0, totalCount: 0 }], ru), "Доступность сайта по внешним проверкам: Нет проверок");

  // The sheet lists only what was not «Доступен» (a day has 144 slots), newest first, in the site's tip words.
  const view = { from: "2026-12-21T09:55:00.000Z", to: "2026-12-21T11:15:00.000Z", availability: slots };
  assert.deepEqual(
    stripSlotRows("day", view, ru, days, now, "ru", MOSCOW).map((row) => [row.index, row.status, row.text]),
    [
      [5, "UNKNOWN", "сегодня, 13:55 · Нет данных · 0 из 0"],
      [4, "DOWN", "сегодня, 13:45 · Недоступен · 2 из 20"],
      [2, "DEGRADED", "сегодня, 13:25 · Частично · 14 из 20"],
    ],
  );
  assert.deepEqual(stripSlotRows("day", { ...view, availability: slots.slice(0, 1) }, ru, days, now, "ru", MOSCOW), []);
  // The check of a slot is made at its end, and yesterday's «16:50» is not to come (test people, round 7).
  const yesterday = { from: "2026-12-20T13:30:00.000Z", to: "2026-12-20T13:50:00.000Z", availability: [slots[2]!, slots[0]!] };
  assert.deepEqual(stripSlotRows("day", yesterday, ru, days, now, "ru", MOSCOW).map((row) => row.text), ["вчера, 16:40 · Частично · 14 из 20"]);
  assert.deepEqual(stripSlotRows("week", yesterday, ru, days, now, "ru", MOSCOW).map((row) => row.text), ["20 дек., 16:40 · Частично · 14 из 20"]);
  assert.deepEqual(stripAxis("day", view, "ru", MOSCOW), ["12:55", "13:35", "14:15"]);
  // The middle of the week is 18 Dec, 02:45 in Moscow.
  assert.deepEqual(stripAxis("week", { from: "2026-12-14T11:15:00.000Z", to: NOW }, "ru", MOSCOW), ["14 дек.", "18 дек.", "21 дек."]);
});

test("availability: the nodes only when the site was not reachable everywhere, else when it was checked", () => {
  assert.equal(availabilityCaption(null, ru, now, "ru", days, MOSCOW), null);
  assert.equal(availabilityCaption(check(), ru, now, "ru", days, MOSCOW), "проверено сегодня, 14:05");
  // Yesterday has its word too, an older day is a date.
  assert.equal(availabilityCaption(check({ at: "2026-12-20T11:05:00.000Z" }), ru, now, "ru", days, MOSCOW), "проверено вчера, 14:05");
  assert.equal(availabilityCaption(check({ at: "2026-12-19T11:05:00.000Z" }), ru, now, "ru", days, MOSCOW), "проверено 19 дек., 14:05");
  const degraded = check({
    status: "DEGRADED",
    okCount: 14,
    ruOk: 4,
    failures: [1, 2, 3, 4, 5, 6].map((n) => ({ node: `ru${n}`, country: "RU", error: "Connection timed out" })),
  });
  // The line breaks between the facts, never inside «за границей».
  assert.equal(availabilityCaption(degraded, ru, now, "ru", days, MOSCOW), "14\u00a0из\u00a020\u00a0узлов\u00a0· Россия\u00a04/10\u00a0· за\u00a0границей\u00a010/10");
  // The first five failed nodes, as on the site.
  assert.equal(
    failedNodesText(degraded, ru),
    "Не открылось: ru1 (Connection timed out), ru2 (Connection timed out), ru3 (Connection timed out), ru4 (Connection timed out), ru5 (Connection timed out)",
  );
  assert.equal(failedNodesText(check(), ru), null);
  // A check that failed itself has no node verdicts: the time stays the caption.
  assert.equal(
    availabilityCaption(check({ status: "UNKNOWN", okCount: 0, totalCount: 0, error: "HTTP 503" }), ru, now, "ru", days, MOSCOW),
    "проверено сегодня, 14:05",
  );
});

test("sourceLines: each source in a line of its own; a silent one with its reason; none for an old check", () => {
  const source = (patch: Partial<Check["sources"][number]>): Check["sources"][number] => ({
    source: "check-host",
    status: "UP",
    okCount: 20,
    totalCount: 20,
    error: null,
    reportUrl: null,
    ...patch,
  });
  assert.deepEqual(sourceLines(check(), ru), []);
  assert.deepEqual(
    sourceLines(check({ sources: [source({}), source({ source: "globalping", okCount: 14, totalCount: 15, reportUrl: "https://globalping.io?measurement=1" })] }), ru),
    [
      { key: "check-host", text: "check-host: 20 из 20", reportUrl: null },
      { key: "globalping", text: "Globalping: 14 из 15", reportUrl: "https://globalping.io?measurement=1" },
    ],
  );
  const silent = sourceLines(
    check({ sources: [source({ status: "UNKNOWN", okCount: 0, totalCount: 0, error: "HTTP 502" }), source({ source: "globalping", status: "UNKNOWN", error: null })] }),
    ru,
  );
  assert.deepEqual(silent.map((line) => line.text), ["check-host: нет ответа (HTTP 502)", "Globalping: нет ответа (—)"]);
});

test("the reasons of a check are in the language of the panel, an unknown one as it came (the site, 26.12.2026)", () => {
  const server = getDictionary("en").planner.devPanel.status.server;
  const failed = check({
    failures: [
      { node: "ru1", country: "ru", error: "нет соединения" },
      { node: "ru2", country: "ru", error: "сертификат: certificate has expired" },
      { node: "ru3", country: "ru", error: "Connection timed out" },
    ],
    sources: [{ source: "check-host", status: "UNKNOWN", okCount: 0, totalCount: 0, error: "ответило мало узлов: 4 из 15", reportUrl: null }],
  });
  assert.match(failedNodesText(failed, server) ?? "", /ru1 \(no connection\), ru2 \(certificate: certificate has expired\), ru3 \(Connection timed out\)$/);
  assert.match(sourceLines(failed, server)[0]?.text ?? "", /\(too few nodes answered: 4 of 15\)$/);
  assert.match(failedNodesText(failed, ru) ?? "", /ru1 \(нет соединения\), ru2 \(сертификат: certificate has expired\)/);
});

test("telegramCaption: the failure while failing, else the last delivery and its route", () => {
  assert.equal(telegramCaption(telegram(), ru, now, "ru", days, MOSCOW), null);
  const ok = { at: "2026-12-21T10:00:00.000Z", route: "relay" as const };
  assert.equal(telegramCaption(telegram({ lastSuccess: ok }), ru, now, "ru", days, MOSCOW), "последнее — сегодня,\u00a013:00, через ретранслятор");
  // One word is never left alone on the second line of a narrow phone.
  assert.equal(telegramCaption(telegram({ lastSuccess: { ...ok, route: "direct" } }), ru, now, "ru", days, MOSCOW), "последнее — сегодня,\u00a013:00,\u00a0напрямую");
  assert.equal(
    telegramCaption(telegram({ lastSuccess: ok, lastFailure: { at: "2026-12-21T10:30:00.000Z", error: "ETIMEDOUT" } }), ru, now, "ru", days, MOSCOW),
    "сбой сегодня, 13:30: ETIMEDOUT",
  );
});

test("the metrics of a phone are open by themselves only while something is wrong", async () => {
  const mock = createTestMock();
  await mock.signIn("dev@example.com");
  const view = await mock.api.developer.getServerMonitor();
  const calm = { latest: { ...view.latest!, dbLatencyMs: 4 }, incidents: view.incidents };
  // A restart has no end: it is a moment.
  assert.ok(view.incidents.some((incident) => incident.kind === "restart" && incident.to === null));
  assert.equal(metricsNeedAttention(calm), false);
  assert.equal(metricsNeedAttention({ ...calm, latest: null }), false);
  assert.equal(metricsNeedAttention({ ...calm, latest: { ...calm.latest, dbLatencyMs: null } }), true);
  assert.equal(metricsNeedAttention({ ...calm, incidents: [{ ...view.incidents[0]!, kind: "unreachable", to: null }] }), true);
});

test("incidents: an ongoing one, a closed range, a point event; the length on the right, the site's line in full", () => {
  const rows = incidentRows(
    {
      now: NOW,
      incidents: [
        { kind: "unreachable", from: "2026-12-21T10:55:00.000Z", to: null, okCount: 0, totalCount: 20, ruOk: 0, ruTotal: 10, abroadOk: 0, abroadTotal: 10 },
        { kind: "gap", from: "2026-12-21T00:10:00.000Z", to: "2026-12-21T00:50:00.000Z" },
        { kind: "restart", from: "2026-12-20T11:05:00.000Z", to: null },
        { kind: "degraded", from: "2026-12-19T20:45:00.000Z", to: "2026-12-19T21:15:00.000Z" },
      ],
    },
    ru,
    mru,
    "ru",
    days,
    MOSCOW,
  );
  assert.deepEqual(
    rows.map((row) => [row.kind, row.title, row.caption, row.duration]),
    [
      ["unreachable", "Сайт не открывался снаружи", "началось сегодня, 13:55 · продолжается", "20 мин"],
      ["gap", "Сервер не писал состояние", "сегодня, 03:10 — 03:50", "40 мин"],
      ["restart", "Перезапуск процесса сайта", "вчера, 14:05", null],
      ["degraded", "Сайт открывался не везде", "19 дек., 23:45 — вчера, 00:15", "30 мин"],
    ],
  );
  assert.equal(
    rows[0]?.full,
    "началось сегодня, 13:55 · 20 мин · продолжается · В худший момент сайт открывался из 0 мест проверки из\u00a020: Россия 0 из\u00a010, за границей 0 из\u00a010",
  );
  // The sheet begins with how it ended; of a gap and a restart the site's hint says what they are.
  assert.deepEqual(rows.map((row) => row.state), ["Продолжается", null, null, "Прошло само, длилось 30 мин"]);
  assert.equal(rows[1]?.full, "сегодня, 03:10 — 03:50 · 40 мин · процесс сайта или ВМ не работали");
  assert.equal(rows[2]?.hint, "выкатка или падение процесса");
  // A degraded incident without node counts has nothing to add.
  assert.equal(rows[3]?.hint, null);
  assert.equal(rows[3]?.full, "19 дек., 23:45 — вчера, 00:15 · 30 мин");
  assert.equal(new Set(rows.map((row) => row.key)).size, rows.length);

  assert.equal(incidentStatus("unreachable"), "DOWN");
  assert.equal(incidentStatus("gap"), "DOWN");
  assert.equal(incidentStatus("degraded"), "DEGRADED");
  assert.equal(incidentStatus("reboot"), "UNKNOWN");
});

test("aiStateOf: whether the AI works, by what it has broken down on since yesterday (test people, round 7)", () => {
  const m = getMobileDictionary("ru").developer;
  const read = (ai: Parameters<typeof aiStateOf>[0]) => aiStateOf(ai, m, { now, locale: "ru", days, zone: MOSCOW });
  const failure = (error: string | null, createdAt: string) => ({ error, createdAt }) as never;
  assert.deepEqual(read({ enabled: true, failures: { entries: [], total: 0 } }), { label: "Без сбоев за сутки", failing: false, facts: [] });
  assert.deepEqual(read({ enabled: true, failures: { entries: [failure("insufficient quota", "2026-12-21T10:30:00.000Z"), failure("x", "2026-12-20T18:00:00.000Z")], total: 2 } }), {
    label: "Сбоев: 2",
    failing: true,
    facts: ["Кончилась квота у поставщика ИИ: пополните счёт", "сегодня,\u00a013:30"],
  });
  assert.equal(read({ enabled: true, failures: { entries: [failure("Invalid JSON", "2026-12-20T18:00:00.000Z")], total: 1 } }).facts.join(" · "), "Invalid JSON · вчера,\u00a021:00");
  // «Пройдёт само» of a newer one hid the empty quota under it: that one asks for something to be done.
  assert.deepEqual(read({ enabled: true, failures: { entries: [failure("429 Too Many Requests", "2026-12-21T12:30:00.000Z"), failure("insufficient quota", "2026-12-21T10:30:00.000Z")], total: 2 } }).facts, [
    "Кончилась квота у поставщика ИИ: пополните счёт",
    "сегодня,\u00a013:30",
  ]);
  // Not read is not «works», and what is switched off has not failed.
  assert.deepEqual(read({ enabled: true, failures: null }), { label: "нет данных", failing: false, facts: [] });
  assert.equal(read({ enabled: false, failures: { entries: [failure("x", NOW)], total: 1 } }).label, "Выключен");
});

test("sampledAtText: «снимок … · host», nothing before the first sample", () => {
  assert.equal(sampledAtText(latest(), ru, now, "ru", days, MOSCOW), "снимок сегодня, 14:10 · shbz-mock");
  assert.equal(sampledAtText(null, ru, now, "ru", days, MOSCOW), null);
});

test("against the mock: every tile, aria and incident row of the fixture's monitor is built", async () => {
  const mock = createTestMock();
  await mock.signIn("dev@example.com");
  const view = await mock.api.developer.getServerMonitor();
  assert.ok(view.latest);
  const tiles = metricTiles(view.latest, ru, "ru");
  assert.ok(tiles.length >= 6);
  for (const tile of tiles) {
    assert.ok(tile.value.length > 0);
    assert.ok(!tile.value.includes("NaN"));
    assert.ok(!sparkAria(tile.key, view.periods.day.series[tile.key], ru, "ru").includes("NaN"));
  }
  for (const row of incidentRows(view, en, getMobileDictionary("en").developer.server, "en", getDictionary("en").planner.common.days, MOSCOW)) {
    assert.ok(row.title.length > 0);
    assert.ok(!row.caption.includes("{"));
    assert.ok(!row.full.includes("{"));
  }
  assert.ok(!stripAria(view.periods.week.availability, ru).includes("undefined"));
});
