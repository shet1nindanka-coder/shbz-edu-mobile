/**
 * Navigation by link — the React / expo-router half of `routes.ts`.
 *
 *   const nav = useAppNavigation();
 *   nav.open({ screen: "content.topic", topicId });           // smart: switches tab, pushes over the list
 *   nav.open({ screen: "student.homework", assignmentId });   // over the page in front: back returns to it
 *   nav.push({ screen: "content.topic", topicId });           // plain push in the current stack
 *   nav.replace({ screen: "planner.drafts" });                // segment switch, "after delete" redirects
 *   nav.back();                                               // back, or the role home when there is no history
 *   nav.backTo({ screen: "stats.main" });                     // back, or this screen when a link opened the current one
 *
 *   const target = useNavTarget(notification.target);         // { canOpen, open }
 *   canOpen ? <ListRow onPress={open} …/> : <Text>…</Text>    // not registered for the role → plain text
 *
 * Screens never build paths themselves and never import `expo-router` for navigation.
 */
import { router, useIsFocused, useNavigationContainerRef, useRoute, useSegments, type Href } from 'expo-router';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import type { LegalStatus, NavTarget, ScreenId, UserRole } from '@/api/types';
import { useOpenRole } from '@/providers/session-provider';
import { announceTabAgain } from '@/ui';

import {
  EXTRA_ROUTES,
  OVERLAY_SEGMENTS,
  SHEET_SEGMENTS,
  canOpen,
  homeHref,
  hrefFor,
  planNavigation,
  positionOf,
  tabLandingHref,
  type AppHref,
  type AppLink,
  type FileViewerFile,
} from './routes';
import { openedFrom } from './opened-from';
import { normalizeRootStack, overlaysAboveTree, type RootStackState } from './root-stack';
import { paramsForSameScreen, topScreenOf, type TopScreen } from './same-screen';
import { announceSectionOpened } from './section-opened';
import { tabsForRole } from './tabs';
import { useCallLinkKeeper } from './use-pending-link';
import { handOverViewerFiles } from './viewer-handoff';

/**
 * The one place an `AppHref` becomes an expo-router `Href`. Patterns come from the route table, which a
 * unit test checks against the files under `src/app`; typed routes cannot follow that indirection.
 */
function toHref(href: AppHref): Href {
  return href as Href;
}

/**
 * Segments of the focused route, kept current by `useTrackPosition()` (mounted once by the root layout).
 * The imperative `navigateTo` needs them to choose between "switch tab" and "dismiss down to the tabs".
 */
let currentSegments: readonly string[] = [];

/**
 * The role tree at the bottom of the root stack was put there by `useRootStackKeeper` under an overlay a link had
 * opened the app on, and nobody has been in it since: «back» of that overlay has no history to go through.
 */
let treeUnseen = false;

/** A detail that lies over a page of a tab nobody has opened yet: it is pushed once the tab's stack exists (`pushDetail`). */
let waitingDetail: { root: AppHref; role: UserRole; href: AppHref } | null = null;

/**
 * The last way to a screen was `replace` (the next page of a student's card, the lesson in place of its form): it is drawn before
 * the state says so, and `useOpenedFrom` must not take the screen that goes for the one underneath.
 */
let replacing = false;

/** The part of a navigation state that `tabIsAboveItsRoot` reads. */
type NavState = { key?: string; type?: string; index?: number; routes?: readonly { key?: string; name: string; state?: NavState }[] };

function hasParams(params: AppHref['params']): boolean {
  return Object.keys(params ?? {}).length > 0;
}

function sameParams(a: AppHref['params'], b: AppHref['params']): boolean {
  const left = a ?? {};
  const right = b ?? {};
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((name) => left[name] === right[name]);
}

/** Reads the whole navigation tree at call time; installed by `useTrackPosition()`. */
let readRootState: () => NavState | null = () => null;

/** Sets the params of one screen, focused or not; installed by `useTrackPosition()`. */
let setRouteParams: (screen: Pick<TopScreen, 'key' | 'navigatorKey'>, params: Record<string, string | undefined>) => void = () => undefined;

