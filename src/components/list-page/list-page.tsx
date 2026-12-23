import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';
import { useDockInset, useFloatingInset } from '@/ui';

/**
 * A phone page that IS a virtualised list (the accounts, the journal, the tabs of a student's card). `Screen` pads a
 * page with its own list down to the dock, which ends the rows in a straight cut above the glass, and pins the header
 * over them. With these three pieces the page behaves like every scrolling one: the header leaves with the rows, and
 * the rows run under the dock until the last one stands clear of it. A page whose header stays pinned (tabs) takes
 * `useListPageStyle` alone, with `contentContainerStyle={LIST_PAGE.contentContainerStyle}` on its `Screen`.
 *
 *   <Screen {...LIST_PAGE}>
 *     <FlashList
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
