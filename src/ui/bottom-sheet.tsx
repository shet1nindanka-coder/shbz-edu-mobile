import { createContext, use, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { factsOf, lineWidth, titleLines } from '@/domain/keep-together';
import { WIDE_TABLET_MIN_WIDTH, makeStyles, useTheme } from '@/theme';

import { accessibilityLabelOf } from './a11y';
import { SurfaceScope } from './card';
import { FactLine } from './fact-line';
import { effectiveFontScale } from './font-scale';
import { Glass } from './glass';
import { Icon } from './icon';
import { IconButton } from './icon-button';
import { MODAL_ORIENTATIONS, absoluteFill } from './internal/layout';
import { useDismissKeyboardWhen, useKeyboardCoversHomeIndicator } from './internal/keyboard';
import { useCloseOnBlur, useNavigationFocused } from './internal/close-on-blur';
import { easing } from './internal/motion';
import { PressableScale } from './internal/pressable-scale';
import { OverlayCoverSlot, coveredAccessibilityProps, useOverlayCovered } from './overlay-cover';
import { Text } from './text';
import { useWindowInsets } from './window-insets';
import { markNoEnter } from './internal/no-enter';
import { useHiddenEdges } from './internal/use-hidden-edges';

export type BottomSheetProps = {
  visible: boolean;
  /** Asked to close: backdrop tap, back button / Esc, drag down, close button. */
  onClose: () => void;
  /** Accessible name of the backdrop and of the close button, e.g. "Закрыть". */
  closeLabel: string;
  /** Title row (17 / 700; 20 on a tablet). The name of a lesson that does not fit one line breaks at its dot by itself (`titleLines`). */
  title?: string;
  /**
   * The most lines the title may take; default 2, 3 when it breaks at its dot. For a sheet whose title is the only whole copy of a name («Показательные и
   * логарифмические уравнения и неравенства»): there it is read to its end.
   */
  titleLinesMax?: number;
  /**
   * The sheet shows something further in, and this leads back in the same window: the link «‹ Назад» over the title, as in the header of a page, always in
   * sight. Android's own back button does the same; ✕, a tap beside and a drag close the sheet.
   */
  back?: { label: string; onPress: () => void; testID?: string };
  /** What the sheet is about, small and muted right under the title and read with it; facts joined by a dot wrap between them. */
  subtitle?: string;
  /**
   * Show the "×" button in the title row. Default: on when there is a title. `"room"` — it is not there, but its room is: a window that gets its «×» later
   * (the question at the entry, when the answer could not be recorded) does not break its title anew.
   */
  showClose?: boolean | 'room';
  /**
   * A control in the title row, to the left of the «×» and well away from it («Прочитать все»). Where the title and it do not fit one
   * line it stands under the title, at the left edge.
   */
  titleAction?: ReactNode;
  /**
   * `wide` — in a window that lies on its side and has the width (`WIDE_TABLET_MIN_WIDTH`) the sheet is up to 960 wide, always in
   * the middle, for two columns (`SheetSplit`, `useSheetWide`): a notebook beside its statement. In every other window it is the
   * usual sheet. Default `card`: 520.
   */
  size?: 'card' | 'wide';
  /**
   * Where the card of a wide screen stands; a phone always has it at its bottom edge. `bottom` — above the bottom edge, near the
   * finger that has pressed the main button there; `topRight` — under the round buttons of the header it was called from. Default
   * `center`. A sheet that is drawn `wide` stays in the middle.
   */
  place?: 'center' | 'bottom' | 'topRight';
  /**
   * `false` blocks every way of closing (a request is pending, or only an answer closes it). Default `true`. The backdrop is then no button «Закрыть» for a
   * screen reader.
   */
  dismissible?: boolean;
  /** The handle on top. `false` — not drawn, its height stays: a sheet that cannot be dragged away does not show one. Default `true`. */
  grabber?: boolean;
  /** Wrap the content in a ScrollView (default). Pass `false` when the content owns a list. */
  scroll?: boolean;
  /**
   * What the sheet is about now («the next number»): another one begins at its top, not where the last one was scrolled to. The
   * window of a wide screen stands in the middle, so with a `footer` it takes its whole height at once: as high as its content,
   * it changed with every number, and «Дальше» left the finger.
   */
  scrollKey?: string;
  /** The scroller of the content, for an owner who brings a part of it into sight. */
  scrollRef?: Ref<ScrollViewInstance>;
  /** Where the content begins, once it is high enough: the place the sheet was left at (`onScrolled`). Default 0. */
  scrollStart?: number;
  /**
   * How far the content is scrolled now; a new scroller (the sheet has opened again, another `scrollKey`) says where it begins. Keep it in a ref:
   * nothing may render for it.
   */
  onScrolled?: (offset: number) => void;
  /** The heights of the visible part and of the whole content, whenever one of them changes. Keep them in a ref as well. */
  onMeasured?: (size: { viewport: number; content: number }) => void;
  /** Horizontal + bottom padding around the content. Default on. */
  padded?: boolean;
  /**
   * Node pinned under the scrolling content (buttons row), over a hairline. The content keeps its distance from the line
   * by itself; with `scroll={false}` it is the owner of the list who leaves it.
   */
  footer?: ReactNode;
  /** Share of the window height the sheet may take; default 0.88. */
  maxHeightRatio?: number;
  /**
   * `true` — the sheet stays as high as it was a moment ago, and what has come since (a refusal over the button of the `footer`) takes
   * its room from the scrolling body: grown, the sheet carried its title row up, and the finger that went for ✕ pressed a field. Pass
   * `false` while there is nothing to hold, not `undefined`: that is when the height is measured.
   */
  holdHeight?: boolean;
  /** Called one tick after the exit animation, when the sheet has left the tree: the place to open the next sheet or dialog. */
  onClosed?: () => void;
  testID?: string;
  contentStyle?: StyleProp<ViewStyle>;
  children?: ReactNode;
};

/**
 * For this long after a sheet was asked to open a press on its backdrop does nothing (the site's `DOUBLE_CLICK_MS`): the second tap of a double tap on the
 * row that opened it lands there, and the window flashed and was gone (Мария, round 10). ✕, back, Esc and the drag work from the first frame.
 */
const DOUBLE_TAP_MS = 400;
const CLOSE_DISTANCE = 96;
const CLOSE_VELOCITY = 900;

const SheetWideContext = createContext(false);

/** Inside a `BottomSheet size="wide"`: whether it is drawn wide now, with the room for two columns and for the marks beside «Дальше». */
export function useSheetWide(): boolean {
  return use(SheetWideContext);
}

/**
 * Modal bottom sheet (`.sheet`) — where the details of a screen open: full width, radius 24 24 0 0, slides
 * up in 260 ms and leaves in 160 ms (one under the buttons of a header comes from above). Drag the handle down to close. On wide screens it becomes a card 520 wide, in the middle or
 * where `place` says; `size="wide"` gives it two columns where the window has them. A turn of an iPad restyles the same tree: nothing
 * in the sheet is mounted again. Its surface is a card: panels inside it are soft (`SurfaceScope`).
 */
export function BottomSheet({
  visible,
  onClose,
  closeLabel,
  title,
  titleLinesMax,
  back,
  subtitle,
  showClose,
  titleAction,
  size = 'card',
  place = 'center',
  dismissible = true,
  grabber = true,
  scroll = true,
  scrollKey,
  scrollRef,
  scrollStart,
  onScrolled,
  onMeasured,
  padded = true,
  footer,
  maxHeightRatio = 0.88,
  holdHeight,
  onClosed,
  testID,
  contentStyle,
  children,
}: BottomSheetProps) {
  const theme = useTheme();
  const styles = useStyles();
  // A modal is its own window: the device insets apply, not those of the place the sheet is declared in.
  const insets = useWindowInsets();
  const reducedMotion = useReducedMotion();
  const window = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  // Mount synchronously when asked to open; unmount only after the exit animation.
  if (visible && !mounted) setMounted(true);

  const progress = useSharedValue(0);
  const drag = useSharedValue(0);
  const sheetHeight = useSharedValue(window.height);
  const [heldHeight, setHeldHeight] = useState<number | null>(null);
  const { sheetIn, sheetOut } = theme.motion.duration;
  const wide = window.width > theme.sizes.wideBreakpoint;
  const twoColumns = size === 'wide' && window.width >= WIDE_TABLET_MIN_WIDTH && window.width > window.height;
  const at = !wide ? 'edge' : twoColumns ? 'center' : place;
  // The field the sheet was opened from must not keep the keyboard over the sheet (iOS).
  useDismissKeyboardWhen(visible);
  // Leaving the screen (a reminder tap, a notification row) closes its sheet: a modal window would stay
  // above the next screen. Also while a request is pending — the owner decides what its close means.
  useCloseOnBlur(visible, onClose);
  // An owner may keep the sheet open on blur (a request is pending, a password is shown once): then only
  // its native window leaves while the screen is not the focused one, and comes back on return. The
  // sheet's own state (mounted, the animation, `onClosed`) is not touched — hiding is not closing.
  const screenFocused = useNavigationFocused();
  const keyboardShown = useKeyboardCoversHomeIndicator();

  useEffect(() => {
    if (!mounted) return;
    if (visible) {
      drag.set(0);
      progress.set(withTiming(1, { duration: reducedMotion ? 0 : sheetIn, easing: easing('drawer') }));
      return;
    }
    const finish = () => {
      setMounted(false);
      // One tick later, so the commit that removes this sheet's modal is over before the owner can ask
      // for the next one from `onClosed`. On iOS a modal that is asked to appear while another one is
      // still presented is refused and never shown.
      if (onClosed) setTimeout(onClosed, 0);
    };
    progress.set(
      withTiming(0, { duration: reducedMotion ? 0 : sheetOut, easing: easing('drawer') }, (finished) => {
        if (finished) scheduleOnRN(finish);
      }),
    );
    // `onClosed` is read when the animation ends; a new callback identity must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, mounted, progress, drag, reducedMotion, sheetIn, sheetOut]);

  // Under the lock cover the sheet stays open but nothing may operate it (hardware back included).
  const covered = useOverlayCovered();
  const requestClose = () => {
    if (dismissible && !covered) onClose();
  };

  // Closed while the sheet is (a ref: nothing on screen depends on it); a timer, not the device clock, opens it.
  const scrimClosed = useRef(true);
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      scrimClosed.current = false;
    }, DOUBLE_TAP_MS);
    return () => {
      clearTimeout(timer);
      scrimClosed.current = true;
    };
  }, [visible]);
  const pressScrim = () => {
    if (!scrimClosed.current) requestClose();
  };

  const pan = usePanGesture({
    enabled: dismissible,
    activeOffsetY: 8,
    failOffsetX: [-24, 24],
    onUpdate: (event) => {
      drag.set(Math.max(0, event.translationY));
    },
    onDeactivate: (event) => {
      if (event.translationY > CLOSE_DISTANCE || event.velocityY > CLOSE_VELOCITY) {
        scheduleOnRN(onClose);
      } else {
        drag.set(withTiming(0, { duration: 180 }));
      }
    },
  });

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const drops = at === 'topRight';
  // Right under the round buttons of a header: its top, the row they stand in, a gap.
  const underButtons = insets.top + theme.space.xl + theme.sizes.appBar + theme.space.sm;
  // Its own distance from the edge has to be passed as well, or a card that stands over the edge is seen before it comes.
  const under = at === 'bottom' ? insets.bottom + theme.space.gutter : 0;
  // Every card slides over the edge it is nearer to, and none fades in: a transparent parent takes the blur from the glass — Safari and the
  // system's glass while it is one, Chrome for good —, and the page was read through the bell (Софья, Илья).
  const beyond = drops ? -underButtons : under;
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.get()) * (drops ? beyond - sheetHeight.get() : beyond + sheetHeight.get()) + drag.get() }],
  }));

  if (!mounted) return null;

  const steady = wide && footer !== undefined && scrollKey !== undefined;
  const highest = Math.round((window.height - insets.top) * maxHeightRatio);
  const maxHeight = drops ? Math.min(highest, window.height - underButtons - insets.bottom - theme.space.gutter) : highest;
  const closeVisible = showClose === 'room' ? false : (showClose ?? Boolean(title));
  const closeRoom = closeVisible || showClose === 'room';
  const maxWidth = twoColumns ? theme.sizes.dialogWideMaxWidth : theme.sizes.dialogMaxWidth;
  const sheetWidth = wide ? Math.min(maxWidth, window.width - 2 * theme.space.gutter) : window.width;
  const titleGap = titleAction ? theme.space.lg : theme.space.md;
  const titleRoom = sheetWidth - 2 * theme.space.card - (closeRoom ? theme.sizes.minTouch + titleGap : 0);
  const titleSize = theme.typography.dialogTitle.fontSize * effectiveFontScale(window.fontScale);
  const heading = title ? titleLines(title, titleRoom, titleSize) : title;
  // The room the title asks for beside its action: a title that has not got it keeps the row, and the action goes under it.
  const titleBasis = titleAction ? { flexBasis: Math.min(titleRoom, Math.ceil(lineWidth(title ?? '', titleSize))) } : null;
  // The keyboard covers the home indicator (iOS): while it is up, its inset would only leave an empty
  // strip between the sheet's last row and the keys.
  const homeInset = keyboardShown ? 0 : insets.bottom;
  const bottomPad = Math.max(homeInset, theme.space.gutter);
  const body = (
    <View
      style={[
        padded ? styles.padded : null,
        // Without a footer the content itself clears the home indicator; over a footer it stays as far above the line as
        // the buttons are below it.
        footer ? (padded && scroll ? styles.overFooter : null) : { paddingBottom: padded ? bottomPad : homeInset },
        contentStyle,
      ]}
    >
      {children}
    </View>
  );

  return (
    <Modal
      visible={screenFocused}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={[...MODAL_ORIENTATIONS]}
      onRequestClose={() => {
        if (!back) requestClose();
        else if (dismissible && !covered) back.onPress();
      }}
    >
      {/* What is leaving takes no press: for the 160 ms of its way out the second tap on «Удалить» was taken as well (101 §10.3). */}
      <GestureHandlerRootView style={[styles.root, visible ? null : styles.leaving]}>
        {/*
          The keyboard takes the bottom of this box (padding) and the status bar its top, and the sheet may
          shrink (`flexShrink`), so it always stays inside what is left: the title row keeps its place and
          the content scrolls. Without the shrink a tall sheet was pushed up past the top of the screen.
        */}
        <KeyboardAvoidingView
          // Under the lock cover the sheet leaves the accessibility tree; only the slot below stays reachable.
          {...coveredAccessibilityProps(covered)}
          behavior={Platform.OS === 'web' ? undefined : 'padding'}
          style={[
            styles.root,
            styles[ROOT_AT[at]],
            { paddingTop: drops ? underButtons : insets.top + (wide ? theme.space.gutter : 0) },
          ]}
        >
          <Animated.View style={[absoluteFill, styles.backdrop, backdropStyle]}>
            <Pressable
              {...coveredAccessibilityProps(!dismissible)}
              accessibilityRole="button"
              accessibilityLabel={closeLabel}
              focusable={false}
              onPress={pressScrim}
              style={styles.root}
            />
          </Animated.View>
          {/* The id sits on the sheet itself: `Modal` renders no element that carries it on web. */}
          <Animated.View
            testID={testID}
            accessibilityViewIsModal
            onLayout={(event) => {
              const { height } = event.nativeEvent.layout;
              sheetHeight.set(height);
              if (holdHeight === false) setHeldHeight(height);
            }}
            style={[
              styles.sheet,
              wide ? [styles.sheetWide, { maxWidth }] : styles.sheetPhone,
              // A margin, not a padding of the box around it: that one is the keyboard's.
              under > 0 ? { marginBottom: keyboardShown ? theme.space.gutter : under } : null,
              theme.shadows.popover,
              { maxHeight },
              steady ? { height: maxHeight } : holdHeight && heldHeight !== null ? { height: heldHeight } : null,
              sheetStyle,
            ]}
          >
            {/* The sheet is the heavier «surface» glass; on a phone its bottom corners run off the screen. */}
            <Glass variant="surface" flat radius={theme.radii.xl} style={wide ? styles.glassWide : styles.glassPhone} />
            <GestureDetector gesture={pan}>
              <View style={styles.header}>
                <View style={[styles.grabber, grabber ? null : styles.unseen]} />
                {back ? (
                  <PressableScale
                    accessibilityRole="button"
                    accessibilityLabel={back.label}
                    disabled={!dismissible}
                    onPress={back.onPress}
                    scaleTo={1}
                    hitSlop={{ bottom: theme.space.xs, left: theme.space.sm, right: theme.space.sm }}
                    testID={back.testID}
                    style={styles.back}
                    pressedStyle={styles.pressed}
                  >
                    <Icon name="chevronLeft" size={theme.sizes.icon.sm} color="textMuted" />
                    <Text variant="link" color="textMuted">
                      {back.label}
                    </Text>
                  </PressableScale>
                ) : null}
                {title || closeRoom || titleAction ? (
                  <View style={[styles.titleRow, { gap: titleGap }]}>
                    <View style={[styles.titleBox, titleAction ? styles.titleBoxWraps : null]}>
                      <View style={[styles.titles, titleBasis]}>
                        <Text
                          variant="dialogTitle"
                          numberOfLines={titleLinesMax ?? (heading?.includes('\n') ? 3 : 2)}
                          accessibilityRole="header"
                          // One heading for a screen reader: the line under it says what the title is about.
                          accessibilityLabel={subtitle ? accessibilityLabelOf([title, subtitle]) : heading?.includes('\n') ? title : undefined}
                        >
                          {heading}
                        </Text>
                        {subtitle ? (
                          <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                            <FactLine facts={factsOf(subtitle)} factLines={2} />
                          </View>
                        ) : null}
                      </View>
                      {titleAction ? <View style={styles.titleAction}>{titleAction}</View> : null}
                    </View>
                    {closeVisible ? (
                      <IconButton
                        icon="close"
                        accessibilityLabel={closeLabel}
                        disabled={!dismissible}
                        onPress={requestClose}
                        style={styles.close}
                      />
                    ) : closeRoom ? (
                      <View style={styles.closeRoom} />
                    ) : null}
                  </View>
                ) : null}
              </View>
            </GestureDetector>
            <SheetWideContext value={twoColumns}>
              {scroll ? (
                <SheetScroller
                  key={scrollKey}
                  scrollRef={scrollRef}
                  start={scrollStart}
                  onScrolled={onScrolled}
                  onMeasured={onMeasured}
                  overFooter={Boolean(footer)}
                  style={[styles.scroll, wide && !footer ? styles.scrollWide : null, steady ? styles.scrollSteady : null]}
                >
                  <SurfaceScope>{body}</SurfaceScope>
                </SheetScroller>
              ) : (
                <View style={[styles.scroll, wide && !footer ? styles.scrollWide : null]}>
                  <SurfaceScope>{body}</SurfaceScope>
                </View>
              )}
              {footer ? (
                <View style={[styles.footer, { paddingBottom: bottomPad }]}>
                  <SurfaceScope>{footer}</SurfaceScope>
                </View>
              ) : null}
            </SheetWideContext>
          </Animated.View>
        </KeyboardAvoidingView>
        {/* A modal is its own native window: the app-wide cover (biometric lock) is repeated inside it. */}
        <OverlayCoverSlot />
      </GestureHandlerRootView>
    </Modal>
  );
}

