import type { ScreenParams } from '@/navigation';
import { SectionTitleSwitch, SyncPlaceholderScreen } from '@/screens/shell';

/** Route params of `stats.main`; the period and the sort are read again when the page is built (96 §4.3). */
export type StatsMainScreenProps = ScreenParams['stats.main'];

// SYNC-TODO(developer): the statistics page, third version — teacher hours with the Excel file, progress by topic,
// teacher work, one line of AI and bank (docs/spec/95-sync-developer.md §3.6.1). The old page went with its types.
export function StatsMainScreen(_props: StatsMainScreenProps = {}) {
  return <SyncPlaceholderScreen screen="stats.main" titleNode={<SectionTitleSwitch active="stats.main" />} />;
}
