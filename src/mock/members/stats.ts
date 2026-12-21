/**
 * Mock member `stats` — statistics, a page of the developer panel (docs/spec/93-sync-developer.md C1, §3.3.1;
 * 94 R23). One method since the December sync: `getPlatformStatistics` (pulse, teachers, students at risk,
 * footer; period «Эта неделя / 30 дней»). Role D (a TEACHER → `403 developerRightsRequired`).
 *
 * The four old methods (progress, drill-down, teachers, platform) and their builders are deleted.
 */
import type { StatisticsApi } from "@/api/client";

import type { MockContext } from "../context";

export function createStats(ctx: MockContext): StatisticsApi {
  const { auth, errors } = ctx;

  return {
    async getPlatformStatistics() {
      auth.requireDeveloper();
      // SYNC-TODO(developer): the rules of C1 over the store through `src/domain/platform-statistics.ts`
      // (`statsRanges`, `summarizeHeldLessons`, `buildTeacherRows`, `sortTeacherRows`, `buildRiskList`, `trendOf`,
      // `summarizeAiUsage`); live lessons titled with `ctx.titles.lesson` (93-sync-developer §3.3.1).
      throw errors.notImplemented("stats.getPlatformStatistics");
    },
  };
}