/**
 * The scrolling body of a sheet. A hairline lies over its upper edge only while something is hidden above it, as in a panel of a tablet
 * (`Panel`): the tops of letters under the title read as a broken picture and not as a page that is scrolled. The line casts a short shadow on
 * what goes under it: pale as a line of a card it was not seen, and in the dark not at all (Мария, Полина, round 8). Not a haze — the sheet is
 * glass and has no colour of its own to dissolve into. One of its own per `scrollKey`: the next number begins at its top.
 *
 * Over a footer the same shadow falls upwards while something goes on below: its line is always there, and a text cut in the middle of a letter right over
 * two buttons looked like its end (Артём, round 9).
 */
function SheetScroller({
  scrollRef,
  start = 0,
  onScrolled,
  onMeasured,
  overFooter,
  style,
  children,
}: {
  scrollRef?: Ref<ScrollViewInstance>;
  start?: number;
  onScrolled?: (offset: number) => void;
  onMeasured?: BottomSheetProps['onMeasured'];
  overFooter: boolean;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const styles = useStyles();
  const { above, below, handlers } = useHiddenEdges();
  const own = useRef<ScrollViewInstance>(null);
  useImperativeHandle(scrollRef, () => own.current as ScrollViewInstance, []);
  // Until the content is high enough to be scrolled there, once.
  const wanted = useRef(start);
  const viewport = useRef(0);
  const content = useRef(0);
  const begin = () => {
    if (wanted.current <= 0 || viewport.current === 0 || content.current - viewport.current < 1) return;
    const y = Math.min(wanted.current, content.current - viewport.current);
    wanted.current = 0;
    own.current?.scrollTo({ y, animated: false });
  };
  // No scroll event tells an owner that this one stands at its beginning: he went on with the offset of the scroller before it.
  useLayoutEffect(() => {
    onScrolled?.(start);
    // Once, of a new scroller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const measured = () => {
    if (viewport.current > 0 && content.current > 0) onMeasured?.({ viewport: viewport.current, content: content.current });
    begin();
  };
  return (
    <>
      {/* Without a height: the line comes and goes, and nothing moves. */}
      <View style={styles.upperEdge}>
        {above ? (
          <View style={styles.upperShade}>
            <View style={styles.upperLine} testID="sheet-line-title" />
          </View>
        ) : null}
      </View>
      <ScrollView
        {...handlers}
        onLayout={(event) => {
          handlers.onLayout(event);
          viewport.current = event.nativeEvent.layout.height;
          measured();
        }}
        onContentSizeChange={(width, height) => {
          handlers.onContentSizeChange(width, height);
          content.current = height;
          measured();
        }}
        onScroll={(event) => {
          handlers.onScroll(event);
          onScrolled?.(event.nativeEvent.contentOffset.y);
        }}
        ref={own}
        style={style}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {children}
      </ScrollView>
      {overFooter ? (
        <View style={styles.lowerEdge}>
          {below ? (
            <View style={styles.lowerShade}>
              <View style={styles.lowerLine} testID="sheet-shade-footer" />
            </View>
          ) : null}
        </View>
      ) : null}
    </>
  );
}

/** How far the shadow under the title of a scrolled sheet, and the one over its footer, reaches. */
const UPPER_SHADE = 12;

const ROOT_AT = { edge: 'rootPhone', center: 'rootWide', bottom: 'rootBottom', topRight: 'rootTopRight' } as const;

const useStyles = makeStyles((t) => ({
  root: { flex: 1 },
  leaving: { pointerEvents: 'none' },
  rootPhone: { justifyContent: 'flex-end' },
  rootWide: { justifyContent: 'center', alignItems: 'center', padding: t.space.gutter },
  rootBottom: { justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: t.space.gutter },
  rootTopRight: { justifyContent: 'flex-start', alignItems: 'flex-end', paddingHorizontal: t.space.gutter },
  backdrop: { backgroundColor: t.colors.overlay },
  sheet: { flexShrink: 1 },
  sheetPhone: { alignSelf: 'stretch', borderTopLeftRadius: t.radii.xl, borderTopRightRadius: t.radii.xl },
  sheetWide: { width: '100%', borderRadius: t.radii.xl },
  glassWide: { ...absoluteFill },
  glassPhone: { ...absoluteFill, bottom: -t.radii.xl },
  header: { paddingTop: 8, paddingBottom: 4 },
  grabber: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: t.radii.full,
    backgroundColor: t.colors.line2,
  },
  unseen: { opacity: 0 },
  // Its own height and the gap over the title make the 44 points of a touch.
  back: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space.xxs,
    minHeight: t.sizes.control.sm,
    marginTop: t.space.xs,
    marginBottom: -t.space.xs,
    paddingHorizontal: t.space.card,
  },
  pressed: { opacity: 0.6 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: t.space.card,
    paddingTop: t.space.md,
    minHeight: t.sizes.minTouch,
  },
  titleBox: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', columnGap: t.space.lg },
  titleBoxWraps: { flexWrap: 'wrap' },
  // The button stands level with a title of one line; a longer title and the line under it grow down and leave it there.
  titles: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, minHeight: t.sizes.minTouch, justifyContent: 'center', gap: t.space.xxxs },
  titleAction: { flexShrink: 1, minHeight: t.sizes.minTouch, justifyContent: 'center' },
  close: { alignSelf: 'flex-start' },
  closeRoom: { width: t.sizes.iconCircle },
  // Over the scroller, which is drawn after it.
  upperEdge: { height: 0, zIndex: 1 },
  // Cut off at the line: nothing of the shadow lies on the title.
  upperShade: { position: 'absolute', left: 0, right: 0, top: -t.borders.hairline, height: UPPER_SHADE, overflow: 'hidden', pointerEvents: 'none' },
  // Its lower edge is the line; the rest of it is cut off, and there to cast the shadow: of a line alone there is none to be seen.
  upperLine: {
    position: 'absolute',
    left: -UPPER_SHADE,
    right: -UPPER_SHADE,
    top: -UPPER_SHADE,
    height: UPPER_SHADE + t.borders.hairline,
    backgroundColor: t.colors.line2,
    boxShadow: `0 0 ${UPPER_SHADE}px ${t.colors.edgeShade}`,
  },
  lowerEdge: { height: 0, zIndex: 1 },
  lowerShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: UPPER_SHADE, overflow: 'hidden', pointerEvents: 'none' },
  // Wholly cut off: the footer draws its line itself.
  lowerLine: {
    position: 'absolute',
    left: -UPPER_SHADE,
    right: -UPPER_SHADE,
    bottom: -UPPER_SHADE,
    height: UPPER_SHADE,
    backgroundColor: t.colors.line,
    boxShadow: `0 0 ${UPPER_SHADE}px ${t.colors.edgeShade}`,
  },
  scroll: { flexShrink: 1 },
  // A centred window has round corners at the bottom too: rows that run to its edges, their hairlines and the fill of a
  // selected one, end with them.
  scrollWide: { borderBottomLeftRadius: t.radii.xl, borderBottomRightRadius: t.radii.xl, overflow: 'hidden' },
  scrollSteady: { flexGrow: 1 },
  padded: { paddingHorizontal: t.space.card, paddingTop: t.space.md },
  overFooter: { paddingBottom: t.space.md },
  footer: {
    paddingHorizontal: t.space.card,
    paddingTop: t.space.md,
    borderTopWidth: t.borders.hairline,
    borderTopColor: t.colors.line,
  },
}));

// A sheet lives in its own window: the page entrance leaves it alone (it keeps its own slide).
markNoEnter(BottomSheet);
