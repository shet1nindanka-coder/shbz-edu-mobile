/**
 * Interface preferences belong to a user (docs/spec/93-sync-shell.md §3.8, the site's
 * `lib/interface-prefs.ts`, owner 09.12.2026: on a shared device a child got the parent's settings). Next to
 * the theme and hints the device remembers whose they are (`shbz-prefs-owner`); when another user signs in,
 * the theme and hints go back to their defaults (system theme, hints off) and the device passes to that
 * user. Settings saved before this rule (no owner) stay with whoever signs in first.
 *
 * The language is not reset (as on the site), and neither are the app-only device switches
 * (`shbz-app-device`: biometric lock, reminders) — they belong to the phone. Neither is the list of those who have put the hints
 * away here (`shbz-hints-refused`, 102 · 1.4): it is what remembers it when the value itself is erased. The app has no legacy
 * `tutorflow-*` keys to clear.
 *
 * Pure: the storage is injected (the same one as the other preferences — a user id is not a secret).
 */
import { PREFERENCE_KEYS, type KeyValueStorage } from "./preferences-store";

export const PREFS_OWNER_STORAGE_KEY = PREFERENCE_KEYS.owner;

/** Keys a change of owner clears: the theme and the hints. */
export const PREFS_OWNER_RESET_KEYS = [PREFERENCE_KEYS.themeMode, PREFERENCE_KEYS.hints] as const;

export type PrefsOwnerAction = "keep" | "claim" | "reset";

/** keep — this user's settings; claim — nobody owned them; reset — they are someone else's. */
export function resolvePrefsOwnerAction(storedOwner: string | null, userId: string): PrefsOwnerAction {
  if (!storedOwner) return "claim";
  return storedOwner === userId ? "keep" : "reset";
}

/**
 * Applies the rule to the storage. Resolves `true` when the theme and hints were reset — the caller then puts
 * the defaults in effect for this run (the stored values are already gone).
 *
 * A storage that cannot be read changes nothing (whose settings they are is unknown); a failed write is
 * skipped — a sign-in is never blocked by the preferences.
 */
export async function applyPrefsOwner(storage: KeyValueStorage, userId: string): Promise<boolean> {
  let storedOwner: string | null;
  try {
    storedOwner = await storage.getItem(PREFS_OWNER_STORAGE_KEY);
  } catch {
    return false;
  }

  const action = resolvePrefsOwnerAction(storedOwner, userId);
  if (action === "keep") return false;

  if (action === "reset") {
    for (const key of PREFS_OWNER_RESET_KEYS) {
      await attempt(() => storage.removeItem(key));
    }
  }
  await attempt(() => storage.setItem(PREFS_OWNER_STORAGE_KEY, userId));
  return action === "reset";
}

async function attempt(write: () => Promise<void>): Promise<void> {
  try {
    await write();
  } catch {
    // The rule still applies in memory for this run; the storage simply does not remember it.
  }
}
