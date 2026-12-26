// Pure rules of the student «Обзор» (site `app/(dashboard)/student/page.tsx`, 93-sync-student S1). No React.
import type { StudentProgressCountsDto } from "@/api/types";
import { progressBarShares } from "@/domain/student-progress";

/** The four parts of a thin status bar, as `StatusBar` takes them (flex weights that sum to 100). */
export type ProgressBarParts = { green: number; yellow: number; red: number; none: number };

/**
 * The bar of one «Мой прогресс» topic: the site's shares (`progressBarShares` — a non-empty status is at least
 * 2 % wide, so one marked number of fifty is still seen), and the unmarked rest as the empty track.
 */
export function progressBarParts(counts: StudentProgressCountsDto): ProgressBarParts {
  const shares = progressBarShares(counts);
  const none = Math.max(0, 100 - shares.green - shares.yellow - shares.red);
  return { ...shares, none };
}

/** Route name of the tab «обзор» (`useCurrentTab`). */
export const HOME_TAB = "(home)";

/** A number was opened from the sheet of a topic: `leaving` — its page is on the way, `over` — it lies over the overview. */
export type ProgressReturn = "leaving" | "over";

/**
 * Where a student who opened a number from «Мой прогресс» is now (`tab` — null while something lies over the tabs). `back` — the
 * overview is in front again: the sheet of the topic opens once more. Another tab in front — he has gone elsewhere, and it is
 * forgotten.
 */
export function progressReturn(state: ProgressReturn | null, tab: string | null): ProgressReturn | "back" | null {
  if (state === null) return null;
  if (tab === null) return "over";
  if (tab !== HOME_TAB) return null;
  return state === "over" ? "back" : "leaving";
}
