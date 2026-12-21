// Pen preferences of the lesson whiteboard (93-sync-whiteboard §3.8.5): the colours and widths of the pen
// and the marker survive a restart, under the site's localStorage key — in the device key-value storage,
// not in `PreferencesStore` (they are not an interface preference).
import { useCallback, useEffect, useRef, useState } from 'react';

import { getAppRuntime } from '@/providers';

import { DEFAULT_PEN_PREFS, PEN_PREFS_KEY, parsePenPrefs, type PenPrefs } from './board-logic';

export function useBoardPenPrefs(): [PenPrefs, (patch: Partial<PenPrefs>) => void] {
  const [prefs, setPrefs] = useState<PenPrefs>(DEFAULT_PEN_PREFS);
  // A choice made before the stored one was read must not be overwritten by it.
  const touched = useRef(false);

  useEffect(() => {
    let alive = true;
    getAppRuntime()
      .storage.getItem(PEN_PREFS_KEY)
      .then((raw) => {
        if (alive && !touched.current) setPrefs(parsePenPrefs(raw));
      })
      .catch(() => {
        // No storage: the defaults stay.
      });
    return () => {
      alive = false;
    };
  }, []);

  const update = useCallback((patch: Partial<PenPrefs>) => {
    touched.current = true;
    setPrefs((current) => {
      const next = { ...current, ...patch };
      getAppRuntime()
        .storage.setItem(PEN_PREFS_KEY, JSON.stringify(next))
        .catch(() => {
          // Not remembered; the board still works.
        });
      return next;
    });
  }, []);

  return [prefs, update];
}
