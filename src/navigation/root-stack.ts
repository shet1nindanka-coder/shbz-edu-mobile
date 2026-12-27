/**
 * The bottom of the root stack (00 §3.1: RoleRoot REPLACES the auth stack, it does not sit above it).
 *
 * The launch route (`index`, the root anchor) only redirects. It stays in the stack underneath whatever it
 * redirected to — after a sign-in `[launch, role tree]`, after a sign-out `[launch, login]`, after a deep
 * entry `[launch, overlay]` — and once it is focused again (Android back or the iOS edge swipe on a tab
 * root, `router.back()` from an overlay) its redirect builds a NEW role tree: every tab remounts and loses
 * its state, and a screen pushed right after the back is replaced by the role's home.
 *
 * `normalizeRootStack` says how to fix such a stack: a launch route that is not the focused one is swapped
 * for the session's own bottom route (the role tree, `login` when signed out, `consent` while the rules of the platform wait to be
 * accepted), or dropped when that route
 * is already in the stack. Pure: `navigate.ts` applies the result to the live navigation state.
 */
import type { LegalStatus, UserRole } from "@/api/types";

type LegalGate = LegalStatus["gate"];

/** Route name of the launch redirect (`src/app/index.tsx`). */
export const LAUNCH_ROUTE = "index";

/** Root routes that exist without a session (the guards of `src/app/_layout.tsx`). */
const SIGNED_OUT_ROUTES: readonly string[] = [LAUNCH_ROUTE, "login", "legal/index", "legal/[slug]", "demo", "dev-ui", "dev-math", "+not-found"];

/** The rules of the platform (`auth.terms`): instead of the role tree while `gate` is «accept» (100 §8.1). */
const TERMS_ROUTE = "consent";

export type RootStackRoute = { key?: string; name: string; params?: object; state?: unknown };
export type RootStackState = { index: number; routes: readonly RootStackRoute[] };

/** The route that must be the bottom of the root stack for the session: the role tree, the rules in its place, or the login form. */
export function sessionBottomRoute(role: UserRole | null, gate: LegalGate = "ok"): string {
  if (role !== null && gate !== "ok") return TERMS_ROUTE;
  if (role === "STUDENT") return "(student)";
  if (role === "TEACHER") return "(teacher)";
  if (role === "DEVELOPER") return "(developer)";
  return "login";
}

/** Route names of the three role trees. */
const ROLE_TREES: readonly string[] = ["(student)", "(teacher)", "(developer)"];

/**
 * How many routes lie above the role tree in the root stack (settings, a sheet, the board, the call): what has to go
 * before a screen of the role's own stack can be seen. 0 on the role tree, and without one (signed out).
 */
export function overlaysAboveTree(state: RootStackState): number {
  const opened = state.routes.slice(0, state.index + 1).map((route) => route.name);
  const tree = Math.max(...ROLE_TREES.map((name) => opened.lastIndexOf(name)));
  return tree < 0 ? 0 : opened.length - 1 - tree;
}

/**
 * The root stack without a launch route under other screens; null when nothing has to change (no launch
 * route, or the launch route is the focused one and is about to redirect).
 */
export function normalizeRootStack(
  state: RootStackState,
  role: UserRole | null,
  gate: LegalGate = "ok",
): RootStackState | null {
  const stale = state.routes.some((route, index) => route.name === LAUNCH_ROUTE && index !== state.index);
  if (!stale) return null;
  const bottom = sessionBottomRoute(role, gate);
  // The bottom route of another session state is still there: the guards are swapping the trees (sign-in,
  // sign-out) and the launch route is about to redirect; act on the settled stack only.
  // The same while the role this was called with lags behind the guards: a signed-out stack, and one behind the rules, never holds a
  // signed-in screen (settings, sheets, modals).
  const others = ["login", TERMS_ROUTE, ...ROLE_TREES].filter((name) => name !== bottom);
  if (state.routes.some((route) => others.includes(route.name))) return null;
  const closed = role === null || gate !== "ok";
  if (closed && state.routes.some((route) => route.name !== bottom && !SIGNED_OUT_ROUTES.includes(route.name))) return null;
  // A focused launch route is about to become the bottom route itself. The stack then holds two of them (a link behind
  // the sign-in opened signed out: the guards leave `[launch, launch]`), and the stale one only goes: a bottom route
  // put in its place would stay as a second login form under the first.
  const redirecting = state.routes[state.index]?.name === LAUNCH_ROUTE;
  let hasBottom = redirecting || state.routes.some((route) => route.name === bottom);
  const routes: RootStackRoute[] = [];
  let focused = 0;
  state.routes.forEach((route, index) => {
    if (route.name === LAUNCH_ROUTE && index !== state.index) {
      if (hasBottom) return;
      // Created without state (the role tree starts on its own home, exactly like a cold start) and without
      // a key: the stack router mints one.
      routes.push({ name: bottom });
      hasBottom = true;
    } else {
      routes.push(route);
    }
    if (index === state.index) focused = routes.length - 1;
  });
  return { index: focused, routes };
}
