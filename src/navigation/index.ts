// Navigation of the app. Pure parts (`registry`, `targets`, `routes`, `tabs`) are importable from tests
// by their own paths; this barrel adds the React / expo-router half.
//
//   useAppNavigation()   open / push / replace / back / goHome / openFiles / openSettings …
//   useNavTarget(target) { canOpen, open } for notification, search and history targets
//   useOpenedFrom()      the page of a tab right under this pushed screen (its back link), or null
//   linkAfterSignIn({ passwordWeak })   what opens over the home after a sign-in (the shell asks once)
//   useDockFrame()       { shown, inset } of the dock, for a layer that stands above it
//   navigateTo(link, role)   imperative form (reminder taps)
//   useCurrentTab()          route name of the tab in front, null under an overlay or a pushed screen
//   useScreenFocused()       the screen is the focused one (joins, keep-awake)
//   useFrontPage()           focused, or covered by something of the root stack that was opened over it (a file, the bell)
//   useScreenLive()          focused AND the app is in the foreground (interval polling)
//   useVisit()               a number that grows with every return to the screen, from another page or to the app after a while
//   useStillHere()           () => still mounted and focused: ask it before navigating when a request ends
//   useTabAgain(callback)    the lit item of the dock was pressed again while this screen is in front (from `@/ui`)
//   useSectionOpened(screen, callback)   this section was opened by the dock or a link, not by «Назад»; heard under what lies over it too
//   useRefetchOnFocus(queries, { always? })   refetch on return to the screen
export {
  navigateBackTo,
  navigateHome,
  navigateTo,
  useAppNavigation,
  useNavTarget,
  useOpenedFrom,
  useRootStackKeeper,
  useScreenFocused,
  useTrackPosition,
  type AppNavigation,
} from './navigate';
export {
  EXTRA_ROUTES,
  canOpen,
  homeHref,
  hrefFor,
  hrefToPath,
  parseAppLink,
  planNavigation,
  positionOf,
  routeFor,
  type AppHref,
  type AppLink,
  type FileViewerFile,
  type NavigationPlan,
  type RouteDefinition,
  type RoutePlacement,
  type ScreenParams,
  type StatsPeriodParams,
  type TeacherSortParam,
} from './routes';
export { LAUNCH_ROUTE, normalizeRootStack, sessionBottomRoute } from './root-stack';
export { linkAfterSignIn } from './pending-link';
export { Dock, DockHost, type DockProps } from './dock';
export { dockFrame, type DockFrame, type DockFrameInput } from './dock-frame';
export { useCurrentTab } from './use-current-tab';
export { useDockFrame } from './use-dock-frame';
export { useFrontPage } from './use-front-page';
export { useRefetchOnFocus, type FocusQuery, type RefetchOnFocusOptions } from './use-refetch-on-focus';
export { useScreenLive } from './use-screen-live';
export { useSectionOpened } from './use-section-opened';
export { useStillHere } from './use-still-here';
export { useVisit } from './use-visit';
export { useTabAgain } from '@/ui';
export {
  dockActiveIndex,
  dockHasMore,
  dockOverflow,
  dockSections,
  moreSections,
  navItemOf,
  navLabel,
  sectionOfPath,
  tabsForRole,
  type DockLayout,
  type TabDefinition,
} from './tabs';
