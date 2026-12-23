/**
 * What one scripted participant sends (docs/spec/95-sync-lesson-call.md §3.4.4): a bundled picture under slow
 * camera-like motion. A small store, because the view of a video is one component for the whole call while its state
 * changes: a weak link brings a small picture, a frozen one stands still.
 *
 * Pure: `PosterVideo` draws it.
 */
import type { DemoCallVideo } from "@/domain/lesson-call-demo";

export type PosterState = {
  video: DemoCallVideo;
  /** The link lets only a small picture through, whatever was asked for. */
  weak: boolean;
  /** No new pictures. */
  frozen: boolean;
};

/** Short side of what arrives, px: the two sizes of the site (360p for small tiles, up to 1080p for the large one). */
export const POSTER_LOW_SIDE = 360;
export const POSTER_HIGH_SIDE = 1_080;

export class PosterSource {
  private readonly listeners = new Set<() => void>();

  constructor(
    /** Every picture moves in its own time. */
    readonly seed: string,
    private state: PosterState,
  ) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getState = (): PosterState => this.state;

  update(patch: Partial<Pick<PosterState, "weak" | "frozen">>): void {
    const next = { ...this.state, ...patch };
    if (next.weak === this.state.weak && next.frozen === this.state.frozen) return;
    this.state = next;
    [...this.listeners].forEach((listener) => listener());
  }
}

/** width / height of a picture as it is sent; one that arrives lying on its side is wide. */
export function posterAspect({ key, sideways }: DemoCallVideo): number {
  const upright = key === "room" ? 16 / 9 : key === "screen" ? 16 / 10 : 3 / 4;
  return sideways ? 1 / upright : upright;
}
