import { useWindowDimensions } from 'react-native';

import { WIDE_TABLET_MIN_WIDTH } from '@/theme';

/**
 * Whether the window is a wide tablet's (`WIDE_TABLET_MIN_WIDTH`): an iPad on its side, not one held upright and not a half of the screen.
 * The window changes while a page is open (a turn, another app beside it): what depends on this must be the same tree restyled, or what
 * the person has begun is mounted anew and lost (docs/design/glass-over-paper.md §5, «The window became wider or narrower»).
 */
export function useWideTablet(): boolean {
  return useWindowDimensions().width >= WIDE_TABLET_MIN_WIDTH;
}
