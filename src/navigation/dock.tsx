import { LinearGradient } from 'expo-linear-gradient';
import { usePathname } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import type { NavSection, UserRole } from '@/api/types';
import { useI18n } from '@/i18n';
import { useRole } from '@/providers/session-provider';
import { makeStyles, useTheme } from '@/theme';
import { BottomSheet, DockInsetProvider, Glass, GlassBackdropHost, GlassLens, Icon, ListRow, PressableScale, Text, navIcons, type IconName } from '@/ui';

import { lensAt, slotUnder, slotsReady, type DockSlot } from './dock-slots';
import { useAppNavigation } from './navigate';
import type { AppLink } from './routes';
import { dockActiveIndex, dockHasMore, dockOverflow, dockSections, navItemOf, navLabel } from './tabs';
import { useDockFrame } from './use-dock-frame';

/** A tap that arrives this soon after a slide ended is the same touch: the slide has already chosen. */
const SLIDE_TAP_GUARD_MS = 350;
/** How much the lens grows while a finger holds it, and how far a fast slide may stretch it. */
const LENS_LIFT = 0.2;
const LENS_STRETCH_MAX = 0.24;
/** The lens stays lifted this long after the finger has gone: it travels to its item as glass and is then set down. */
const LENS_SET_DOWN_MS = 140;
/** Finger speed (pt/s) at which the lens is stretched to the maximum. */
const LENS_STRETCH_SPEED = 2400;

function sectionIcon(role: UserRole, section: NavSection): IconName {
  const item = navItemOf(section.labelKey);
  const icons: Record<string, IconName> =
    role === 'STUDENT' ? navIcons.student : role === 'TEACHER' ? navIcons.teacher : navIcons.developer;
  return icons[item] ?? 'more';
}

export type DockProps = { role: UserRole };

/**
 * The bottom dock (docs/design/glass-over-paper.md §5): a glass capsule with the role's sections — on a
 * phone and on a tablet alike. Under the lit item lies the «lens», a white drop with a mint rim; when the
 * section changes it travels on a spring, squeezes a little and a glint runs across it. With reduced
 * motion it simply jumps.
 *
 * The dock is also switched by a slide (§1 rule 11): a finger put on it picks the lens up — the drop
 * grows, turns into clear glass that bends and blurs the icons and labels it passes over (`GlassLens`), flows
 * under the finger, stretches with its speed — the item under it lights up, and lifting the finger opens that
 * section. A plain tap is still a tap of the item.
 *
 * It is one overlay for the whole role tree, not the tab bar of a navigator: it stays in place over the
 * screens pushed above the tabs and over settings (where no item is lit), and reads the lit item from the
 * current path.
 */
