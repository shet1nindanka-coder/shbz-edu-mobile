import { useEffect, useState, type ReactNode, type Ref } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { makeStyles, useTheme } from '@/theme';

import { setPinnedFooterInset, useDockInset, useFloatingInset } from './dock-inset';
import { useNavigationFocused } from './internal/close-on-blur';
import { useKeyboardCoversHomeIndicator, useKeyboardShown } from './internal/keyboard';
import { WholeEntrance, cascadeBlocks, contentGapOf } from './internal/screen-entrance';
import { PageGlow, StatusStrip } from './page-glow';
import { useScrollViewTop } from './tab-again';
import { useWindowContentTop } from './window-insets';

export type ScreenProps = {
  children?: ReactNode;
  /**
   * The screen header — a `ScreenHeader` (it pads the status-bar inset itself). In a scrolling screen it
   * is the first thing of the scrolled content and leaves with it; with `scroll={false}` it stays on top.
   */
  header?: ReactNode;
  /** Fixed node under the content (sticky action bar). It sits above the dock and gets the bottom inset. */
  footer?: ReactNode;
  /** Scrollable content (default). Pass `false` for screens that own a list (FlashList). */
  scroll?: boolean;
  /** Apply the gutters (16; 24 on a tablet) and the page bottom padding. Default on. */
  padded?: boolean;
  /** Pull-to-refresh: pass both to enable. */
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Lift the content above the keyboard. Default on. */
  keyboardAvoiding?: boolean;
  /** Pad the home-indicator inset at the bottom when there is no dock. Default on. */
  bottomInset?: boolean;
  /** Leave room for the floating dock. Default on; switch off on screens shown without it (overlays). */
  dock?: boolean;
  /** Kept for the callers of the previous design: every screen has the page glow now. */
  glow?: 'dashboard' | 'login';
  /** Width of the centred content column: a number (default 720) or `full` — the whole window (tablet panels). */
  maxWidth?: number | 'full';
  /**
   * The page entrance (docs/spec/93-sync-shell.md §2.15, the site's `.ui-page`). Default on: each top-level
   * block of the content fades and rises in a cascade when it first mounts (a scrolling screen; one that does
   * not scroll enters as one block, its blocks share the height), never again on a re-render; skeletons,
   * failures, sheets and dialogs stay out of it. The header never animates. `false` for a screen that must
   * appear at once. Keep it constant for a screen: switching it remounts the content.
   */
  enter?: boolean;
  scrollRef?: Ref<ScrollViewInstance>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

/**
 * Screen scaffold: grey page with the glow at the top, safe areas, scrolling, pull-to-refresh, keyboard
 * avoidance and the room for the floating dock. Every screen renders inside one. A second press on the lit item of the dock brings
 * a scrolling one to its top (`tab-again`).
 */
export function Screen({
  children,
  header,
  footer,
  scroll = true,
  padded = true,
  refreshing,
  onRefresh,
  keyboardAvoiding = true,
  bottomInset = true,
  dock = true,
  maxWidth = 720,
  enter = true,
  scrollRef,
  contentContainerStyle,
  testID,
  style,
}: ScreenProps) {
  const theme = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const contentTop = useWindowContentTop();
  const dockInset = useDockInset();
  const windowInset = useFloatingInset();
  const scroller = useScrollViewTop(scrollRef);
  // Tablet panels run down to the dock and scroll inside: the window lies over them and is dragged aside. Its height
  // taken from them would leave half of the screen empty (glass-over-paper §1.7).
  const floatingInset = theme.tablet && !scroll ? 0 : windowInset;
  // While the keyboard is up (iOS) it covers the home indicator and the dock: the footer sits on the keys,
  // not on an empty strip above them.
  const keyboardShown = useKeyboardCoversHomeIndicator(Boolean(footer) && keyboardAvoiding);
  const underDock = dock && dockInset > 0;
  const edge = underDock ? dockInset : bottomInset ? insets.bottom : 0;
  // A pinned footer stays where it is: lifted above the window it would leave a phone no room for the page.
  const footerInset = keyboardShown ? 0 : edge;
  // The window of a call keeps off the footer of the screen in front (`usePinnedFooterInset`). Lifted by the keyboard it is no
  // longer at the bottom.
  const inFront = useNavigationFocused();
  const lifted = useKeyboardShown(Boolean(footer));
  const [owner] = useState(() => ({}));
  const [footerHeight, setFooterHeight] = useState(0);
  const pinned = footer && inFront && !lifted ? footerHeight - footerInset : 0;
  useEffect(() => setPinnedFooterInset(owner, pinned), [owner, pinned]);
  useEffect(() => () => setPinnedFooterInset(owner, 0), [owner]);
  // The window of a call floats above the dock: its room comes on top, so nothing of the page stays hidden behind it.
  const bottom = (footer ? 0 : edge) + floatingInset;
  const column: ViewStyle = { width: '100%', maxWidth: maxWidth === 'full' ? undefined : maxWidth, alignSelf: 'center' };
  const gutter: ViewStyle | null = padded ? { paddingHorizontal: theme.space.gutter } : null;
  const padding: ViewStyle = padded
    ? {
        // The header brings its own top padding (status bar + gap); a screen without one starts at the page top.
        paddingTop: header ? 0 : theme.space.pageTop,
        // A page that does not scroll (tablet panels, a screen that owns a list) ends right above the dock.
        paddingBottom: (scroll ? theme.space.pageBottom : theme.space.xxs) + bottom,
        gap: theme.space.block,
      }
    : { paddingBottom: bottom };

  const content = scroll ? (
    <ScrollView
      ref={scroller}
      style={styles.flex}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      // On web any scroll event counts as a drag, including the browser scrolling a focused input into
      // view, which would blur it again.
      keyboardDismissMode={Platform.select({ ios: 'interactive', android: 'on-drag', default: 'none' })}
      showsVerticalScrollIndicator={false}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={Boolean(refreshing)}
            onRefresh={onRefresh}
            tintColor={theme.colors.accentSolid}
            colors={[theme.colors.accentSolid]}
            progressBackgroundColor={theme.colors.cardBg}
            progressViewOffset={insets.top}
          />
        ) : undefined
      }
    >
      {header ? <View style={column}>{header}</View> : null}
      <View style={[styles.grow, column, gutter, padding, contentContainerStyle]}>
        {enter ? cascadeBlocks(children, contentGapOf([padding, contentContainerStyle])) : children}
      </View>
    </ScrollView>
  ) : (
    <>
      {header ? <View style={column}>{header}</View> : null}
      {enter ? (
        <WholeEntrance style={[styles.flex, column, gutter, padding, contentContainerStyle]}>{children}</WholeEntrance>
      ) : (
        <View style={[styles.flex, column, gutter, padding, contentContainerStyle]}>{children}</View>
      )}
    </>
  );

  const body = (
    <>
      {content}
      {footer ? (
        <View
          onLayout={(event) => setFooterHeight(event.nativeEvent.layout.height)}
          style={[styles.footer, { paddingBottom: theme.space.md + footerInset }]}
        >
          {/* The gutter sits INSIDE the column, as on the content: on a window wider than the column both
              boxes are `maxWidth` including the gutter, so the footer lines up with the cards above it. */}
          <View style={[column, styles.footerColumn]}>{footer}</View>
        </View>
      ) : null}
    </>
  );

  return (
    <View testID={testID} style={[styles.root, { paddingTop: header ? 0 : insets.top }, style]}>
      <PageGlow />
      {keyboardAvoiding ? (
        // `padding` is measured against the real overlap, so it is also right on Android, where an
        // edge-to-edge window no longer resizes for the keyboard. The browser handles it on web.
        // The offset is what sits between the top of the window and this screen's content box (the offline
        // strip): the view measures itself against its parent and would otherwise leave that much of the
        // screen behind the keyboard.
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
          keyboardVerticalOffset={contentTop}
        >
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
      {/* The header scrolls away with the content; this strip keeps scrolled text out from under the clock. It is the
          page itself once more — its colour and its glow at the same place — with a soft lower edge, and it is always there:
          at rest nothing lies under it, and a fast flick does not outrun it. */}
      {header && scroll && insets.top > 0 ? <StatusStrip height={insets.top} testID="status-strip" /> : null}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.pageBg },
  flex: { flex: 1 },
  grow: { flexGrow: 1 },
  scrollContent: { flexGrow: 1 },
  footer: {
    paddingTop: t.space.md,
    backgroundColor: t.colors.pageBg,
    borderTopWidth: t.borders.hairline,
    borderTopColor: t.colors.line,
  },
  footerColumn: { paddingHorizontal: t.space.gutter },
}));
