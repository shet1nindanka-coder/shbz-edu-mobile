import type { ReactNode } from 'react';

import type { ScreenId } from '@/api/types';
import { useI18n } from '@/i18n';
import { EmptyState, Screen } from '@/ui';

import { DetailAppBar } from './DetailAppBar';
import { ShellAppBar } from './ShellAppBar';
import { screenTitle } from './screen-titles';

export type SyncPlaceholderScreenProps = {
  /** The screen this placeholder stands for: gives the header title. */
  screen: ScreenId;
  /** A pushed screen (a «‹ back» header) instead of a section root. */
  detail?: boolean;
  /** Header controls of a section root (a segment switch), so the section stays navigable. */
  aside?: ReactNode;
  /** Replaces the title text (`SectionTitleSwitch`). */
  titleNode?: ReactNode;
};

/**
 * A screen of the site sync that its area has not built yet (docs/spec/92-sync-contract.md §6): the route,
 * the dock item and the links already work; the body says the section is coming. Every use carries a
 * `// SYNC-TODO(<area>)` and disappears when the area ships the screen.
 */
export function SyncPlaceholderScreen({ screen, detail = false, aside, titleNode }: SyncPlaceholderScreenProps) {
  const { m } = useI18n();
  const title = screenTitle(screen, m.shell.tabs);
  return (
    <Screen
      header={
        detail ? (
          <DetailAppBar title={title} backTitle={title} aside={aside} />
        ) : (
          <ShellAppBar title={title} titleNode={titleNode} aside={aside} />
        )
      }
      testID={`sync-placeholder-${screen}`}
    >
      <EmptyState title={m.shell.placeholder.title} hint={m.shell.placeholder.hint} />
    </Screen>
  );
}
