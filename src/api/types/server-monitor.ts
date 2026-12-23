/**
 * Server state and the external availability monitor of the developer panel's «Статус» tab (owner 14.12.2026).
 * Two independent sources judge the availability, check-host and Globalping (owner 23.12.2026, 98 O7): never one again.
 * Source: docs/spec/93-sync-developer.md §3.1.3, 94 R24, 95-sync-developer.md §3.1.4, 98 R30 (site `lib/server-health.ts`, `lib/availability-check.ts`,
 * `components/server-monitor*.tsx`). Read-only; in the app it is fed by a mock simulation
 * (`src/mock/rules/server-monitor.ts`) — the app never talks to check-host, Globalping or Telegram.
 */
import type { StoredSource } from "@/domain/availability-sources";

import type { IsoDateTime } from "./primitives";

export type { AvailabilitySourceName } from "@/domain/availability-sources";
/** Verdict of one source; `UNKNOWN` — the source itself did not answer, which says nothing about the site. */
export type AvailabilitySourceDto = StoredSource;

export type ServerMetricKey = "cpu" | "memory" | "swap" | "disk" | "rss" | "db" | "eventLoop";
/** UI order of the metric charts. */
export const SERVER_METRIC_ORDER = ["cpu", "memory", "disk", "db", "rss", "eventLoop", "swap"] as const;
export type AvailabilityStatus = "UP" | "DEGRADED" | "DOWN" | "UNKNOWN";
export type TelegramRoute = "direct" | "relay";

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
  /** Longest freeze of the process in 5 min; null — a sample taken before the site measured it. */
  eventLoopMaxMs: number | null;
  /** null = the database did not answer. */
  dbLatencyMs: number | null;
  processUptimeSec: number;
  systemUptimeSec: number;
};

/** One slot of the availability strip: the worst check in it; `status` null = no check. */
export type AvailabilitySlotDto = { status: AvailabilityStatus | null; okCount: number; totalCount: number };

/**
 * A chart window. Every series has `buckets` values (max per bucket, null = no sample — a gap, not zero);
 * bucket i covers [from + i·step, from + (i+1)·step), step = (to − from) / length. Day: 96 buckets (15 min),
 * 144 slots (10 min); week: 84 / 84 (2 h). Series are value arrays (no per-point instants).
 */
export type ServerMonitorPeriodDto = {
  from: IsoDateTime;
  to: IsoDateTime;
  series: Record<ServerMetricKey, (number | null)[]>;
  availability: AvailabilitySlotDto[];
};

export type ServerIncidentDto = {
  kind: "unreachable" | "degraded" | "gap" | "restart" | "reboot";
  from: IsoDateTime;
  /** null = ongoing. */
  to: IsoDateTime | null;
  okCount?: number;
  totalCount?: number;
  ruOk?: number;
  ruTotal?: number;
  abroadOk?: number;
  abroadTotal?: number;
};

/** The video server of the lesson calls: whether it answers and who is in the calls now. */
export type VideoServerStatus = { ok: boolean; latencyMs: number | null; calls: number; people: number };

/** `GET /developer/server-monitor`. */
export type ServerMonitorView = {
  now: IsoDateTime;
  latest: (ServerHealthValues & { at: IsoDateTime; hostname: string }) | null;
  periods: { day: ServerMonitorPeriodDto; week: ServerMonitorPeriodDto };
  /** Newest first, ≤ 30, last 7 days. */
  incidents: ServerIncidentDto[];
  availability: {
    enabled: boolean;
    latest: {
      at: IsoDateTime;
      status: AvailabilityStatus;
      okCount: number;
      totalCount: number;
      ruOk: number;
      ruTotal: number;
      abroadOk: number;
      abroadTotal: number;
      avgMs: number | null;
      error: string | null;
      reportUrl: string | null;
      failures: { node: string; country: string; error: string }[];
      /** What each source saw; [] for a check made before 23.12.2026. The figures above are the sum of those that answered. */
      sources: AvailabilitySourceDto[];
    } | null;
  };
  telegram: {
    configured: boolean;
    routes: TelegramRoute[];
    lastSuccess: { at: IsoDateTime; route: TelegramRoute } | null;
    lastFailure: { at: IsoDateTime; error: string } | null;
  };
  /** null — no video server is configured. */
  video: VideoServerStatus | null;
};
