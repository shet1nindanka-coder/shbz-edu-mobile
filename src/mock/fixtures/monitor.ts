/**
 * The server-monitor slice of a fresh dataset (93-sync-developer §3.3.3, §3.4): the scripted incidents of the last
 * week and the Telegram alert channel, as absolute instants derived from the seed. Everything else the panel's
 * «Сервер» card shows (samples, periodic availability checks) is computed from the mock clock by
 * `src/mock/rules/server-monitor.ts`; whether checks are on and Telegram is configured are mock controls.
 *
 * The longest freeze of the process (`eventLoopMaxMs`, 95-sync-developer §3.3.3) needs no fact of its own: 40–180 ms of the
 * rule's seeded noise, and one sample of 2 600 ms inside the degraded window below — the same bad half an hour.
 */
import { DAY_MS, HOUR_MS } from "@/domain/moscow-time";

import type { MockMonitor } from "../store/schema";
import type { FixtureBuilder } from "./builder";

export function buildMockMonitor(b: FixtureBuilder): MockMonitor {
  return {
    script: {
      // A 40-minute hole in the health samples two days ago (the server was down).
      gapAt: b.rel(-2 * DAY_MS),
      // The process restarted 26 hours ago: uptime counts from here.
      restartAt: b.rel(-26 * HOUR_MS),
      // Unreachable for 20 minutes four days ago, degraded for 30 minutes yesterday.
      unreachableAt: b.rel(-4 * DAY_MS),
      degradedAt: b.rel(-DAY_MS),
    },
    // No manual check yet: the latest result is the periodic one (the journal's manual check of yesterday falls
    // into an UP slot, which the synthetic check of that slot already shows).
    checks: [],
    // The last test message went out directly three hours ago; no failure on record.
    telegram: { routes: ["direct", "relay"], lastSuccess: { at: b.rel(-3 * HOUR_MS), route: "direct" }, lastFailure: null },
  };
}
