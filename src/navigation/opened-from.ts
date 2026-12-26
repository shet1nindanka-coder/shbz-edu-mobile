/**
 * «Where was this screen opened from»: the page of a tab that lies directly under it, for a back link that names it
 * («расписание», not «занятия», over a lesson opened from the schedule).
 *
 * Pure: `navigate.ts` reads the navigation state and holds the answer (`useOpenedFrom`).
 */
import type { ScreenId, UserRole } from "@/api/types";

import { overlaysAboveTree, type RootStackState } from "./root-stack";
import { TABS_SEGMENT, hrefFor, tabSegmentPatterns, tabSegmentScreen, type AppLink } from "./routes";
import { tabsForRole } from "./tabs";

type StateLike = { index?: number; routes?: readonly RouteLike[] };
type RouteLike = { key?: string; name: string; state?: unknown };

/** One screen of the pile the user sees the top of; `page` — it is a page of a tab, not something pushed. */
type PileScreen = { key: string | undefined; page: ScreenId | null };

/** The page a tab begins with now: its section, or another page of it («Звонки», «Черновики ДЗ»). */
function pageOfTab(tab: RouteLike, role: UserRole): ScreenId | null {
  const section = tabsForRole(role).find((candidate) => candidate.name === tab.name)?.section;
  const tabRoot = section && hrefFor({ screen: section } as AppLink, role)?.pathname;
  if (!section || !tabRoot) return null;
  const first = (tab.state as StateLike | undefined)?.routes?.[0]?.name;
  return first && tabSegmentPatterns(tabRoot).length > 1 ? tabSegmentScreen(tabRoot, first, role) : section;
}

/** The screens a route stands for, the lowest first: of the tabs only the selected one, of a stack every screen up to its top. */
function pileOf(route: RouteLike, role: UserRole): PileScreen[] {
  const state = route.state as StateLike | undefined;
  const isTabs = route.name.endsWith(TABS_SEGMENT);
  if (!state?.routes?.length) return [{ key: isTabs ? undefined : route.key, page: null }];
  const index = state.index ?? state.routes.length - 1;
  if (!isTabs) return state.routes.slice(0, index + 1).flatMap((child) => pileOf(child, role));
  const tab = state.routes[index];
  if (!tab) return [];
  const [root, ...pushed] = pileOf(tab, role);
  return root ? [{ ...root, page: pageOfTab(tab, role) }, ...pushed] : [];
}

/**
 * What lies directly under the screen with this route key. `page` — a page of the dock or the second page of its section; null
 * when another pushed screen is there, or nothing, or nobody has been in the tabs yet. `settled` — the screen is in the state; a
 * screen that is being drawn for the first time is not (the navigators commit after it), then the answer is what it is pushed
 * over — or, when it `replaces` the screen on top, what that one lay on.
 */
export function openedFrom(root: RootStackState | null, role: UserRole, key: string, replaces = false): { page: ScreenId | null; settled: boolean } {
  if (!root) return { page: null, settled: false };
  const treeIndex = root.index - overlaysAboveTree(root);
  const pile = root.routes.slice(treeIndex, root.index + 1).flatMap((route) => pileOf(route, role));
  const own = pile.findIndex((screen) => screen.key === key);
  const under = own >= 0 ? pile[own - 1] : pile.at(replaces ? -2 : -1);
  return { page: under?.page ?? null, settled: own >= 0 };
}
