/**
 * Who has switched the hints off on this phone (102 · 1.4). A new pupil gets them by himself, and the value of the switch is erased when another user
 * signs in (`prefs-owner.ts`): without this list a brother's sign-in would give them again to the sister who had put them away.
 *
 * A user id is not a secret; the list is short, and the oldest goes first. Pure: the storage is injected. tests/hints-offer.test.ts.
 */
export const HINTS_REFUSED_KEPT = 20;

/** The ids of a stored list; anything malformed is nobody. */
export function parseHintsRefused(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string" && id.length > 0) : [];
  } catch {
    return [];
  }
}

/** The list after his press: off — he is the last of it, on — he is not in it. null — it stays as it is. */
export function withHintsChoice(refused: readonly string[], userId: string, hints: "on" | "off"): string[] | null {
  const others = refused.filter((id) => id !== userId);
  if (hints === "off") return [...others, userId].slice(-HINTS_REFUSED_KEPT);
  return others.length === refused.length ? null : others;
}
