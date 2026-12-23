/**
 * The server monitor of the developer panel, simulated (93-sync-developer §3.3.3, 94 R24; site
 * `lib/server-monitor-data.ts`). [MOBILE] The app never talks to a server's sampler, check-host or Telegram: the
 * «Сервер» block of the panel's «Статус» tab is fed by this rule. Owned by the developer area.
 *
 * No timers. Everything is a pure function of the mock clock plus the few stored facts of `store.monitor` (the
 * scripted incidents, the manual checks, the Telegram test results), so a read at any moment — and after an app
 * restart — gives one consistent picture:
 * - **health samples** every 5 minutes on the grid `floor(t / 5 min)`, values from a seeded noise of the slot
 *   index: two cores, load 0.2–0.9 with an evening bump at 18:00–20:00 Moscow (lessons), memory 55–70 % of
 *   4 GB, no swap (the tile is hidden), the disk slowly filling around 41 % of 40 GB, the site's process
 *   280–340 MB, the database 2–9 ms, the event loop 8–25 ms, its longest freeze 40–180 ms with one of 2 600 ms inside
 *   the degraded window (95-sync-developer §3.3.3); uptimes count from the last start;
 * - **scripted incidents**: a 40-minute hole in the samples (`gapAt`; the process starts again after it), a
 *   process restart (`restartAt`), an unreachable window of 20 minutes and a degraded window of 30 minutes in the
 *   availability checks;
 * - **availability checks** every 10 minutes (UP 20 of 20 outside the scripted windows); a manual check of the
 *   panel replaces the periodic check of its 10-minute slot;
 * - **the video server** of the lesson calls: the control `videoServer` and the calls the mock runs now (96 R9).
 * The view is assembled with the site's `buildPeriod` / `cpuPercent` / `memoryPercent` (server code, ported
 * here) over the domain's `bucketSeries` / `bucketAvailability` / `buildServerIncidents`.
 */
import type { AvailabilityStatus, ServerHealthValues, ServerMetricKey, ServerMonitorPeriodDto, ServerMonitorView, VideoServerStatus } from "@/api/types";
import { classifyAvailability, summarizeOutcomes, type NodeOutcome } from "@/domain/availability-check";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "@/domain/moscow-time";
import {
  HEALTH_SAMPLE_INTERVAL_MS,
  SERVER_MONITOR_RETENTION_MS,
  bucketAvailability,
  bucketSeries,
  buildServerIncidents,
  type SeriesPoint,
  type TimedAvailabilityCheck,
  type TimedHealthSample,
} from "@/domain/server-health";

import type { AvailabilityOutcome, VideoServerState } from "../controls";
import type { MockAvailabilityCheck, MockMonitor } from "../store/schema";

/** `latest.hostname` of the simulated server. */
export const MOCK_MONITOR_HOSTNAME = "shbz-mock";
/** The periodic external check runs every 10 minutes (the site's availability job). */
export const AVAILABILITY_CHECK_INTERVAL_MS = 10 * MINUTE_MS;
/** Length of the scripted hole in the health samples. */
export const MONITOR_GAP_MS = 40 * MINUTE_MS;
/** Length of the scripted unreachable window. */
export const MONITOR_UNREACHABLE_MS = 20 * MINUTE_MS;
/** Length of the scripted degraded window. */
export const MONITOR_DEGRADED_MS = 30 * MINUTE_MS;
/** The one long freeze of the site's process that can be seen on the chart (95-sync-developer §3.3.3). */
export const MONITOR_FREEZE_MS = 2600;
/** Incidents shown at most (the site's `slice(0, 30)`). */
export const MONITOR_INCIDENTS_MAX = 30;
/** The verdict of a check with too few answering nodes: the reason written into the journal row (site data, Russian). */
export const AVAILABILITY_NO_ANSWER = "check-host не ответил";

const WEEK_MS = 7 * DAY_MS;
/** Moscow is UTC+3 all year: the evening bump of the load is 18:00–20:00 there. */
const MOSCOW_OFFSET_MS = 3 * HOUR_MS;
const CPU_COUNT = 2;
const MEM_TOTAL_MB = 4096;
const DISK_TOTAL_GB = 40;

