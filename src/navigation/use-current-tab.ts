import { useSegments } from 'expo-router';

import { TABS_SEGMENT } from './routes';

/**
 * The tab in front by its route name («homeworks», «lesson»); null while something lies over the tabs — the bell, the profile, a
 * screen of the role's own stack. A page that forgets its choice when the student goes to another section asks this and not
 * `useScreenFocused()`: a glance at the bell is not leaving.
 */
export function useCurrentTab(): string | null {
  const segments = useSegments() as string[];
  const tabs = segments.indexOf(TABS_SEGMENT);
  return tabs < 0 ? null : (segments[tabs + 1] ?? null);
}
