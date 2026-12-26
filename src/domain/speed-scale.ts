// [MOBILE] The values of «Скорость решения» as a person reads them. A bare «8» said neither of how many nor which end is the
// fast one, and the line that explains it is a hint, off for whoever has the hints off. Pure.
import { format } from "@/lib/i18n/format";

/** The ends of the scale: `META_LIMITS.speed` of the contract, which the domain does not import (a test holds them equal). */
export const SPEED_ENDS = { min: 1, max: 10 } as const;

export type SpeedScaleTexts = {
  /** «{n} из 10» */
  of: string;
  /** «1 — медленно», «10 — быстро»: the two ends in the open list. */
  slow: string;
  fast: string;
};

/** 1…10 for a select: `label` in the open list, `shortLabel` in the closed field where the two differ. */
export function speedScale({ of, slow, fast }: SpeedScaleTexts): { value: number; label: string; shortLabel?: string }[] {
  const { min, max } = SPEED_ENDS;
  return Array.from({ length: max - min + 1 }, (_, index) => {
    const value = min + index;
    const text = format(of, { n: value });
    const end = value === min ? slow : value === max ? fast : null;
    return end === null ? { value, label: text } : { value, label: end, shortLabel: text };
  });
}
