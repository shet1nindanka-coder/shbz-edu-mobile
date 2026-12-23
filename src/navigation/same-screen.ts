/**
 * «The same screen asked for again» (98 R24): a link whose screen and path params are those of the screen on top of the
 * role's stack sets its query params instead of pushing a twin — the bell opened over the review of a student, then his
 * homework tapped there, must show the card on the page that is open, and «back» must not lead to the same page.
 *
 * Pure: `navigate.ts` reads the navigation state and dispatches the result.
 */
import type { AppHref } from "./routes";

type StateLike = { key?: string; index?: number; routes?: readonly RouteLike[] };
type RouteLike = { key?: string; name: string; params?: object; state?: unknown };

/** `key` of the route and of the navigator that holds it: an action for a screen that is not focused names both. */
export type TopScreen = { key: string; navigatorKey: string; pattern: string; params: Readonly<Record<string, unknown>> };

/**
 * The focused leaf of a navigation state as a route pattern: the names on the way down, without the route groups and
 * the trailing `index` — «(teacher)» › «teacher/students/[studentId]/review» is «/teacher/students/[studentId]/review».
 * null when it has no key yet (a state that is still being built) or is no page inside a navigator.
 */
export function topScreenOf(route: RouteLike | undefined): TopScreen | null {
  const names: string[] = [];
  let leaf = route;
  let navigatorKey: string | undefined;
  while (leaf) {
    names.push(leaf.name);
    const state = leaf.state as StateLike | undefined;
    const routes = state?.routes;
    if (!routes || routes.length === 0) break;
    navigatorKey = state.key;
    leaf = routes[state.index ?? routes.length - 1];
  }
  if (!leaf?.key || !navigatorKey) return null;
  const segments = names
    .join("/")
    .split("/")
    .filter((segment) => segment !== "" && !/^\(.+\)$/.test(segment));
  if (segments.at(-1) === "index") segments.pop();
  return { key: leaf.key, navigatorKey, pattern: `/${segments.join("/")}`, params: (leaf.params ?? {}) as Record<string, unknown> };
}

/** Names of the path params of a pattern: «[studentId]» → «studentId». */
function pathParamsOf(pattern: string): string[] {
  return [...pattern.matchAll(/\[(\w+)\]/g)].map((match) => match[1] ?? "");
}

/**
 * The params that turn the screen on top into the one `href` asks for: its query, and `undefined` for a query param the
 * link does not have. null — another screen, or the same one for another student, lesson, … (then it is pushed).
 */
export function paramsForSameScreen(top: TopScreen | null, href: AppHref): Record<string, string | undefined> | null {
  if (!top || top.pattern !== href.pathname) return null;
  const wanted = href.params ?? {};
  const inPath = pathParamsOf(href.pathname);
  if (!inPath.every((name) => String(top.params[name] ?? "") === String(wanted[name] ?? ""))) return null;
  const next: Record<string, string | undefined> = {};
  for (const name of Object.keys(top.params)) if (!inPath.includes(name) && !name.startsWith("_")) next[name] = undefined;
  for (const [name, value] of Object.entries(wanted)) if (!inPath.includes(name)) next[name] = value === undefined ? undefined : String(value);
  return next;
}
