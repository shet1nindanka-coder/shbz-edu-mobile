import { useEffect, useState } from 'react';

import { useTheme } from '@/theme';

/** The exit of a sheet, and a margin for the commit that takes its window away. */
const MARGIN_MS = 140;

/** How long a window that reports no «closed» takes to leave the screen. */
export function useWindowExitMs(): number {
  return useTheme().motion.duration.sheetOut + MARGIN_MS;
}

/**
 * Whether no window of the page is open and the last one has slid away: two modals must never overlap (iOS refuses the second one). A
 * tablet that becomes narrow with «Перенести» open over it owes the teacher the sheet of the student he was at — after «Перенести».
 */
export function useWindowGone(open: boolean): boolean {
  const exitMs = useWindowExitMs();
  const [gone, setGone] = useState(!open);
  if (open && gone) setGone(false);
  useEffect(() => {
    if (open || gone) return;
    const timer = setTimeout(() => setGone(true), exitMs);
    return () => clearTimeout(timer);
  }, [open, gone, exitMs]);
  return gone && !open;
}
