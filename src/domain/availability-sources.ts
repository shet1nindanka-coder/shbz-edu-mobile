// Ported 1:1 from the site (lib/availability-sources.ts, the pure part) — only the imports differ. Re-port instead of
// hand-editing. Not ported (the network client of Globalping, server only — 98 §12): `globalpingRequest`,
// `parseGlobalpingId`, `globalpingReportUrl`, `isGlobalpingRunning`, `globalpingOutcomes`. `AvailabilitySourceName` and
// `StoredSource` are the API types too (98 R30): `src/api/types/server-monitor.ts` re-exports them.
/*
 * Два независимых источника внешней проверки — чистые правила (тесты: tests/availability-sources.test.ts).
 *
 * 23.12.2026 check-host.net полтора часа отвечал ошибками, а потом принимал проверки и не
 * возвращал результаты: сайт работал, а в Telegram пришло «не открывается». Поэтому сайт
 * одновременно открывают check-host и Globalping (globalping.io: тысячи точек, в России —
 * и домашние провайдеры), а здесь — разбор ответа Globalping и общий вывод по двум.
 */

import {
  MIN_REGION_NODES,
  classifyAvailability,
  hasBrokenRegion,
  summarizeOutcomes,
  type AvailabilityStatusValue,
  type AvailabilitySummary,
  type NodeOutcome
} from "./availability-check";

export type AvailabilitySourceName = "check-host" | "globalping";

export const SOURCE_LABELS: Record<AvailabilitySourceName, string> = {
  "check-host": "check-host",
  globalping: "Globalping"
};

/** Итог одного источника. UNKNOWN — не ответил сам источник, о сайте это ничего не говорит. */
export type SourceResult = {
  source: AvailabilitySourceName;
  status: AvailabilityStatusValue;
  summary: AvailabilitySummary | null;
  reportUrl: string | null;
  error: string | null;
};

