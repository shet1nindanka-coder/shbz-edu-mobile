import { useCallback, useEffect, useRef } from 'react';

/** The second tap of a double tap comes within this time (the site's `ClickShield`, components/click-shield.tsx). */
export const CLICK_SHIELD_MS = 350;

/**
 * Presses on the controls that decide a photo are ignored for the first `CLICK_SHIELD_MS` after it has appeared: the
 * second tap of a double tap on «Без обрезки» decided the NEXT photo of the queue, which the student had not seen
 * (95-sync-student §2.2 item 9). Mount it with the photo; the handlers of the deciding controls ask the returned
 * function first: false — this press is not for them.
 */
export function useClickShield(): () => boolean {
  const open = useRef(false);
  useEffect(() => {
    // A timer, not a comparison of clocks: the device's clock may be moved.
    const timer = setTimeout(() => {
      open.current = true;
    }, CLICK_SHIELD_MS);
    return () => clearTimeout(timer);
  }, []);
  return useCallback(() => open.current, []);
}
