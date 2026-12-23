// Ported 1:1 from the site (lib/server-health.ts, the pure part) — only the imports differ. Area-only file of the
// developer area (94 R27): the mock's server-monitor simulation (`src/mock/rules/server-monitor.ts`) builds its
// incidents, chart series and availability strip with it. Not ported (server / Telegram only, 93-sync-developer
// §3.6, 95 §4): `parseMeminfo`, `HEALTH_THRESHOLDS`, `healthProblems`.

// The domain imports nothing outside the pure layers: the site's own type, the same shape as
// `ServerHealthValues` of `@/api/types/server-monitor` (the mock passes one where the other is expected).
export type ServerHealthValues = {
  cpuCount: number;
  load1: number;
  load5: number;
  memTotalMb: number;
  memAvailableMb: number;
  swapTotalMb: number;
  swapUsedMb: number;
  diskTotalGb: number;
  diskUsedPct: number;
  processRssMb: number;
  heapUsedMb: number;
  eventLoopP99Ms: number;
  /** Самая долгая заморозка процесса за период; null — снимок старый, её ещё не писали. */
  eventLoopMaxMs: number | null;
  dbLatencyMs: number | null;
  processUptimeSec: number;
  systemUptimeSec: number;
};

/*
 * Состояние сервера — чистые правила (тесты: tests/server-health.test.ts).
 * Сбор снимков — lib/server-health-job.ts, показ — дев-панель («Статус» → «Сервер»).
 */

export type TimedHealthSample = ServerHealthValues & { createdAt: Date };

export type TimedAvailabilityCheck = {
  createdAt: Date;
  status: "UP" | "DEGRADED" | "DOWN" | "UNKNOWN";
  okCount: number;
  totalCount: number;
  ruOk: number;
  ruTotal: number;
  abroadOk: number;
  abroadTotal: number;
};

/** Снимок раз в 5 минут. */
export const HEALTH_SAMPLE_INTERVAL_MS = 5 * 60_000;
/** Пропуск длиннее — процесс или ВМ не работали (выкатка укладывается в пару минут). */
export const HEALTH_GAP_MS = 15 * 60_000;
/** Снимки и проверки хранятся столько. */
export const SERVER_MONITOR_RETENTION_MS = 30 * 24 * 60 * 60_000;

export type ServerIncident = {
  kind: "unreachable" | "degraded" | "gap" | "restart" | "reboot";
  from: Date;
  /** null — продолжается. */
  to: Date | null;
  /** Для недоступности — худшая доля узлов «ok/total», регионы. */
  okCount?: number;
  totalCount?: number;
  ruOk?: number;
  ruTotal?: number;
  abroadOk?: number;
  abroadTotal?: number;
};

/**
 * Серии плохих внешних проверок подряд — один инцидент на серию. UNKNOWN (не ответили
 * сами источники) серию не рвёт и не начинает. Худшее значение — по доле успешных узлов.
 */
export function availabilityIncidents(checks: TimedAvailabilityCheck[]): ServerIncident[] {
  const sorted = [...checks].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const incidents: ServerIncident[] = [];
  let current: ServerIncident | null = null;
  let worstRatio = 1;

  for (const check of sorted) {
    if (check.status === "UNKNOWN") {
      continue;
    }

    if (check.status === "UP") {
      if (current) {
        current.to = check.createdAt;
        incidents.push(current);
        current = null;
      }
      continue;
    }

    const ratio = check.totalCount ? check.okCount / check.totalCount : 0;

    if (!current) {
      current = { kind: check.status === "DOWN" ? "unreachable" : "degraded", from: check.createdAt, to: null };
      worstRatio = 2;
    }

    if (check.status === "DOWN") {
      current.kind = "unreachable";
    }

    if (ratio < worstRatio) {
      worstRatio = ratio;
      Object.assign(current, {
        okCount: check.okCount,
        totalCount: check.totalCount,
        ruOk: check.ruOk,
        ruTotal: check.ruTotal,
        abroadOk: check.abroadOk,
        abroadTotal: check.abroadTotal
      });
    }
  }

  if (current) {
    incidents.push(current);
  }

  return incidents;
}

