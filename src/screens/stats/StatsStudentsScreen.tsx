import type { ScreenParams } from '@/navigation';
import { SyncPlaceholderScreen } from '@/screens/shell';

export type StatsStudentsScreenProps = ScreenParams['stats.students'] & {
  /** Back to the statistics this page lies over, or to a fresh one when a link opened it (the route decides). */
  onBack: () => void;
};

// SYNC-TODO(developer): «Прогресс учеников» — search, the students of a topic, «Требуют внимания», the journey sheet,
// `onBack` in the header (docs/spec/95-sync-developer.md §3.6.2). Open it from `stats.main` with `nav.push`, not
// `nav.open`: that one goes through the bare statistics page and loses the period (96 R33).
export function StatsStudentsScreen(_props: StatsStudentsScreenProps) {
  return <SyncPlaceholderScreen screen="stats.students" detail />;
}