/** Mount once inside the navigator: records where the user is for `navigateTo`. */
export function useTrackPosition(): void {
  const segments = useSegments() as string[];
  const container = useNavigationContainerRef();
  useEffect(() => {
    currentSegments = segments;
    if (!OVERLAY_SEGMENTS.includes(segments[0] ?? '')) treeUnseen = false;
  }, [segments]);
  useEffect(() => {
    readRootState = () => (container.isReady() ? (container.getRootState() as unknown as NavState) : null);
    // Not `router.setParams`: it acts at once on the FOCUSED route, while a `dismiss` before it waits in the router's queue —
    // the params would land on the bell that is about to close. `source` is that very screen, `target` its navigator: an
    // action without a target goes only up from the focused navigator and never reaches a screen under an overlay.
    setRouteParams = ({ key, navigatorKey }, params) =>
      container.dispatch({ type: 'SET_PARAMS', payload: { params }, source: key, target: navigatorKey });
    const unsubscribe = container.addListener('state', pushWaitingDetail);
    return () => {
      unsubscribe();
      waitingDetail = null;
      readRootState = () => null;
      setRouteParams = () => undefined;
    };
  }, [container]);
}

/**
 * The role's tab navigator: on the focused branch while the tabs are on screen, under the role-stack screen
 * or the overlay otherwise (there is one tab navigator per role tree).
 */
function findTabs(state: NavState | null | undefined): NavState | null {
  if (!state) return null;
  if (state.type === 'tab') return state;
  const routes = state.routes ?? [];
  const focused = routes[state.index ?? 0];
  for (const route of [focused, ...routes.filter((candidate) => candidate !== focused)]) {
    const found = findTabs(route?.state);
    if (found) return found;
  }
  return null;
}

/** The tab route (its name) whose root is `root`; null when the role has no such tab. */
function tabNameOf(root: AppHref, role: UserRole): string | null {
  const tab = tabsForRole(role).find((candidate) => {
    const href = hrefFor({ screen: candidate.section } as AppLink, role);
    return href?.pathname === root.pathname;
  });
  return tab?.name ?? null;
}

/** The stack of the tab whose root is `root`, as it is now; null when that tab has not been created yet. */
function tabStackOf(root: AppHref, role: UserRole): NavState | null {
  const name = tabNameOf(root, role);
  if (name === null) return null;
  return findTabs(readRootState())?.routes?.find((route) => route.name === name)?.state ?? null;
}

/**
 * Whether a tab's stack, or a stack nested in its focused screen (the teacher's «группы» and «темы» have
 * their own), holds screens above its first one: `dismissAll` is then handled inside the tab (the deepest
 * focused stack that can pop takes it; one on its first screen hands it up).
 */
function stackIsAboveItsRoot(stack: NavState | null | undefined): boolean {
  for (let state = stack; state; ) {
    const index = state.index ?? (state.routes?.length ?? 1) - 1;
    if (index > 0) return true;
    state = state.routes?.[index]?.state;
  }
  return false;
}

/** The selected tab: its route name and its stack (null when the tab has no state yet). */
function selectedTab(): { name: string; stack: NavState | null } | null {
  const tabs = findTabs(readRootState());
  const route = tabs?.routes?.[tabs.index ?? 0];
  return route ? { name: route.name, stack: route.state ?? null } : null;
}

/**
 * Whether the tab whose root is `root` currently holds screens above its first one, i.e. whether
 * `router.dismissAll()` after selecting that tab has something to pop INSIDE the tab.
 *
 * `dismissAll` is a POP_TO_TOP for the focused stack; a stack that is already on its first screen does not
 * handle it and the action bubbles up to the root stack, which must not be popped (it holds the role tree
 * at its bottom, `useRootStackKeeper`). The pop is therefore sent only when the tab can take it.
 */
function tabIsAboveItsRoot(root: AppHref, role: UserRole): boolean {
  return stackIsAboveItsRoot(tabStackOf(root, role));
}

/**
 * The href that selects the tab of `root` without pushing inside it: for a tab with segments (the teacher's
 * «занятия») the segment that is the bottom of its stack now — navigating to the other one would push a
 * second list over it (back would then walk between segments, 90-addendum-2 N1).
 */
function tabLanding(root: AppHref, role: UserRole): AppHref {
  return tabLandingHref(root, tabStackOf(root, role)?.routes?.[0]?.name);
}

/**
 * Pushes a detail over the page of its tab that has just been selected.
 *
 * A stack that is not mounted yet is created from the last href alone; `withAnchor` puts the layout's anchor list under
 * it, but a tab whose pages replace each other has no anchor (any of them may be its only screen), and the page the
 * detail lies over would be lost. Such a detail waits for the stack.
 */
