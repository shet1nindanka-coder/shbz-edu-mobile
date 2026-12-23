// Ported 1:1 from the site (lib/availability-check.ts, the pure part) — only the imports differ. Area-only file of
// the developer area (94 R27): the mock's manual availability check and the periodic synthetic checks classify
// their node outcomes with it. Not ported (check-host client and Telegram alerts, server only — 93-sync-developer
// §3.6, 94 R29): `parseCheckHostRequest`, `shortNodeName`, `nodeOutcomes`, `pendingNodeCount`,
// `nextIncidentState` and its state, `BAD_CHECKS_TO_ALERT`, `formatAvailabilityAlert`, `pickCheckNodes`.

/*
 * Внешний монитор доступности — чистые правила (тесты: tests/availability-check.test.ts).
 *
 * Сам сервер не может заметить, что до него не доходят запросы: изнутри всё в порядке.
 * 8–13.12.2026 сайт четыре дня почти не открывался ни из России, ни из-за рубежа, а узнали
 * об этом от учеников. Поэтому раз в 10 минут сервер просит check-host.net и Globalping открыть
 * сайт из России и из-за границы (lib/availability-monitor-job.ts), а здесь — разбор ответа
 * check-host, оценка и решение, когда писать в Telegram. Globalping и общий вывод по двум
 * источникам — lib/availability-sources.ts.
 */

export type AvailabilityStatusValue = "UP" | "DEGRADED" | "DOWN" | "UNKNOWN";

export type NodeOutcome = {
  node: string;
  country: string;
  /** Сервер ответил хоть каким-то HTTP-кодом ниже 500. */
  ok: boolean;
  timeMs: number | null;
  /** Причина неудачи: «Connection timed out», «HTTP 502». */
  error: string | null;
};

export type AvailabilitySummary = {
  okCount: number;
  totalCount: number;
  ruOk: number;
  ruTotal: number;
  abroadOk: number;
  abroadTotal: number;
  avgMs: number | null;
  failures: { node: string; country: string; error: string }[];
};

/** Меньше узлов ответило — судить не по чему (сбой самого источника). */
export const MIN_NODES_FOR_VERDICT = 5;
/** Доля успешных узлов: от неё — «доступен», ниже — «частично». */
export const UP_RATIO = 0.85;
/** Ниже этой доли — «недоступен». Регион (Россия / за границей) ниже неё — «частично». */
export const DOWN_RATIO = 0.5;
/** Регион оценивается отдельно, только если в нём столько узлов. */
export const MIN_REGION_NODES = 3;

export function summarizeOutcomes(outcomes: NodeOutcome[]): AvailabilitySummary {
  const ru = outcomes.filter((outcome) => outcome.country === "ru");
  const abroad = outcomes.filter((outcome) => outcome.country !== "ru");
  const okTimes = outcomes.filter((outcome) => outcome.ok && outcome.timeMs !== null).map((outcome) => outcome.timeMs as number);

  return {
    okCount: outcomes.filter((outcome) => outcome.ok).length,
    totalCount: outcomes.length,
    ruOk: ru.filter((outcome) => outcome.ok).length,
    ruTotal: ru.length,
    abroadOk: abroad.filter((outcome) => outcome.ok).length,
    abroadTotal: abroad.length,
    avgMs: okTimes.length ? Math.round(okTimes.reduce((sum, time) => sum + time, 0) / okTimes.length) : null,
    failures: outcomes
      .filter((outcome) => !outcome.ok)
      .map((outcome) => ({ node: outcome.node, country: outcome.country, error: outcome.error ?? "" }))
  };
}

function regionBroken(ok: number, total: number) {
  return total >= MIN_REGION_NODES && ok / total < DOWN_RATIO;
}

/** Россия или заграница не открывает сайт целиком — даже если в сумме узлов много. */
export function hasBrokenRegion(summary: AvailabilitySummary) {
  return regionBroken(summary.ruOk, summary.ruTotal) || regionBroken(summary.abroadOk, summary.abroadTotal);
}

/**
 * UP — открылось почти везде; DOWN — меньше чем с половины узлов; DEGRADED — между ними
 * или когда целиком отвалился один регион (Россия или заграница), даже если в сумме много.
 */
export function classifyAvailability(summary: AvailabilitySummary): AvailabilityStatusValue {
  if (summary.totalCount < MIN_NODES_FOR_VERDICT) {
    return "UNKNOWN";
  }

  const ratio = summary.okCount / summary.totalCount;

  if (ratio < DOWN_RATIO) {
    return "DOWN";
  }

  if (ratio < UP_RATIO || hasBrokenRegion(summary)) {
    return "DEGRADED";
  }

  return "UP";
}
