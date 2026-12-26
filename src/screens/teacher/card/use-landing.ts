import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { useTheme } from '@/theme';

/** The rows are laid out in the new window before the page is moved to one of them. */
const LAID_OUT_MS = 60;

export type LandingOptions = {
  /**
   * What the teacher has opened himself: by a press, or by a link. Null — the page had opened it by itself, or he has folded it since: nothing
   * is brought along, and what he has closed stays closed.
   */
  openId: string | null;
  /** Makes it an open card of the narrow page; not asked on a wide one, where it is the selected row already. */
  unfold: (id: string) => void;
  /** Its place in the list now; below zero — it is not there yet. */
  indexOf: (id: string) => number;
  /** Brings it to the top of the list, at once: the page has changed as a whole. */
  land: (id: string, index: number) => void;
};

/**
 * The window became narrow or wide under a list whose items are cards that unfold on a phone and a list beside its panel on a tablet (an
 * iPad split in halves, turned from a half). The two arrangements knew nothing of each other: the half opened at its top with everything
 * folded, and the homework in hand had to be found again.
 */
export function useLanding({ openId, unfold, indexOf, land }: LandingOptions): void {
  const { tablet } = useTheme();
  const [landing, setLanding] = useState<{ id: string; seq: number } | null>(null);
  const [wasTablet, setWasTablet] = useState(tablet);
  if (tablet !== wasTablet) {
    setWasTablet(tablet);
    if (openId !== null) {
      if (!tablet) unfold(openId);
      setLanding((current) => ({ id: openId, seq: (current?.seq ?? 0) + 1 }));
    }
  }

  const id = landing?.id ?? null;
  const seq = landing?.seq ?? 0;
  const index = id === null ? -1 : indexOf(id);
  const landed = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const landOn = useEffectEvent((to: string, at: number) => land(to, at));
  useEffect(() => {
    if (id === null || index < 0 || landed.current === seq) return;
    landed.current = seq;
    timer.current = setTimeout(() => landOn(id, index), LAID_OUT_MS);
  }, [id, seq, index]);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
}
