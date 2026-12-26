import { useEffect, useRef } from 'react';

import { useScreenFocused } from '@/navigation';

/**
 * Runs `leave` when the screen loses the focus. For the banners about something that was pressed: a tab stays mounted, and «Не удалось…» of
 * an hour ago met the teacher when he came back to the section — about a thing he had done long since. One that comes while he is
 * away waits for him.
 */
export function useOnLeave(leave: () => void): void {
  const focused = useScreenFocused();
  const latest = useRef(leave);
  useEffect(() => {
    latest.current = leave;
  });
  const was = useRef(focused);
  useEffect(() => {
    if (was.current && !focused) latest.current();
    was.current = focused;
  }, [focused]);
}