function pushDetail(href: AppHref, root: AppHref, role: UserRole, hasOwnPage: boolean): void {
  if (hasOwnPage && tabStackOf(root, role) === null) waitingDetail = { root, role, href };
  else router.push(toHref(href), { withAnchor: true });
}

function pushWaitingDetail(): void {
  if (!waitingDetail) return;
  const { root, role, href } = waitingDetail;
  if (!tabStackOf(root, role)?.routes?.length) return;
  waitingDetail = null;
  // The user has gone elsewhere meanwhile: the detail is not wanted any more.
  if (selectedTab()?.name === tabNameOf(root, role)) router.push(toHref(href));
}

/** The root layout's stack inside the container state (expo-router wraps it in a `__root` route). */
function rootStackOf(state: NavState | null): NavState | null {
  if (!state) return null;
  const only = state.routes?.length === 1 ? state.routes[0] : undefined;
  return only?.name === '__root' ? (only.state ?? null) : state;
}

/** The root stack in the shape `root-stack.ts` reads; null while no navigator is mounted. */
function currentRootStack(): RootStackState | null {
  const stack = rootStackOf(readRootState());
  if (!stack?.routes) return null;
  return { index: stack.index ?? stack.routes.length - 1, routes: stack.routes as RootStackState['routes'] };
}

/**
 * Pops every overlay that covers the role tree (the call page over the board, the bell over settings). A screen of the
 * role's own stack is pushed INSIDE the tree: with an overlay left in between, the push would build a second tree over
 * it.
 */
function closeOverlays(): void {
  const stack = currentRootStack();
  const above = stack ? overlaysAboveTree(stack) : 0;
  if (above > 0) router.dismiss(above);
  // No tree yet (the launch route has not been swapped out): one step back, to the redirect.
  else if (OVERLAY_SEGMENTS.includes(currentSegments[0] ?? '') && router.canGoBack()) router.back();
}

/**
 * The screen on top of the role's stack already is the one the link asks for (the bell over the review of a student): its
 * query params are set instead of a push, or «back» would lead to the same page (98 R24). false — it is another screen.
 */
function showOnTopScreen(href: AppHref): boolean {
  const stack = currentRootStack();
  if (!stack) return false;
  const tree = stack.routes[stack.index - overlaysAboveTree(stack)];
  const top = topScreenOf(tree);
  const params = paramsForSameScreen(top, href);
  if (!top || !params) return false;
  if (Object.keys(params).length > 0) setRouteParams(top, params);
  return true;
}

/** The page the person looks at, be it of a tab, of the role's stack or an overlay. */
function screenInFront(): TopScreen | null {
  const stack = currentRootStack();
  return topScreenOf(stack?.routes[stack.index]);
}

/** The page `href` asks for is the one in front, with the same params: there is nowhere to go. */
function standsOn(href: AppHref): boolean {
  const top = screenInFront();
  const change = paramsForSameScreen(top, href);
  return top !== null && change !== null && Object.entries(change).every(([name, value]) => (top.params[name] === undefined ? value === undefined : String(top.params[name]) === value));
}

/** Closes the bell or the number search before a card is pushed: the card would land under it (96 R28). */
function closeSheet(): void {
  if (SHEET_SEGMENTS.includes(currentSegments[0] ?? '') && router.canGoBack()) router.back();
}

/**
 * Mount once in the root layout: keeps the launch route from staying under the session's screens (see
 * `root-stack.ts`). `mounted` = the root stack navigator is rendered (the session is resolved): before
 * that the container only holds the state built from the start URL, which no navigator could change.
 * Runs on every navigation state change and when the role changes (sign-in, sign-out). Routes that stay
 * keep their keys, so nothing that is on screen remounts.
 *
 * It also keeps a call link that came while nobody was signed in (`pending-link.ts`): the one other thing the
 * bottom of the app has to know between a sign-out and a sign-in.
 */
