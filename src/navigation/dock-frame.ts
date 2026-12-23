/**
 * Where the dock is, for a layer that has to stand next to it (the floating window of a call and its «вернуться» chip,
 * 96 R4): whether it is on screen now and how much room it takes from the bottom edge.
 *
 * The same numbers as `DockHost` (dock.tsx) works with, computed on their own: that file draws the dock and nothing
 * else depends on its insides. `tests/dock-frame.test.ts` compares the constants of the two. Pure; the hook is
 * `useDockFrame()` in `use-dock-frame.ts`.
 */
import type { UserRole } from "@/api/types";
import type { ThemeSizes, ThemeSpace } from "@/theme/metrics";

/** First route segments under which the dock is shown: the three role trees and settings. */
export const DOCK_SEGMENTS: readonly string[] = ["(student)", "(teacher)", "(developer)", "settings"];

/** Gap between the dock and whatever ends above it. */
export const DOCK_CLEARANCE = 12;

export type DockFrameInput = {
  /** null = signed out: there is no dock at all. */
  role: UserRole | null;
  /** First segment of the focused route (`useSegments()[0]`). */
  segment: string | undefined;
  /** The dock leaves while the keyboard is up. */
  keyboardUp: boolean;
  /** Safe-area inset of the bottom edge. */
  bottomInset: number;
  tablet: boolean;
  sizes: Pick<ThemeSizes, "dock" | "dockBottom">;
  space: Pick<ThemeSpace, "xs">;
};

export type DockFrame = {
  /** The dock is on screen now. */
  shown: boolean;
  /**
   * Room from the bottom edge of the window to `DOCK_CLEARANCE` above the dock, the home indicator included — what
   * `useDockInset()` gives a screen. It does not depend on `shown` (a layer that moves with the dock knows where it
   * comes back to); 0 signed out.
   */
  inset: number;
};

export function dockFrame({ role, segment, keyboardUp, bottomInset, tablet, sizes, space }: DockFrameInput): DockFrame {
  if (role === null) return { shown: false, inset: 0 };
  // Above the home indicator, never glued to the edge.
  const bottom = Math.max(bottomInset, sizes.dockBottom) + (tablet ? 0 : space.xs);
  return {
    shown: !keyboardUp && DOCK_SEGMENTS.includes(segment ?? ""),
    inset: bottom + sizes.dock.height + DOCK_CLEARANCE,
  };
}
