/**
 * What is left of the old statistics screen's pure logic (docs/spec/93-sync-developer.md R1: the views,
 * drill-down, rankings and charts are gone on the site). Only the legacy link params survive here until
 * the developer area rebuilds the page and WP-5 drops `view` / `studentId` from `stats.main`.
 */
// SYNC-TODO(stats): delete with the legacy `stats.main` params (94 WP-5) when the new page lands.

/** The three views of the old screen; the keys are the site's former `?view=` values. */
export const STATS_VIEWS = ["teacher", "teachers", "developer"] as const;
export type StatsView = (typeof STATS_VIEWS)[number];

/**
 * The view and the timeline student a link opened (former site `teacher/statistics/page.tsx`): `view` is
 * "teachers" or "developer", anything else is the progress view; `studentId` filters the timeline of the
 * progress view only.
 */
export function initialStatsState(
  view: string | undefined,
  studentId: string | undefined,
): { view: StatsView; timelineStudentId: string | undefined } {
  const resolved: StatsView = view === "developer" ? "developer" : view === "teachers" ? "teachers" : "teacher";
  const timelineStudentId = resolved === "teacher" && studentId ? studentId : undefined;
  return { view: resolved, timelineStudentId };
}