/**
 * По снимкам: пропуски длиннее HEALTH_GAP_MS (процесс не писал — не работал), перезапуски
 * процесса (аптайм процесса меньше, чем прошло с прошлого снимка) и перезагрузки ВМ
 * (то же по аптайму системы). Перезапуск внутри пропуска отдельно не показывается.
 */
export function healthSampleIncidents(samples: TimedHealthSample[]): ServerIncident[] {
  const sorted = [...samples].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const incidents: ServerIncident[] = [];

  for (let index = 1; index < sorted.length; index += 1) {
    const prev = sorted[index - 1]!;
    const sample = sorted[index]!;
    const elapsedSec = (sample.createdAt.getTime() - prev.createdAt.getTime()) / 1000;
    const gap = elapsedSec * 1000 > HEALTH_GAP_MS;

    if (gap) {
      incidents.push({ kind: "gap", from: prev.createdAt, to: sample.createdAt });
    }

    // Аптайм должен был вырасти на прошедшее время; не вырос — был перезапуск. Допуск в минуту.
    if (sample.systemUptimeSec + 60 < prev.systemUptimeSec + elapsedSec) {
      if (!gap) {
        incidents.push({ kind: "reboot", from: new Date(sample.createdAt.getTime() - sample.systemUptimeSec * 1000), to: null });
      }
      continue;
    }

    if (!gap && sample.processUptimeSec + 60 < prev.processUptimeSec + elapsedSec) {
      incidents.push({
        kind: "restart",
        from: new Date(sample.createdAt.getTime() - sample.processUptimeSec * 1000),
        to: null
      });
    }
  }

  return incidents;
}

/** Все инциденты, свежие сверху. */
export function buildServerIncidents(samples: TimedHealthSample[], checks: TimedAvailabilityCheck[]) {
  return [...availabilityIncidents(checks), ...healthSampleIncidents(samples)].sort(
    (a, b) => b.from.getTime() - a.from.getTime()
  );
}

export type SeriesPoint = { at: number; value: number | null };

/**
 * Ряд для графика: отрезок [from, to) делится на `buckets` корзин, в каждой — худшее
 * значение (max) или среднее. Пустая корзина — null: на графике это разрыв, а не ноль.
 */
export function bucketSeries(
  points: { at: number; value: number | null }[],
  from: number,
  to: number,
  buckets: number,
  mode: "max" | "min" | "avg" = "max"
): SeriesPoint[] {
  const size = (to - from) / buckets;
  const acc: number[][] = Array.from({ length: buckets }, () => []);

  for (const point of points) {
    if (point.value === null || point.at < from || point.at >= to) {
      continue;
    }

    acc[Math.min(buckets - 1, Math.floor((point.at - from) / size))]!.push(point.value);
  }

  return acc.map((values, index) => {
    const at = Math.round(from + size * index);

    if (!values.length) {
      return { at, value: null };
    }

    if (mode === "avg") {
      return { at, value: values.reduce((sum, value) => sum + value, 0) / values.length };
    }

    return { at, value: mode === "max" ? Math.max(...values) : Math.min(...values) };
  });
}

export type AvailabilitySlot = {
  at: number;
  /** null — в этом интервале проверок не было. */
  status: TimedAvailabilityCheck["status"] | null;
  okCount: number;
  totalCount: number;
};

const STATUS_SEVERITY: Record<TimedAvailabilityCheck["status"], number> = { UNKNOWN: 0, UP: 1, DEGRADED: 2, DOWN: 3 };

/** Полоса доступности: в каждом интервале — худшая проверка (её же доля узлов). */
export function bucketAvailability(checks: TimedAvailabilityCheck[], from: number, to: number, slots: number): AvailabilitySlot[] {
  const size = (to - from) / slots;
  const result: AvailabilitySlot[] = Array.from({ length: slots }, (_, index) => ({
    at: Math.round(from + size * index),
    status: null,
    okCount: 0,
    totalCount: 0
  }));

  for (const check of checks) {
    const time = check.createdAt.getTime();

    if (time < from || time >= to) {
      continue;
    }

    const slot = result[Math.min(slots - 1, Math.floor((time - from) / size))]!;

    if (slot.status === null || STATUS_SEVERITY[check.status] > STATUS_SEVERITY[slot.status]) {
      slot.status = check.status;
      slot.okCount = check.okCount;
      slot.totalCount = check.totalCount;
    }
  }

  return result;
}