export function Dock({ role }: DockProps) {
  const theme = useTheme();
  const styles = useStyles();
  const { dict, m } = useI18n();
  const navigation = useAppNavigation();
  const pathname = usePathname();
  const reducedMotion = useReducedMotion();
  const [moreOpen, setMoreOpen] = useState(false);
  const [measured, setMeasured] = useState<readonly (DockSlot | undefined)[]>([]);

  const layout = theme.layout;
  const sections = dockSections(role, layout);
  const hasMore = dockHasMore(role, layout);
  const overflow = dockOverflow(role, layout);
  const count = sections.length + (hasMore ? 1 : 0);
  const activeIndex = dockActiveIndex(role, layout, pathname);
  const ready = slotsReady(measured, count);
  const slots = useMemo(() => (slotsReady(measured, count) ? measured.slice(0, count) : []), [measured, count]);
  const target = ready && activeIndex >= 0 ? slots[activeIndex] : undefined;
  const targetX = target?.x ?? 0;
  const targetWidth = target?.width ?? 0;

  // The item under the lens while a finger holds it, with the route it was held on: once the section (or
  // the screen under the dock) changes, the lit item is the current section again.
  const routeKey = `${activeIndex}|${pathname}`;
  const [heldItem, setHeldItem] = useState<{ index: number; route: string } | null>(null);
  const heldIndex = heldItem && heldItem.route === routeKey ? heldItem.index : null;
  const hold = (index: number) => setHeldItem({ index, route: routeKey });
  const release = () => setHeldItem(null);
  // True for a moment after a slide has chosen: the tap that ends the same touch must not choose again.
  const slideChose = useRef(false);
  // A section chosen by a slide: the lens is already there, the arrival is not squeezed again.
  const arrivedBySlide = useRef(false);

  const x = useSharedValue(0);
  /** Width of the lens: that of the item under it. */
  const width = useSharedValue(0);
  const visible = useSharedValue(0);
  /** 0 → 1 while a finger holds the lens. */
  const lift = useSharedValue(0);
  /** Stretch along the travel, from the finger's speed. */
  const stretch = useSharedValue(0);
  /** The item under the lens on the UI thread; -1 = not held. */
  const held = useSharedValue(-1);
  /** 1 once the held finger has started to slide. */
  const sliding = useSharedValue(0);
  const scaleX = useSharedValue(1);
  const scaleY = useSharedValue(1);
  const glint = useSharedValue(0);
  const placed = useRef(false);
  const { lens: lensDuration, lensGlint, base } = theme.motion.duration;
  const spring = theme.motion.lensSpring;

  useEffect(() => {
    if (targetWidth === 0) {
      visible.set(withTiming(0, { duration: reducedMotion ? 0 : base }));
      placed.current = false;
      return;
    }
    // Travel only between two real positions; the first placement (and reduced motion) is a jump.
    const animate = placed.current && !reducedMotion;
    placed.current = true;
    visible.set(withTiming(1, { duration: animate ? 0 : base }));
    if (!animate) {
      x.set(targetX);
      width.set(targetWidth);
      return;
    }
    x.set(withSpring(targetX, spring));
    width.set(withSpring(targetWidth, spring));
    if (arrivedBySlide.current) {
      arrivedBySlide.current = false;
      return;
    }
    // The squeeze of a drop of glass: `@keyframes sq` of the mockups (0 → 40 % → 75 % → 100 % of 0.55 s).
    scaleX.set(withSequence(withTiming(0.7, { duration: 0 }), withTiming(1.18, { duration: lensDuration * 0.4 }), withTiming(0.97, { duration: lensDuration * 0.35 }), withTiming(1, { duration: lensDuration * 0.25 })));
    scaleY.set(withSequence(withTiming(0.86, { duration: lensDuration * 0.4 }), withTiming(1.03, { duration: lensDuration * 0.35 }), withTiming(1, { duration: lensDuration * 0.25 })));
    glint.set(withSequence(withTiming(0, { duration: 0 }), withTiming(1, { duration: lensGlint, easing: Easing.out(Easing.quad) })));
  }, [activeIndex, targetX, targetWidth, reducedMotion, x, width, visible, scaleX, scaleY, glint, lensDuration, lensGlint, base, spring]);

  // The section the lens returns to, read by callbacks that outlive a render (a delayed settle).
  const activeIndexRef = useRef(activeIndex);
  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  /** Scale of the lens: grown while it is held, stretched along its travel, squeezed on arrival. */
  const lensScale = useDerivedValue(() => {
    const grow = 1 + lift.get() * LENS_LIFT;
    return { x: scaleX.get() * (grow + stretch.get()), y: scaleY.get() * (grow - stretch.get() * 0.35) };
  });
  const lensStyle = useAnimatedStyle(() => ({
    opacity: visible.get(),
    width: width.get(),
    transform: [{ translateX: x.get() }, { scaleX: lensScale.get().x }, { scaleY: lensScale.get().y }],
  }));
  const tabHeight = theme.sizes.dock.tab;
  const lensBox = useDerivedValue(() => {
    const wide = width.get() * lensScale.get().x;
    const height = tabHeight * lensScale.get().y;
    return { x: x.get() + (width.get() - wide) / 2, y: (tabHeight - height) / 2, width: wide, height };
  });
  const lensSpeed = useDerivedValue(() => stretch.get() / LENS_STRETCH_MAX);
  // The glint: a mint band that crosses the lens once and fades (`@keyframes sh`).
  // Carried by a finger, the drop turns into clear liquid glass: the white of the resting lens fades and
  // the glass under it lights up (iOS 26's tab bar does the same).
  const dropStyle = useAnimatedStyle(() => ({ opacity: 1 - lift.get() * 0.85 }));
  const liquidStyle = useAnimatedStyle(() => ({ opacity: lift.get() }));
  const glintStyle = useAnimatedStyle(() => {
    const progress = glint.get();
    const opacity = progress < 0.35 ? progress / 0.35 : Math.max(0, 1 - (progress - 0.35) / 0.65);
    return { opacity: progress <= 0 || progress >= 1 ? 0 : opacity, transform: [{ translateX: (1 - 2 * progress) * width.get() }] };
  });

  const settingsLabel = dict.nav.settings;
  // «общая инфа» and «дев-панель» do not fit an item: the dock says «инфа» and «панель».
  const labels = sections.map((section) => {
    const item = navItemOf(section.labelKey);
    return item === 'info' ? m.shell.nav.infoShort : item === 'panel' ? m.shell.nav.panelShort : navLabel(dict.nav, section.labelKey);
  });
  const closeMore = () => setMoreOpen(false);
  const open = (link: AppLink) => {
    closeMore();
    navigation.open(link);
  };

  /** The lens goes back under the current section (or fades where no section is lit). */
  const settle = () => {
    release();
    const current = slots[activeIndexRef.current];
    if (!current) {
      visible.set(withTiming(0, { duration: base }));
      return;
    }
    x.set(reducedMotion ? current.x : withSpring(current.x, spring));
    width.set(reducedMotion ? current.width : withSpring(current.width, spring));
  };
  // After a press without a slide the item's own tap may be changing the section: the drop waits a moment
  // where the finger left it instead of starting back and turning round.
  const settleSoon = () => {
    setTimeout(settle, 160);
  };
  /** The finger was lifted over the item `index` after a slide. */
  const choose = (index: number) => {
    slideChose.current = true;
    setTimeout(() => {
      slideChose.current = false;
    }, SLIDE_TAP_GUARD_MS);
    if (hasMore && index === sections.length) {
      settle();
      setMoreOpen(true);
      return;
    }
    const section = sections[index];
    if (!section || index === activeIndex) {
      settle();
      return;
    }
    arrivedBySlide.current = true;
    open({ screen: section.screen } as AppLink);
  };
  /** A tap of an item; ignored when it is the tail of a slide that has already chosen. */
  const tapped = (action: () => void) => () => {
    if (slideChose.current) return;
    action();
  };

  const slide = usePanGesture({
    enabled: ready && count > 1,
    // A touch that only presses stays a tap of the item; the slide starts with the first few points.
    activeOffsetX: [-6, 6],
    failOffsetY: [-24, 24],
    onBegin: (event) => {
      // The drop is picked up where the finger landed.
      const index = slotUnder(slots, event.x);
      const slot = slots[index];
      if (!slot) return;
      held.set(index);
      sliding.set(0);
      visible.set(withTiming(1, { duration: 120 }));
      lift.set(withSpring(1, spring));
      x.set(withSpring(slot.x, spring));
      width.set(withSpring(slot.width, spring));
      scheduleOnRN(hold, index);
    },
    onActivate: () => {
      sliding.set(1);
    },
    onUpdate: (event) => {
      const lens = lensAt(slots, event.x);
      const max = (slots[slots.length - 1]?.x ?? 0) - (slots[0]?.x ?? 0);
      x.set(lens.x);
      width.set(lens.width);
      if (!reducedMotion) {
        stretch.set(Math.min(LENS_STRETCH_MAX, (Math.abs(event.velocityX) / LENS_STRETCH_SPEED) * LENS_STRETCH_MAX));
        // The glint follows the travel: a slide from edge to edge carries it across the drop.
        glint.set(max > 0 ? 0.25 + (lens.x / max) * 0.5 : 0.5);
      }
      const index = slotUnder(slots, event.x);
      if (index !== held.get()) {
        held.set(index);
        scheduleOnRN(hold, index);
      }
    },
    onFinalize: () => {
      const index = held.get();
      const slid = sliding.get() === 1;
      held.set(-1);
      sliding.set(0);
      lift.set(withDelay(LENS_SET_DOWN_MS, withSpring(0, spring)));
      stretch.set(withTiming(0, { duration: 180 }));
      glint.set(withTiming(1, { duration: 260 }));
      const slot = slots[index];
      if (slid && slot) {
        x.set(withSpring(slot.x, spring));
        width.set(withSpring(slot.width, spring));
        scheduleOnRN(choose, index);
      } else {
        // A press without a slide: the item's own tap decides; the drop returns unless the section changes.
        scheduleOnRN(settleSoon);
      }
    },
  });

  const place = (index: number, event: LayoutChangeEvent) => {
    const { x: left, width: wide } = event.nativeEvent.layout;
    setMeasured((all) => {
      const known = all[index];
      if (known && Math.abs(known.x - left) < 0.5 && Math.abs(known.width - wide) < 0.5) return all;
      const next = [...all];
      next[index] = { x: left, width: wide };
      return next;
    });
  };

  const tab = (key: string, label: string, icon: IconName, index: number, onPress: () => void, extra?: { expanded: boolean }) => {
    const focused = index === (heldIndex ?? activeIndex);
    const selected = index === activeIndex;
    const tint = focused ? theme.colors.textStrong : theme.colors.textMuted;
    return (
      <PressableScale
        key={key}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={extra ? { selected, expanded: extra.expanded } : { selected }}
        aria-expanded={extra?.expanded}
        testID={`dock-${key}`}
        onPress={tapped(onPress)}
        scaleTo={0.94}
        style={styles.tab}
        onLayout={(event) => place(index, event)}
      >
        <Icon name={icon} size={theme.sizes.icon.lg} tint={tint} />
        <Text variant="dock" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.label, { color: tint }]}>
          {label}
        </Text>
      </PressableScale>
    );
  };

  return (
    <>
      <View style={styles.dock} testID="dock">
        {/* The glass lies under the row, not around it: a carried lens is taller than the capsule, and the
            system's glass clips what is inside it. */}
        <Glass style={styles.glass} />
        <GestureDetector gesture={slide}>
        <View
          accessibilityRole="tablist"
          accessibilityLabel={dict.nav.sections}
          collapsable={false}
          style={styles.row}
        >
          <Animated.View style={[styles.lens, theme.shadows.lens, { pointerEvents: 'none' }, lensStyle]}>
            <Animated.View style={[styles.lensFill, liquidStyle]}>
              <Glass variant="clear" flat lit={lift} style={styles.lensFill} />
            </Animated.View>
            <Animated.View style={[styles.lensFill, dropStyle]}>
              {/* The rim: the accent shows through a 1.5 pt ring around the white drop. */}
              <LinearGradient
                colors={[theme.gradients.accent.colors[0], theme.gradients.accent.colors[1], theme.colors.glassLine]}
                start={{ x: 0, y: 1 }}
                end={{ x: 1, y: 0 }}
                style={styles.lensRim}
              />
              <View style={styles.lensClip}>
                <LinearGradient colors={[theme.colors.lensTop, theme.colors.lensBottom]} style={styles.lensFill} />
                <Animated.View style={[styles.glint, glintStyle]}>
                  <LinearGradient
                    colors={['rgba(90, 200, 234, 0)', 'rgba(90, 200, 234, 0.6)', 'rgba(54, 224, 164, 0.6)', 'rgba(54, 224, 164, 0)']}
                    locations={[0.22, 0.42, 0.56, 0.76]}
                    start={{ x: 0, y: 0.35 }}
                    end={{ x: 1, y: 0.65 }}
                    style={styles.lensFill}
                  />
                </Animated.View>
              </View>
            </Animated.View>
          </Animated.View>
          <GlassLens box={lensBox} amount={lift} speed={lensSpeed} ink={theme.colors.textStrong} idleInk={theme.colors.textMuted} contentKey={labels.join('|')}>
            {sections.map((section, index) => {
              return tab(navItemOf(section.labelKey), labels[index] ?? '', sectionIcon(role, section), index, () =>
                open({ screen: section.screen } as AppLink),
              );
            })}
            {hasMore
              ? tab('more', m.shell.nav.more, navIcons.student.more, sections.length, () => setMoreOpen((value) => !value), {
                  expanded: moreOpen,
                })
              : null}
          </GlassLens>
        </View>
        </GestureDetector>
      </View>

      {hasMore ? (
        <BottomSheet visible={moreOpen} onClose={closeMore} closeLabel={m.shell.nav.moreClose} title={m.shell.tabs.more} testID="dock-more-sheet">
          <View style={styles.moreList}>
            {overflow.map((section) => (
              <ListRow
                key={section.screen}
                title={m.shell.tabs[navItemOf(section.labelKey) as keyof typeof m.shell.tabs] ?? navLabel(dict.nav, section.labelKey)}
                left={<Icon name={sectionIcon(role, section)} size={theme.sizes.icon.md} color="label" />}
                chevron
                inset={0}
                onPress={() => open({ screen: section.screen } as AppLink)}
                testID={`dock-more-${navItemOf(section.labelKey)}`}
              />
            ))}
            <ListRow
              title={settingsLabel}
              left={<Icon name={navIcons.settings} size={theme.sizes.icon.md} color="label" />}
              chevron
              inset={0}
              divider={false}
              onPress={() => {
                closeMore();
                navigation.openSettings();
              }}
              testID="dock-more-settings"
            />
          </View>
        </BottomSheet>
      ) : null}
    </>
  );
}