/** The site's windows: a day of 96 chart buckets (15 min) and 144 strip slots (10 min); a week of 84 / 84 (2 h). */
const DAY_BUCKETS = 96;
const DAY_SLOTS = 144;
const WEEK_BUCKETS = 84;
const WEEK_SLOTS = 84;

// ───────────────────────────── seeded noise ─────────────────────────────

/** A deterministic value in [0, 1) for a slot index and a salt (an integer hash; no randomness in the mock). */
function noise(index: number, salt: number): number {
  let x = (index + Math.imul(salt + 1, 0x9e3779b1)) | 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

const round = (value: number, digits: number) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

// ───────────────────────────── the script ─────────────────────────────

type Script = {
  gapAt: number;
  gapEnd: number;
  restartAt: number;
  unreachableAt: number;
  degradedAt: number;
  /** Grid slot of the sample that measured the long freeze: the last five-minute step of the degraded window. */
  freezeSlot: number;
  bootAt: number;
  seedAt: number;
};

function scriptOf(monitor: MockMonitor): Script {
  const gapAt = Date.parse(monitor.script.gapAt);
  const restartAt = Date.parse(monitor.script.restartAt);
  const unreachableAt = Date.parse(monitor.script.unreachableAt);
  const degradedAt = Date.parse(monitor.script.degradedAt);
  const earliest = Math.min(gapAt, restartAt, unreachableAt, degradedAt);
  return {
    gapAt,
    gapEnd: gapAt + MONITOR_GAP_MS,
    restartAt,
    unreachableAt,
    degradedAt,
    freezeSlot: Math.floor((degradedAt + MONITOR_DEGRADED_MS - HEALTH_SAMPLE_INTERVAL_MS) / HEALTH_SAMPLE_INTERVAL_MS),
    // The VM booted long before the week the panel shows: no reboot in the script.
    bootAt: earliest - 30 * DAY_MS,
    // The degraded window lies a day before the seed (fixtures/monitor.ts): the disk grows from there.
    seedAt: degradedAt + DAY_MS,
  };
}

/** When the site's process last started before `at`: the boot, the end of the scripted hole or the restart. */
function processStartAt(script: Script, at: number): number {
  let start = script.bootAt;
  for (const candidate of [script.gapEnd, script.restartAt]) {
    if (candidate <= at && candidate > start) start = candidate;
  }
  return start;
}

// ───────────────────────────── samples ─────────────────────────────

/** The sample of grid slot `slot` (null inside the scripted hole: the process wrote nothing). */
function sampleAt(slot: number, script: Script): TimedHealthSample | null {
  const at = slot * HEALTH_SAMPLE_INTERVAL_MS;
  if (at >= script.gapAt && at < script.gapEnd) return null;
  const moscowHour = Math.floor((at + MOSCOW_OFFSET_MS) / HOUR_MS) % 24;
  const lessons = moscowHour >= 18 && moscowHour < 20 ? 0.35 : 0;
  const load5 = round(0.2 + 0.35 * noise(slot, 1) + lessons, 2);
  const memUsed = 0.55 + 0.15 * noise(slot, 2);
  const values: ServerHealthValues = {
    cpuCount: CPU_COUNT,
    load1: round(load5 * (0.8 + 0.4 * noise(slot, 3)), 2),
    load5,
    memTotalMb: MEM_TOTAL_MB,
    memAvailableMb: Math.round(MEM_TOTAL_MB * (1 - memUsed)),
    // A server without swap: the swap tile is hidden.
    swapTotalMb: 0,
    swapUsedMb: 0,
    diskTotalGb: DISK_TOTAL_GB,
    // ≈ 0.1 % a day, 41 % at the seed.
    diskUsedPct: round(Math.min(95, Math.max(5, 41 + ((at - script.seedAt) / DAY_MS) * 0.1)), 1),
    processRssMb: Math.round(280 + 60 * noise(slot, 4)),
    heapUsedMb: Math.round(140 + 50 * noise(slot, 5)),
    eventLoopP99Ms: Math.round(8 + 17 * noise(slot, 6)),
    eventLoopMaxMs: slot === script.freezeSlot ? MONITOR_FREEZE_MS : Math.round(40 + 140 * noise(slot, 8)),
    dbLatencyMs: round(2 + 7 * noise(slot, 7), 1),
    processUptimeSec: Math.round((at - processStartAt(script, at)) / 1000),
    systemUptimeSec: Math.round((at - script.bootAt) / 1000),
  };
  return { ...values, createdAt: new Date(at) };
}

/** Samples of `[from, now]`, oldest first. */
function samplesBetween(from: number, now: number, script: Script): TimedHealthSample[] {
  const samples: TimedHealthSample[] = [];
  const last = Math.floor(now / HEALTH_SAMPLE_INTERVAL_MS);
  for (let slot = Math.ceil(from / HEALTH_SAMPLE_INTERVAL_MS); slot <= last; slot += 1) {
    const sample = sampleAt(slot, script);
    if (sample) samples.push(sample);
  }
  return samples;
}

// ───────────────────────────── availability checks ─────────────────────────────

/** The 20 nodes of a check: 10 in Russia, 10 abroad (the site takes every Russian node and up to 15 others). */
const RU_NODES = Array.from({ length: 10 }, (_, index) => `ru${index + 1}`);
const ABROAD_NODES = ["de1", "de2", "fi1", "fr1", "nl1", "nl2", "pl1", "se1", "us1", "us2"];

/**
 * Node outcomes of one check (93-sync-developer §3.3.2): `up` 20/20; `degraded` 14/20 with Russia 4/10; `down` 6/20
 * (Russia 1/10, abroad 5/10); `unknown` — only 3 nodes answered. Response times 180–420 ms from the seed.
 * SPEC-GAP: the spec's «15/20 with RU 4/10» cannot be made of 10 + 10 nodes; 14/20 keeps Russia at 4/10.
 */
export function mockNodeOutcomes(outcome: AvailabilityOutcome, seed: number): NodeOutcome[] {
  const failingRu = outcome === "degraded" ? 6 : outcome === "down" ? 9 : 0;
  const failingAbroad = outcome === "down" ? 5 : 0;
  const node = (name: string, index: number, failing: boolean): NodeOutcome => {
    const country = name.slice(0, 2);
    const timeMs = Math.round(180 + 240 * noise(seed + index, 11));
    if (!failing) return { node: name, country, ok: true, timeMs, error: null };
    // Russian nodes time out; abroad the request reaches a proxy that answers with an error.
    return country === "ru"
      ? { node: name, country, ok: false, timeMs: null, error: "Connection timed out" }
      : { node: name, country, ok: false, timeMs, error: "HTTP 502" };
  };
  const all = [
    ...RU_NODES.map((name, index) => node(name, index, index < failingRu)),
    ...ABROAD_NODES.map((name, index) => node(name, RU_NODES.length + index, index < failingAbroad)),
  ];
  return outcome === "unknown" ? [all[0]!, all[RU_NODES.length]!, all[all.length - 1]!] : all;
}

/** A finished check of `outcome` at `at` as the monitor stores it (`manual` for the panel's button). */
export function mockAvailabilityCheck(outcome: AvailabilityOutcome, at: number, manual: boolean): MockAvailabilityCheck {
  const summary = summarizeOutcomes(mockNodeOutcomes(outcome, Math.floor(at / AVAILABILITY_CHECK_INTERVAL_MS)));
  return {
    at: new Date(at).toISOString(),
    status: classifyAvailability(summary),
    okCount: summary.okCount,
    totalCount: summary.totalCount,
    ruOk: summary.ruOk,
    ruTotal: summary.ruTotal,
    abroadOk: summary.abroadOk,
    abroadTotal: summary.abroadTotal,
    avgMs: summary.avgMs,
    error: null,
    // The app never talks to check-host: no report to link.
    reportUrl: null,
    failures: summary.failures,
    // SYNC-TODO(developer): two sources through `combineSources` (97-sync-developer §3.4), the control `oneSilent` included.
    sources: [],
    manual,
  };
}

/** The periodic outcome of the 10-minute slot that starts at `at`: UP, except inside the scripted windows. */
function periodicOutcome(at: number, script: Script): AvailabilityOutcome {
  if (at >= script.unreachableAt && at < script.unreachableAt + MONITOR_UNREACHABLE_MS) return "down";
  if (at >= script.degradedAt && at < script.degradedAt + MONITOR_DEGRADED_MS) return "degraded";
  return "up";
}

/** Every check of `[from, now]`, oldest first: the periodic ones, each replaced by a manual check of its slot. */
function checksBetween(from: number, now: number, script: Script, manual: readonly MockAvailabilityCheck[]): MockAvailabilityCheck[] {
  const manualSlots = new Set(manual.map((check) => Math.floor(Date.parse(check.at) / AVAILABILITY_CHECK_INTERVAL_MS)));
  const checks: MockAvailabilityCheck[] = [];
  const last = Math.floor(now / AVAILABILITY_CHECK_INTERVAL_MS);
  for (let slot = Math.ceil(from / AVAILABILITY_CHECK_INTERVAL_MS); slot <= last; slot += 1) {
    if (manualSlots.has(slot)) continue;
    const at = slot * AVAILABILITY_CHECK_INTERVAL_MS;
    checks.push(mockAvailabilityCheck(periodicOutcome(at, script), at, false));
  }
  for (const check of manual) {
    const at = Date.parse(check.at);
    if (at >= from && at <= now) checks.push(check);
  }
  return checks.sort((left, right) => Date.parse(left.at) - Date.parse(right.at));
}

/** The manual checks kept after appending `check`: the site keeps 30 days of checks. */
export function withManualCheck(monitor: MockMonitor, check: MockAvailabilityCheck, now: number): MockAvailabilityCheck[] {
  const keepFrom = now - SERVER_MONITOR_RETENTION_MS;
  return [...monitor.checks.filter((entry) => Date.parse(entry.at) >= keepFrom), check];
}

const timedCheck = (check: MockAvailabilityCheck): TimedAvailabilityCheck => ({
  createdAt: new Date(check.at),
  status: check.status,
  okCount: check.okCount,
  totalCount: check.totalCount,
  ruOk: check.ruOk,
  ruTotal: check.ruTotal,
  abroadOk: check.abroadOk,
  abroadTotal: check.abroadTotal,
});

// ───────────────────────────── the view (site `getServerMonitorView`) ─────────────────────────────

/** Load of all cores, %: load5 / cores. */
function cpuPercent(sample: ServerHealthValues) {
  return sample.cpuCount > 0 ? Math.round((sample.load5 / sample.cpuCount) * 100) : 0;
}

/** Used memory, % (without the kernel's cache). */
function memoryPercent(sample: ServerHealthValues) {
  return sample.memTotalMb > 0 ? Math.round((1 - sample.memAvailableMb / sample.memTotalMb) * 100) : 0;
}

const valuesOf = (points: SeriesPoint[]) => points.map((point) => point.value);

/** A sample without its instant. */
function healthValues(sample: TimedHealthSample): ServerHealthValues {
  const { createdAt: _createdAt, ...values } = sample;
  void _createdAt;
  return values;
}

function buildPeriod(
  samples: TimedHealthSample[],
  checks: TimedAvailabilityCheck[],
  from: number,
  to: number,
  buckets: number,
  slots: number,
): ServerMonitorPeriodDto {
  const series = (pick: (sample: TimedHealthSample) => number | null): (number | null)[] =>
    valuesOf(bucketSeries(samples.map((sample) => ({ at: sample.createdAt.getTime(), value: pick(sample) })), from, to, buckets, "max"));
  const metrics: Record<ServerMetricKey, (number | null)[]> = {
    cpu: series(cpuPercent),
    memory: series(memoryPercent),
    swap: series((sample) => sample.swapUsedMb),
    disk: series((sample) => sample.diskUsedPct),
    rss: series((sample) => sample.processRssMb),
    db: series((sample) => sample.dbLatencyMs),
    // An old sample has no maximum: its p99 stands in, as on the site.
    eventLoop: series((sample) => sample.eventLoopMaxMs ?? sample.eventLoopP99Ms),
  };
  return {
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
    series: metrics,
    availability: bucketAvailability(checks, from, to, slots).map((slot) => ({ status: slot.status, okCount: slot.okCount, totalCount: slot.totalCount })),
  };
}

export type ServerMonitorInput = {
  now: number;
  monitor: MockMonitor;
  /** `MockControls.availabilityEnabled`. */
  availabilityEnabled: boolean;
  /** `MockControls.telegramConfigured`. */
  telegramConfigured: boolean;
  /** `MockControls.videoServer`. */
  videoServer: VideoServerState;
  /** The calls running now (`ctx.lessonCalls.running()`). */
  calls: { calls: number; people: number };
};

/** The video server's answer: null — not configured; while it is down nobody can be counted (96 R9). */
function videoStatus(server: VideoServerState, calls: ServerMonitorInput["calls"], now: number): VideoServerStatus | null {
  if (server === "off") return null;
  if (server === "down") return { ok: false, latencyMs: null, calls: 0, people: 0 };
  const latencyMs = Math.round(30 + 30 * noise(Math.floor(now / HEALTH_SAMPLE_INTERVAL_MS), 9));
  return { ok: true, latencyMs, calls: calls.calls, people: calls.people };
}

/** `GET /developer/server-monitor` of the simulated server. */
export function buildServerMonitorView({ now, monitor, availabilityEnabled, telegramConfigured, videoServer, calls }: ServerMonitorInput): ServerMonitorView {
  const script = scriptOf(monitor);
  const weekFrom = now - WEEK_MS;
  const samples = samplesBetween(weekFrom, now, script);
  const stored = checksBetween(weekFrom, now, script, monitor.checks);
  const checks = stored.map(timedCheck);
  const last = samples.at(-1) ?? null;
  // The newest check (the site's `findFirst`): a check runs every 10 minutes, so it is always within the week.
  const latestCheck = stored.at(-1) ?? null;
  // The site keeps the Telegram delivery state in the process memory: it counts from the last start.
  const processStart = processStartAt(script, now);
  const since = <T extends { at: string }>(entry: T | null): T | null => (entry && Date.parse(entry.at) >= processStart ? { ...entry } : null);

  return {
    now: new Date(now).toISOString(),
    latest: last ? { ...healthValues(last), at: last.createdAt.toISOString(), hostname: MOCK_MONITOR_HOSTNAME } : null,
    periods: {
      day: buildPeriod(samples, checks, now - DAY_MS, now, DAY_BUCKETS, DAY_SLOTS),
      week: buildPeriod(samples, checks, weekFrom, now, WEEK_BUCKETS, WEEK_SLOTS),
    },
    incidents: buildServerIncidents(samples, checks)
      .slice(0, MONITOR_INCIDENTS_MAX)
      .map((incident) => ({ ...incident, from: incident.from.toISOString(), to: incident.to ? incident.to.toISOString() : null })),
    availability: {
      enabled: availabilityEnabled,
      latest: latestCheck
        ? {
            at: latestCheck.at,
            status: latestCheck.status as AvailabilityStatus,
            okCount: latestCheck.okCount,
            totalCount: latestCheck.totalCount,
            ruOk: latestCheck.ruOk,
            ruTotal: latestCheck.ruTotal,
            abroadOk: latestCheck.abroadOk,
            abroadTotal: latestCheck.abroadTotal,
            avgMs: latestCheck.avgMs,
            error: latestCheck.error,
            reportUrl: latestCheck.reportUrl,
            failures: latestCheck.failures.map((failure) => ({ ...failure })),
            sources: latestCheck.sources.map((source) => ({ ...source })),
          }
        : null,
    },
    telegram: {
      configured: telegramConfigured,
      routes: telegramConfigured ? [...monitor.telegram.routes] : [],
      lastSuccess: since(monitor.telegram.lastSuccess),
      lastFailure: since(monitor.telegram.lastFailure),
    },
    video: videoStatus(videoServer, calls, now),
  };
}
