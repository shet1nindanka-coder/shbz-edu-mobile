import { useEffect, useRef } from 'react';

import type { ScreenId } from '@/api/types';
import { useRole } from '@/providers/session-provider';

import { hrefFor, type AppLink } from './routes';
import { onSectionOpened } from './section-opened';

/**
 * `onOpened` runs when `screen` — the first page of a section, the one that calls the hook — was opened by the dock, a link or «На главную»
 * from another page; «Назад» says nothing. It runs before the page is in front, and also while something lies over it: that is what it is for.
 */
export function useSectionOpened(screen: ScreenId, onOpened: () => void): void {
  const role = useRole();
  const pathname = role === null ? null : (hrefFor({ screen } as AppLink, role)?.pathname ?? null);
  const latest = useRef(onOpened);
  useEffect(() => {
    latest.current = onOpened;
  });
  useEffect(() => (pathname === null ? undefined : onSectionOpened(pathname, () => latest.current())), [pathname]);
}
