import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View, type ScrollViewInstance, type StyleProp, type ViewStyle } from 'react-native';

import { makeStyles, useTheme } from '@/theme';

import { Card } from './card';
import { setPinnedFooterInset } from './dock-inset';
import { useNavigationFocused } from './internal/close-on-blur';
import { useKeyboardShown } from './internal/keyboard';
import { useHiddenEdges } from './internal/use-hidden-edges';
import { useScrollViewTop } from './tab-again';

export type PanelsProps = {
  children?: ReactNode;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * The tablet layout of a screen (docs/design/glass-over-paper.md §1 rule 7, §7): its `Panel`s stand side
 * by side and run the full height down to the dock — a list on the left, the content of the selected
 * item on the right — so a tablet screen is never half empty. On a phone the same panels are ordinary
 * cards stacked in the page.
 *
 * Use it inside `<Screen scroll={!theme.tablet} maxWidth="full">`: on a tablet the page itself does not
 * scroll, every panel scrolls its own content.
 */
export function Panels({ children, testID, style }: PanelsProps) {
  const styles = useStyles();
  return (
    <View testID={testID} style={[styles.panels, style]}>
      {children}
    </View>
  );
}

export type PanelProps = {
  children?: ReactNode;
  /** Share of the row's width on a tablet (`flex`). Default 1. */
  weight?: number;
  /** Inner padding of the card. Default on; switch off for a panel of rows (they bring their own). */
  padded?: boolean;
  /** Fixed node above the scrolling content of a tablet panel (a title row, a filter). */
  header?: ReactNode;
  /** Fixed node under the scrolling content of a tablet panel (the main action). */
  footer?: ReactNode;
  /** Leave the panel out on a phone (a detail that a phone opens as a pushed screen or a sheet). */
  tabletOnly?: boolean;
  /**
   * Pad the fixed header and footer like the card even when `padded` is off (a panel of rows with a title
   * above them). Default: they follow `padded`.
   */
  edges?: boolean;
  /** The scroller of a tablet panel: a list scrolls a row into view through it. */
  scrollRef?: Ref<ScrollViewInstance>;
  /** Pull-to-refresh of a tablet panel (the page itself does not scroll there): pass both to enable. */
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Name of a panel without a visible title, for a screen reader; its content stays reachable (98 R4). */
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
};

/**
 * One panel of `Panels`: a card. On a tablet it takes its share of the row, stretches to the dock and
 * scrolls its own content (with an optional fixed header and footer); on a phone it is a plain card.
 *
 * A hairline divides the content from a fixed part only while some of it is hidden there: a panel that fits stays clean,
 * and one that does not says that it scrolls.
 */
export function Panel({
  children,
  weight = 1,
  padded = true,
  header,
  footer,
  tabletOnly = false,
  edges = false,
  scrollRef,
  refreshing,
  onRefresh,
  accessibilityLabel,
  testID,
  style,
  contentStyle,
}: PanelProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { above, below, handlers } = useHiddenEdges();
  const scroller = useScrollViewTop(scrollRef);
  // The footer of a tablet panel stands on the dock as a page's own one does (`Screen`): the window of a call lay on the teacher's marks.
  const fixed = theme.tablet && Boolean(footer);
  const inFront = useNavigationFocused();
  const lifted = useKeyboardShown(fixed);
  const [owner] = useState(() => ({}));
  const [footerHeight, setFooterHeight] = useState(0);
  const pinned = fixed && inFront && !lifted && footerHeight > 0 ? footerHeight + theme.space.xxs : 0;
  useEffect(() => setPinnedFooterInset(owner, pinned), [owner, pinned]);
  useEffect(() => () => setPinnedFooterInset(owner, 0), [owner]);
  if (!theme.tablet) {
    if (tabletOnly) return null;
    return (
      <Card padded={padded} accessibilityLabel={accessibilityLabel} testID={testID} style={[styles.phone, style]}>
        {header}
        <View style={[styles.phoneContent, contentStyle]}>{children}</View>
        {footer}
      </Card>
    );
  }
  const padding = padded ? theme.space.card : 0;
  const edge = edges ? theme.space.card : padding;
  // A part of the content's own top padding stands with the fixed header: nothing moves, and scrolled content is cut at a
  // distance from the title and not right under its letters.
  const ownTop = StyleSheet.flatten(contentStyle)?.paddingTop;
  const contentTop = typeof ownTop === 'number' ? ownTop : theme.space.md;
  const underHeader = Math.min(theme.space.sm, contentTop);
  return (
    <Card padded={false} accessibilityLabel={accessibilityLabel} testID={testID} style={[styles.tablet, { flex: weight }, style]}>
      {header ? (
        <View style={{ paddingHorizontal: edge, paddingTop: edge, paddingBottom: underHeader }}>
          {header}
          {above ? <View style={[styles.line, styles.lineUnder]} testID="panel-line-header" /> : null}
        </View>
      ) : null}
      <ScrollView
        {...handlers}
        ref={scroller}
        style={styles.scroll}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={Boolean(refreshing)}
              onRefresh={onRefresh}
              tintColor={theme.colors.accentSolid}
              colors={[theme.colors.accentSolid]}
              progressBackgroundColor={theme.colors.cardBg}
            />
          ) : undefined
        }
        contentContainerStyle={[
          styles.scrollContent,
          // A panel of rows (`padded={false}`) has no gap between them: the hairlines separate the rows.
          padded ? styles.spaced : null,
          {
            paddingHorizontal: padding,
            paddingTop: padded ? padding : theme.space.sm,
            paddingBottom: footer ? theme.space.md : padded ? padding : theme.space.sm,
          },
          contentStyle,
          header ? { paddingTop: contentTop - underHeader } : null,
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      {footer ? (
        <View onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)} style={{ paddingHorizontal: edge, paddingTop: theme.space.md, paddingBottom: edge }}>
          {below ? <View style={[styles.line, styles.lineOver]} testID="panel-line-footer" /> : null}
          {footer}
        </View>
      ) : null}
    </Card>
  );
}

const useStyles = makeStyles((t) => ({
  panels: t.tablet ? { flex: 1, minHeight: 0, flexDirection: 'row', alignItems: 'stretch', gap: t.space.lg } : { gap: t.space.block },
  phone: { gap: t.space.md },
  phoneContent: { gap: t.space.md },
  tablet: { minWidth: 0, minHeight: 0, overflow: 'hidden' },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  spaced: { gap: t.space.md },
  // Over the edge, not a border: the line comes and goes without moving anything.
  line: { position: 'absolute', left: 0, right: 0, height: t.borders.hairline, backgroundColor: t.colors.line, pointerEvents: 'none' },
  lineUnder: { bottom: 0 },
  lineOver: { top: 0 },
}));
