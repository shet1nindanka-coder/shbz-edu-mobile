import { useCallback, useState } from 'react';
import type { LayoutChangeEvent, ViewInstance } from 'react-native';

type Place = 'row' | 'figures' | 'button';
export type BesideWidths = Partial<Record<Place, number>>;

/**
 * Whether the figures and what stands beside them have room in one row; not measured yet — they do. `rest` — «⋯», the gaps and
 * the figures that may come (`roomForMarks`).
 */
export function fitsBeside({ row, figures, button }: BesideWidths, rest: number): boolean {
  if (!row || !figures || !button) return true;
  // Half a point: the widths of texts are fractions.
  return figures + button + rest <= row + 0.5;
}

/** «2/4» and the figures by the dots: green, yellow, red, grey. */
const FIGURES_MAX = 5;

/**
 * The room the figures of a homework may still take while its numbers are marked: a mark brings a figure, and if the button went to
 * another row then, the numbers under it would move from under the finger. `figure` — the width of one with its gap; `dot` — of
 * the dot of «0/4» with its gap: it goes when the green ones get a figure of their own.
 */
export function roomForMarks(
  { total, green, yellow, red, unmarked }: { total: number; green: number; yellow: number; red: number; unmarked: number },
  { figure, dot }: { figure: number; dot: number },
): number {
  const mixed = yellow > 0;
  const shown = 1 + [mixed ? green : 0, yellow, red, unmarked].filter((count) => count > 0).length;
  const most = Math.min(total + 1, FIGURES_MAX);
  return Math.max(0, (most - shown) * figure - (mixed ? 0 : dot));
}

/** Notes the width of a node as soon as it is there — before its first frame is drawn — and whenever it changes. */
function useWidth(place: Place, setWidths: (update: (known: BesideWidths) => BesideWidths) => void) {
  const note = useCallback(
    (width: number | undefined) => {
      if (width) setWidths((known) => (known[place] === width ? known : { ...known, [place]: width }));
    },
    [place, setWidths],
  );
  // Optional: a test renderer has nodes without a size.
  const ref = useCallback((node: ViewInstance | null) => note(node?.getBoundingClientRect?.().width), [note]);
  const onLayout = useCallback((event: LayoutChangeEvent) => note(event.nativeEvent.layout.width), [note]);
  return { ref, onLayout };
}

/**
 * Measures the row of a homework's figures and the button beside it; the parts are spread over their views. An upright iPad gives
 * the panel about 400 points: with «Изменить с ИИ» beside them the last of five figures went under the button. Decided by the
 * widths, not by the device: half of a split window is narrow on any of them. The first frame is drawn in its arrangement
 * already, or the button would be seen jumping to another row.
 */
export function useBeside(rest: number) {
  const [widths, setWidths] = useState<BesideWidths>({});
  const row = useWidth('row', setWidths);
  const figures = useWidth('figures', setWidths);
  const button = useWidth('button', setWidths);
  return { fits: fitsBeside(widths, rest), row, figures, button };
}
