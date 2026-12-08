// React binding of the dictionaries: `useI18n()` → `{ locale, dict, m, setLocale, zone, zoneEpoch }`.
//
// The provider is controlled: whoever owns the preference (the preferences service persists the choice
// under the site's name `shbz-lang`) passes the current `locale` and receives the user's choice through
// `onChangeLocale`. Both languages are bundled, so a switch re-renders immediately with no loading state.
//
// `zone` is the display time zone (docs/spec/91-sync-shell.md §2.2 item 7): the device zone — every date the
// user reads or enters. The site's `useI18n()` returns `timeZone` the same way. Rules (streaks, timeline,
// week buckets, parent-call days) stay in `SCHOOL_ZONE` and never read this value. `zoneEpoch` changes when
// the app returns to the foreground (the device may have travelled), so memoised labels can depend on it.
import { createContext, useContext, useMemo, type ReactNode } from "react";

import type { Dictionary } from "@/lib/i18n/dictionary";
import { DEVICE_ZONE, type DisplayZone } from "@/domain/time-zone";
import { DEFAULT_LOCALE, parseLocale, type Locale } from "@/lib/i18n/locale";

import { getDictionary } from "./get-dictionary";
import { getMobileDictionary, type MobileDictionary } from "./mobile";

export type I18nValue = {
  locale: Locale;
  /** Site dictionary (same keys as on the site, all sections). */
  dict: Dictionary;
  /** Mobile-only strings: `m.<area>.<key>`. */
  m: MobileDictionary;
  /** Asks the owner of the preference to switch the language. */
  setLocale: (locale: Locale) => void;
  /** Display zone of every date on screen and in pickers (the device zone; tests inject a fixed one). */
  zone: DisplayZone;
  /** Bumped when the app returns to the foreground: a dependency for memoised date labels. */
  zoneEpoch: number;
};

function buildValue(locale: Locale, setLocale: (locale: Locale) => void, zone: DisplayZone, zoneEpoch: number): I18nValue {
  return { locale, dict: getDictionary(locale), m: getMobileDictionary(locale), setLocale, zone, zoneEpoch };
}

// Without a provider the app still renders in the default language (useful for isolated component tests);
// `setLocale` is then a no-op because nobody owns the preference.
const I18nContext = createContext<I18nValue>(buildValue(DEFAULT_LOCALE, () => undefined, DEVICE_ZONE, 0));

export type I18nProviderProps = {
  locale: Locale;
  onChangeLocale: (locale: Locale) => void;
  /** Defaults to `DEVICE_ZONE`. */
  zone?: DisplayZone;
  /** The owner bumps it on every return to the foreground (`AppState` → `active`). */
  zoneEpoch?: number;
  children: ReactNode;
};

export function I18nProvider({ locale, onChangeLocale, zone = DEVICE_ZONE, zoneEpoch = 0, children }: I18nProviderProps) {
  // A corrupted stored value must not blank the UI: anything unknown renders as the default language.
  const safeLocale = parseLocale(locale);
  const value = useMemo(
    () => buildValue(safeLocale, onChangeLocale, zone, zoneEpoch),
    [safeLocale, onChangeLocale, zone, zoneEpoch]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