/**
 * Hosts the dock above the navigator: renders `children` (the root stack), tells every `Screen` how much
 * room the dock takes, and draws the dock itself over the role tree and settings.
 *
 * The dock leaves while the keyboard is up (it would sit on the keys or under them) and on the screens
 * shown without it: sign-in, sheets and modals of the root stack, the file viewer.
 */
export function DockHost({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const styles = useStyles();
  const role = useRole();
  const insets = useSafeAreaInsets();
  const { shown, inset, bottom } = useDockFrame();

  return (
    <DockInsetProvider inset={inset}>
      {/* The screens are what the dock's glass frosts (on Android through a blur target). */}
      <GlassBackdropHost
        overlay={
          shown && role !== null ? (
            <View style={[styles.host, { bottom, paddingLeft: Math.max(insets.left, theme.space.gutter), paddingRight: Math.max(insets.right, theme.space.gutter) }]}>
              <Dock role={role} />
            </View>
          ) : null
        }
      >
        {children}
      </GlassBackdropHost>
    </DockInsetProvider>
  );
}

const useStyles = makeStyles((t) => ({
  host: { position: 'absolute', left: 0, right: 0, alignItems: 'center', pointerEvents: 'box-none' },
  dock: { width: '100%', maxWidth: t.tablet ? t.sizes.dockMaxWidth : undefined, padding: t.sizes.dock.padding },
  glass: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  row: { flexDirection: 'row' },
  tab: {
    // Its own label plus an equal share of what is left: «расписание» needs twice the room of «дз».
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    minWidth: t.sizes.control.md,
    height: t.sizes.dock.tab,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space.xxs,
    borderRadius: t.radii.full,
  },
  label: { maxWidth: '100%' },
  lens: { position: 'absolute', top: 0, left: 0, height: t.sizes.dock.tab, borderRadius: t.radii.full },
  lensRim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: t.radii.full },
  lensClip: {
    position: 'absolute',
    top: t.borders.interactive,
    right: t.borders.interactive,
    bottom: t.borders.interactive,
    left: t.borders.interactive,
    borderRadius: t.radii.full,
    overflow: 'hidden',
    // An opaque base under the translucent drop: the rim must not tint the whole lens.
    backgroundColor: t.dark ? t.colors.soft2 : t.colors.cardBg,
  },
  lensFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  glint: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  moreList: { paddingBottom: t.space.sm },
}));
