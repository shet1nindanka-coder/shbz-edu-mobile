import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { useRefetchOnFocus } from '@/navigation';
import { usePreferences } from '@/providers';
import { localNotifications, type ReminderPermissionState } from '@/services/notifications';
import type { ReminderCategory } from '@/services/preferences';

export type Reminders = {
  /** This device can show them at all; the browser cannot. */
  supported: boolean;
  /** Refused for good: only the device settings can allow it. Not asked yet is not a refusal — the switch shows the OS prompt. */
  denied: boolean;
  /** Switched on AND delivered: the stored wish may outlive a permission that was taken back. */
  isOn: (category: ReminderCategory) => boolean;
  /** Switches them; the OS prompt appears the first time a category is switched on, never at start-up. Whether they are on now. */
  toggle: (category: ReminderCategory, enabled: boolean) => Promise<boolean>;
};

/**
 * The local reminders and their permission, for every switch of them — «Профиль», the window of a lesson the student has just signed up
 * for. The permission changes in the system settings, where the app itself sends the user, while the screen stays mounted: it is read
 * again on the return to the app and to the screen.
 */
export function useReminders(): Reminders {
  const { preferences, setReminder } = usePreferences();
  const [permission, setPermission] = useState<ReminderPermissionState | null>(null);
  // Bumped by every read: an older read that resolves after a newer one must not overwrite it.
  const seq = useRef(0);
  const mounted = useRef(true);

  const read = useCallback(() => {
    const turn = ++seq.current;
    void localNotifications.getPermission().then((value) => {
      if (mounted.current && turn === seq.current) setPermission(value);
    });
  }, []);
  useEffect(() => {
    mounted.current = true;
    read();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') read();
    });
    return () => {
      mounted.current = false;
      subscription.remove();
    };
  }, [read]);
  useRefetchOnFocus(read);

  const supported = localNotifications.supported && permission?.status !== 'unavailable';
  const allowed = permission === null || permission.status === 'granted';
  return {
    supported,
    denied: permission?.status === 'denied',
    isOn: (category) => preferences.reminders[category] && supported && allowed,
    toggle: async (category, enabled) => {
      if (!enabled) {
        setReminder(category, false);
        return false;
      }
      // Its answer is the newest state (a re-read on the return from the prompt reads the same).
      const state = permission?.status === 'granted' ? permission : await localNotifications.requestPermission();
      if (mounted.current) setPermission(state);
      if (state.status !== 'granted') return false;
      setReminder(category, true);
      return true;
    },
  };
}