/** То же в базе (`AvailabilityCheck.sources`) — без списка узлов: он в `failures`. */
export type StoredSource = {
  source: AvailabilitySourceName;
  status: AvailabilityStatusValue;
  okCount: number;
  totalCount: number;
  error: string | null;
  reportUrl: string | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/**
 * Итог источника по ответам узлов. `requested` — сколько узлов просили (всего и российских).
 * Ответило меньше половины или почти никто из России — источник не дал ответа: успехи приходят
 * раньше таймаутов, и по горстке ответов сайт выглядел бы лучше, чем есть.
 */
export function sourceResult(
  source: AvailabilitySourceName,
  outcomes: NodeOutcome[],
  requested: { total: number; ru: number },
  reportUrl: string | null
): SourceResult {
  const summary = summarizeOutcomes(outcomes);
  const status = classifyAvailability(summary);
  let error: string | null = null;

  if (!summary.totalCount) {
    error = "узлы не вернули результатов";
  } else if (status === "UNKNOWN" || summary.totalCount * 2 < requested.total) {
    error = `ответило мало узлов: ${summary.totalCount} из ${requested.total}`;
  } else if (requested.ru >= MIN_REGION_NODES && summary.ruTotal < MIN_REGION_NODES) {
    error = `ответило мало российских узлов: ${summary.ruTotal} из ${requested.ru}`;
  }

  return { source, status: error ? "UNKNOWN" : status, summary, reportUrl, error };
}

export function failedSource(source: AvailabilitySourceName, error: string): SourceResult {
  return { source, status: "UNKNOWN", summary: null, reportUrl: null, error };
}

/**
 * Откуда открывать: 5 домашних и мобильных провайдеров России (как у учеников), 3 российских
 * дата-центра и 7 стран. Стоит 15 проверок из 250 в час без ключа: раз в 10 минут — 90.
 */
const GLOBALPING_LOCATIONS = [
  { country: "RU", tags: ["eyeball-network"], limit: 5 },
  { country: "RU", tags: ["datacenter-network"], limit: 3 },
  ...["DE", "NL", "FI", "GB", "PL", "TR", "US"].map((country) => ({ country, limit: 1 }))
];

export const GLOBALPING_REQUESTED = {
  total: GLOBALPING_LOCATIONS.reduce((sum, location) => sum + location.limit, 0),
  ru: GLOBALPING_LOCATIONS.filter((location) => location.country === "RU").reduce((sum, location) => sum + location.limit, 0)
};

function mergeSummaries(summaries: AvailabilitySummary[]): AvailabilitySummary {
  const sum = (pick: (summary: AvailabilitySummary) => number) => summaries.reduce((acc, summary) => acc + pick(summary), 0);
  const timed = summaries.filter((summary) => summary.avgMs !== null && summary.okCount > 0);
  const weight = timed.reduce((acc, summary) => acc + summary.okCount, 0);

  return {
    okCount: sum((summary) => summary.okCount),
    totalCount: sum((summary) => summary.totalCount),
    ruOk: sum((summary) => summary.ruOk),
    ruTotal: sum((summary) => summary.ruTotal),
    abroadOk: sum((summary) => summary.abroadOk),
    abroadTotal: sum((summary) => summary.abroadTotal),
    avgMs: weight ? Math.round(timed.reduce((acc, summary) => acc + (summary.avgMs as number) * summary.okCount, 0) / weight) : null,
    failures: summaries.flatMap((summary) => summary.failures)
  };
}

/**
 * Общий вывод. Не ответивший источник не участвует — его сбой тревоги не вызывает. Ответили оба
 * и разошлись:
 *  - хуже — «недоступен» или целиком отвалился регион → «частично»: узлы назвали настоящие
 *    ошибки соединения, и так выглядит сбой у части провайдеров (дата-центры сайт видят, дома — нет);
 *  - хуже — просто несколько узлов, а второй источник открывает → «доступен».
 * Числа — по всем ответившим, разбивка по источникам хранится рядом.
 */
export function combineSources(results: SourceResult[]): {
  status: AvailabilityStatusValue;
  summary: AvailabilitySummary | null;
  reportUrl: string | null;
  error: string | null;
} {
  const judged = results.flatMap((result) =>
    result.status !== "UNKNOWN" && result.summary ? [{ ...result, summary: result.summary }] : []
  );

  if (!judged.length) {
    return {
      status: "UNKNOWN",
      summary: null,
      reportUrl: null,
      error: results.map((result) => `${SOURCE_LABELS[result.source]}: ${result.error ?? "нет ответа"}`).join("; ")
    };
  }

  const bad = judged.filter((result) => result.status !== "UP");
  const status: AvailabilityStatusValue = !bad.length
    ? "UP"
    : judged.every((result) => result.status === "DOWN")
      ? "DOWN"
      : bad.length === judged.length || bad.some((result) => result.status === "DOWN" || hasBrokenRegion(result.summary))
        ? "DEGRADED"
        : "UP";
  // При сбое полезнее отчёт того источника, который его увидел.
  const report = (status === "UP" ? judged : bad).find((result) => result.reportUrl);

  return {
    status,
    summary: mergeSummaries(judged.map((result) => result.summary)),
    reportUrl: report?.reportUrl ?? null,
    error: null
  };
}

export function toStoredSources(results: SourceResult[]): StoredSource[] {
  return results.map(({ source, status, summary, error, reportUrl }) => ({
    source,
    status,
    okCount: summary?.okCount ?? 0,
    totalCount: summary?.totalCount ?? 0,
    error,
    reportUrl
  }));
}

const STATUSES: AvailabilityStatusValue[] = ["UP", "DEGRADED", "DOWN", "UNKNOWN"];

/** Из базы: у проверок до 23.12.2026 источников нет — пустой список. */
export function parseStoredSources(raw: unknown): StoredSource[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw.flatMap((item): StoredSource[] => {
    const data = asRecord(item);
    const status = STATUSES.find((value) => value === data?.status);

    if (!data || !status || (data.source !== "check-host" && data.source !== "globalping")) {
      return [];
    }

    return [
      {
        source: data.source,
        status,
        okCount: typeof data.okCount === "number" ? data.okCount : 0,
        totalCount: typeof data.totalCount === "number" ? data.totalCount : 0,
        error: typeof data.error === "string" ? data.error : null,
        reportUrl: typeof data.reportUrl === "string" && data.reportUrl.startsWith("https://") ? data.reportUrl : null
      }
    ];
  });
}

/** «check-host: 20 из 20 · Globalping: нет ответа» — для Telegram. */
export function sourcesLine(sources: StoredSource[]) {
  return sources
    .map((item) => `${SOURCE_LABELS[item.source]}: ${item.status === "UNKNOWN" ? `нет ответа${item.error ? ` (${item.error})` : ""}` : `${item.okCount} из ${item.totalCount}`}`)
    .join(" · ");
}
