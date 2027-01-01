import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';
import { useDockInset, useFloatingInset, useTabAgain } from '@/ui';

/**
 * A phone page that IS a virtualised list (the accounts, the journal, the tabs of a student's card). `Screen` pads a
 * page with its own list down to the dock, which ends the rows in a straight cut above the glass, and pins the header
 * over them. With these pieces the page behaves like every scrolling one: the header leaves with the rows, and
 * the rows run under the dock until the last one stands clear of it. A page whose header stays pinned (tabs) takes
 * `useListPageStyle` alone, with `contentContainerStyle={LIST_PAGE.contentContainerStyle}` on its `Screen`.
 *
 *   <Screen {...LIST_PAGE}>
 *     <FlashList
 *       ref={useListTop<FlashListRef<Row>>()}
 *       ListHeaderComponent={<><ListPageHeader><ShellAppBar … /></ListPageHeader>{toolbar}</>}
 *       contentContainerStyle={useListPageStyle()}
 *     />
 *   </Screen>
 */
export const LIST_PAGE = {
  scroll: false,
  padded: false,
  bottomInset: false,
  // The header is a part of the content here, and a header never animates.
  enter: false,
  // The room for the dock is inside the list (`useListPageStyle`), not under it.
  contentContainerStyle: { paddingBottom: 0 },
} as const;

/** Paddings of such a list: the page gutters, and at the end the dock (or the home indicator) and the window of a call. */
export function useListPageStyle(): { paddingHorizontal: number; paddingBottom: number } {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const dock = useDockInset();
  const floating = useFloatingInset();
  return { paddingHorizontal: theme.space.gutter, paddingBottom: theme.space.pageBottom + (dock > 0 ? dock : insets.bottom) + floating };
}

/** What a `FlashList` can do, as far as this file needs it. */
type ScrollableList = { scrollToOffset: (params: { offset: number; animated?: boolean }) => unknown };

/**
 * The ref of such a list: a second press on the lit item of the dock brings it to its top, the header with it, as every scrolling
 * `Screen` does (`tab-again`). `list` — the ref the page has already.
 */
export function useListTop<T extends ScrollableList>(list?: RefObject<T | null>): RefObject<T | null> {
  const own = useRef<T>(null);
  const ref = list ?? own;
  const reducedMotion = useReducedMotion();
  useTabAgain(() => void ref.current?.scrollToOffset({ offset: 0, animated: !reducedMotion }));
  return ref;
}

/** The cards of another filter are laid out by then. */
const LAID_OUT_MS = 300;

/**
 * `maintainVisibleContentPosition` of a list with its own filter in the header. A `FlashList` keeps the row that is seen first in its place when the rows
 * change: right while new ones come on top, wrong when he asks for others — the ✕ of a search carried the journal to where that one entry stands among
 * hundreds, and the field was gone (round 9). `filter` — the filter as one key, `pending` — its rows are on their way.
 */
export function useKeepsPlace(filter: string, pending: boolean): { disabled: boolean } {
  const [drawn, setDrawn] = useState(filter);
  useEffect(() => {
    if (pending || drawn === filter) return;
    const timer = setTimeout(() => setDrawn(filter), LAID_OUT_MS);
    return () => clearTimeout(timer);
  }, [drawn, filter, pending]);
  return { disabled: drawn !== filter };
}

/**
 * The screen header as the first thing of the list. It pads the gutters and the status bar itself; the list has
 * padded the first already, and a `Screen` without a header the second — both are taken back.
 */
export function ListPageHeader({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return <View style={[styles.header, { marginTop: -insets.top }]}>{children}</View>;
}

const useStyles = makeStyles((t) => ({
  header: { marginHorizontal: -t.space.gutter },
}));
