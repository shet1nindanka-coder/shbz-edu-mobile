import type { ScreenParams } from '@/navigation';
import { SectionTitleSwitch, SyncPlaceholderScreen } from '@/screens/shell';

/** Route params of `stats.main` (the legacy `?view=` / `?studentId=` go with the new page, 94 WP-5). */
export type StatsMainScreenProps = ScreenParams['stats.main'];

/**
 * `stats.main` — the old statistics (views «Прогресс · Учителя · Разработчик», drill-down, charts) is gone
 * on the site (docs/spec/93-sync-developer.md R1); the new one-page statistics (C1) is built by the
 * developer area. The header keeps the panel's page switch so the section stays navigable.
 */
// SYNC-TODO(stats): rebuild the page by 93-sync-developer C1 / §3.5.1; the route params are ignored until then.
export function StatsMainScreen(props: StatsMainScreenProps = {}) {
  return <SyncPlaceholderScreen screen="stats.main" titleNode={<SectionTitleSwitch active="stats.main" />} />;
}