export function useRootStackKeeper(role: UserRole | null, gate: LegalStatus['gate'], mounted: boolean): void {
  // The rules of the platform stand before the call as the login form does: the link waits for both (100 §8.1).
  useCallLinkKeeper(gate === 'ok' ? role : null, mounted);
  const container = useNavigationContainerRef();
  // Read when the check runs, not when it was scheduled: the state event of a sign-in can arrive before
  // this effect re-subscribes with the new role.
  const sessionRef = useRef({ role, gate });
  useLayoutEffect(() => {
    sessionRef.current = { role, gate };
  }, [role, gate]);
  useEffect(() => {
    if (!mounted) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const check = () => {
      timer = null;
      if (!container.isReady()) return;
      const stack = rootStackOf(container.getRootState() as unknown as NavState);
      if (!stack?.key || !stack.routes) return;
      const next = normalizeRootStack(
        { index: stack.index ?? stack.routes.length - 1, routes: stack.routes as RootStackState['routes'] },
        sessionRef.current.role,
        sessionRef.current.gate,
      );
      if (!next) return;
      // A route without a key is the one put there now, under the overlay the app was opened on.
      treeUnseen = sessionRef.current.role !== null && sessionRef.current.gate === 'ok' && next.routes.some((route) => route.key === undefined);
      container.dispatch({ type: 'RESET', payload: { ...stack, index: next.index, routes: next.routes }, target: stack.key });
    };
    // Not inside the state event itself: the navigator may still be rendering the state that triggered it
    // (and the role of a sign-in is only known once that render is committed). A frame later is invisible:
    // the launch route is under other screens. One pending check at a time: it reads the latest state.
    const schedule = () => {
      if (timer === null) timer = setTimeout(check, 0);
    };
    schedule();
    const unsubscribe = container.addListener('state', schedule);
    return () => {
      if (timer !== null) clearTimeout(timer);
      unsubscribe();
    };
  }, [container, role, gate, mounted]);
}

/**
 * Opens `link` for `role` following its placement rule (see the header of `routes.ts`).
 * Returns false — and does nothing — when the role cannot open it. `role: null` — no role tree is mounted: the legal documents only.
 *
 * expo-router facts this relies on (verified on the web export): calls are applied in order, each against
 * the state the previous one produced; `dismissTo` pops stacks but cannot switch a tab; `navigate` switches
 * a tab but pushes inside a stack; `dismissAll` returns the focused stack to its first screen; a navigator
 * that has never been shown is created from the href alone, so its list must come from `withAnchor`.
 */
export function navigateTo(link: AppLink, role: UserRole | null): boolean {
  const plan = planNavigation(link, role);
  if (!plan) return false;
  if (plan.kind === 'overlay') {
    waitingDetail = null;
    replacing = false;
    closeSheet();
    router.push(toHref(plan.href));
    return true;
  }
  if (role === null) return false;
  const position = positionOf(currentSegments);
  waitingDetail = null;
  replacing = false;

  switch (plan.kind) {
    case 'tab': {
      // The section that is lit was pressed again: its page answers by coming to its top (`tab-again`).
      if (position === 'tabs' && !plan.detail && !plan.replaceRoot && standsOn(plan.root)) {
        announceTabAgain();
        break;
      }
      // What lies over that page is about to go: it hears that it was asked for by name, not uncovered by «Назад».
      if (!plan.detail) announceSectionOpened(plan.replaceRoot ?? plan.root, screenInFront());
      // The root the tab's stack has now (a segmented tab may start with either segment).
      const landing = tabLanding(plan.root, role);
      // Whether the root that stays at the bottom of the tab is known to carry `landing`'s params: only when
      // the tab is selected on its root (navigate then updates the focused root). Returning a deep stack to
      // its root, or popping down to the tabs, keeps the root that was there, with its own params (a list
      // created as an anchor even carries its detail's).
      let landingParamsKept = false;
      if (position === 'tabs') {
        // Select the tab, then return its stack to the root.
        const deep = tabIsAboveItsRoot(plan.root, role);
        router.navigate(toHref(landing));
        if (deep) router.dismissAll();
        landingParamsKept = !deep;
      } else {
        // Pops everything above the tabs (settings, a sheet, a role-stack screen) and lands on the tab root.
        router.dismissTo(toHref(landing));
      }
      // Then the root the link asks for replaces the one that is there (a segment switch, the page a detail lies
      // over, or a root whose params the link sets: `?gone=1`, a statistics period), never pushed.
      const wanted = plan.replaceRoot ?? plan.root;
      const paramsReach = landingParamsKept ? sameParams(landing.params, wanted.params) : !hasParams(wanted.params);
      if (wanted.pathname !== landing.pathname || !paramsReach) router.replace(toHref(wanted));
      // `withAnchor`: a stack that is not mounted yet is created as [its list, the detail], never the
      // detail alone. A mounted stack already has its list and simply gets the detail on top.
      if (plan.detail) pushDetail(plan.detail, plan.root, role, plan.replaceRoot !== undefined);
      break;
    }
    case 'stack': {
      // Read before the overlays go: the pop is queued, the state is still the one they are in.
      const shown = showOnTopScreen(plan.href);
      closeOverlays();
      if (!shown) router.push(toHref(plan.href));
      break;
    }
  }
  return true;
}

