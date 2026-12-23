/**
 * Mock member `stats` — the developer's statistics, third version (docs/spec/95-sync-developer.md §3.3.1; 96 R32).
 * Role D on every method (a TEACHER → `403 developerRightsRequired`).
 *
 * SYNC-TODO(developer): the three methods and their rules (`src/mock/rules/statistics.ts`) — hours of the teachers with
 * the Excel file, progress by topic, teacher work, AI and bank. Until then they answer `501 notImplemented`.
 */
import type { StatisticsApi } from "@/api/client";

import type { MockContext } from "../context";

export function createStats(ctx: MockContext): StatisticsApi {
  const { auth, errors } = ctx;

  return {
    async getPlatformStatistics() {
      auth.requireDeveloper();
      throw errors.notImplemented("stats.getPlatformStatistics");
    },

    async listStatisticsStudents() {
      auth.requireDeveloper();
      throw errors.notImplemented("stats.listStatisticsStudents");
    },

    async exportTeacherHours() {
      auth.requireDeveloper();
      throw errors.notImplemented("stats.exportTeacherHours");
    },
  };
}