/**
 * Resets to the role's first tab from anywhere, leaving behind the screen it was called from.
 *
 * WHY the selected tab is popped first: «На главную» of a dead screen (a group or topic deleted on another
 * device, shown as not found) inside another tab's stack would otherwise stay on top of that tab, and the
 * next visit to the tab would land on it again. The site replaces the page on every navigation. The pop
 * must come BEFORE the tab switch: `dismissAll` acts on the focused stack, which after `navigate` is the
 * home tab's. It is sent only when the selected tab can take it (see `tabIsAboveItsRoot`).
 */
export function navigateHome(role: UserRole): void {
  waitingDetail = null;
  announceSectionOpened(homeHref(role), screenInFront());
  const home = toHref(homeHref(role));
  if (positionOf(currentSegments) === 'tabs') {
    const selected = selectedTab();
    if (selected && selected.name !== tabNameOf(homeHref(role), role) && stackIsAboveItsRoot(selected.stack)) router.dismissAll();
    const deep = tabIsAboveItsRoot(homeHref(role), role);
    router.navigate(home);
    if (deep) router.dismissAll();
  } else {
    router.dismissTo(home);
  }
}

/**
 * «Back» of a screen that a link may open by itself — a lesson's board, its PDF, the call, a page of the statistics:
 * the way the user came, or `parent` when he came by that link and nothing of his is under the screen.
 */
export function navigateBackTo(parent: AppLink, role: UserRole): void {
  if (positionOf(currentSegments) === 'tabs') {
    // «Back» on the only screen of a tab's stack would leave the tab.
    const href = stackIsAboveItsRoot(selectedTab()?.stack) ? null : hrefFor(parent, role);
    if (href) router.replace(toHref(href));
    else router.back();
    return;
  }
  const stack = currentRootStack();
  const openedByLink = treeUnseen && stack !== null && overlaysAboveTree(stack) === 1;
  if (router.canGoBack() && !openedByLink) router.back();
  else if (!navigateTo(parent, role)) navigateHome(role);
}

export type AppNavigation = {
  /** The current role can open this link (false → render plain text, A2 B.2). */
  canOpen: (link: AppLink | null | undefined) => boolean;
  /** Smart navigation by placement; false when the role cannot open the link. */
  open: (link: AppLink) => boolean;
  /** Plain push in the current stack (list → detail inside one tab). */
  push: (link: AppLink) => boolean;
  /** Replaces the current screen (segment switches, "after create / delete" redirects). */
  replace: (link: AppLink) => boolean;
  /** The page under the open bell or number search is the one `link` opens. */
  isUnderSheet: (link: AppLink) => boolean;
  /** From the bell or the number search: closes it and puts the page of `link` in the place of the one under it, not over it. */
  openInPlace: (link: AppLink) => boolean;
  /** Back; falls back to the role home when there is nothing to go back to (web reload, deep entry). */
  back: () => void;
  /** Back, or `parent` when a link opened this screen by itself (see `navigateBackTo`). */
  backTo: (parent: AppLink) => void;
  /**
   * Sets query params of the FOCUSED screen (`undefined` drops one); adds no history. A screen that has followed a link
   * drops its param with it — the review drops `assignmentId` when the flash is over, so the same homework can be asked for
   * twice (98 R24). Call it only while the screen is focused (`useScreenFocused`): the params of another page are not yours.
   */
  setParams: (params: Record<string, string | undefined>) => void;
  /** Resets to the role's first tab ("home" buttons of error and not-found states). */
  goHome: () => void;
  openSettings: () => void;
  openNotifications: () => void;
  openNumberSearch: () => void;
  /** Opens the full-screen file viewer on `files` (photos of one set, or a single document). */
  openFiles: (files: FileViewerFile[], options?: { initialIndex?: number; title?: string }) => void;
  /** Mock builds only. */
  openDemoData: () => void;
};

/**
 * Whether the screen that calls it is the focused one. A tab scene and the screens under a pushed one stay
 * mounted; polling, the lesson "join" call and refetch-on-focus must follow focus, not mounting
 * (docs/spec/03-student-homework-lesson.md, mobile notes of H2 and L1; 00 §2.3 "refetch on focus").
 */
export function useScreenFocused(): boolean {
  return useIsFocused();
}

/**
 * The page of a tab this pushed screen lies directly on — the schedule, the overview, «Звонки» — for a back link that names
 * it; null when another pushed screen or nothing is under it (then the link is «Назад»). Found once: what is under a screen
 * does not change while it is there.
 */
export function useOpenedFrom(): ScreenId | null {
  const role = useOpenRole();
  const { key } = useRoute();
  const container = useNavigationContainerRef();
  const [found, setFound] = useState(() => (role === null ? { page: null, settled: true } : openedFrom(currentRootStack(), role, key, replacing)));
  const { settled } = found;
  useEffect(() => {
    // The first answer is given before the navigators commit the state with this screen in it; the true one is there as soon as
    // their effects have run. The event alone is not enough: it may have come before this screen was drawn.
    if (settled || role === null) return;
    const ask = () => {
      const next = openedFrom(currentRootStack(), role, key);
      if (next.settled) setFound(next);
    };
    const timer = setTimeout(ask, 0);
    const unsubscribe = container.addListener('state', ask);
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [container, key, role, settled]);
  return found.page;
}

/** Navigation helpers bound to the current role; without a role tree (signed out, before the rules are accepted) — the legal documents only. */
export function useAppNavigation(): AppNavigation {
  const role = useOpenRole();

  return useMemo<AppNavigation>(() => {
    const withHref = (link: AppLink, action: (href: Href) => void): boolean => {
      if (!canOpen(link, role)) return false;
      const href = hrefFor(link, role);
      if (!href) return false;
      action(toHref(href));
      return true;
    };
    const goHome = () => {
      if (role === null) router.replace('/' as Href);
      else navigateHome(role);
    };
    return {
      canOpen: (link) => canOpen(link, role),
      open: (link) => navigateTo(link, role),
      push: (link) =>
        withHref(link, (href) => {
          replacing = false;
          router.push(href);
        }),
      replace: (link) =>
        withHref(link, (href) => {
          replacing = true;
          router.replace(href);
        }),
      isUnderSheet: (link) => {
        const href = role === null ? null : hrefFor(link, role);
        const stack = currentRootStack();
        // Also true before the navigator has the sheet in its state: nothing is over the tree then.
        return href !== null && stack !== null && paramsForSameScreen(topScreenOf(stack.routes[stack.index - overlaysAboveTree(stack)]), href) !== null;
      },
      openInPlace: (link) =>
        withHref(link, (href) => {
          closeSheet();
          replacing = true;
          router.replace(href);
        }),
      back: () => {
        if (router.canGoBack()) router.back();
        else goHome();
      },
      backTo: (parent) => {
        if (role === null) goHome();
        else navigateBackTo(parent, role);
      },
      setParams: (params) => router.setParams(params),
      goHome,
      openSettings: () => {
        closeSheet();
        router.push(toHref({ pathname: '/settings' }));
      },
      openNotifications: () => router.push(toHref({ pathname: '/notifications' })),
      openNumberSearch: () => router.push(toHref({ pathname: '/number-search' })),
      openFiles: (files, options) => {
        if (role === null || files.length === 0) return;
        const href = hrefFor({ screen: 'shared.fileViewer', files, initialIndex: options?.initialIndex }, role);
        if (!href) return;
        // Downloaded documents and the title go to the viewer in memory; the URL carries file references only.
        handOverViewerFiles(files, options?.title);
        closeSheet();
        router.push(toHref(href));
      },
      openDemoData: () => {
        closeSheet();
        router.push(toHref({ pathname: EXTRA_ROUTES.demoData }));
      },
    };
  }, [role]);
}

/**
 * A notification / search / history target for the current role (00 §3.3). `canOpen === false` means
 * the screen is not registered for this role: render the row as plain text, never as a tappable element.
 */
export function useNavTarget(target: NavTarget | null | undefined): { canOpen: boolean; open: () => void } {
  const navigation = useAppNavigation();
  const available = navigation.canOpen(target);
  return useMemo(
    () => ({
      canOpen: available,
      open: () => {
        if (target) navigation.open(target);
      },
    }),
    [available, navigation, target],
  );
}
