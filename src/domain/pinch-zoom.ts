/**
 * What the fingers on a zoomed picture do with it — the large video of a call (docs/spec/95-sync-lesson-call.md §3.9.2:
 * «pinch around the fingers, drag when zoomed») and a photo in the viewer. The pinch and the drag are two recognisers that
 * see the same fingers at the same time, so only one of them may move the picture: two fingers are the pinch's, one is the
 * drag's, and whoever takes over goes on from where the picture is now.
 *
 * Pure, and worklets: `tests/pinch-zoom.test.ts`.
 */
import { VIEW_MAX_SCALE, type VideoView } from "./lesson-call-view";

type Size = { width: number; height: number };

/** From the centre of the box, as in `zoomView`. */
export type Point = { x: number; y: number };

/** How small and how large the picture may be under the fingers. */
export type ZoomLimits = { min: number; max: number };

/** The large video stops at its limits at once; the viewer lets a pinch a little past its own and springs back. */
export const VIDEO_ZOOM: ZoomLimits = { min: 1, max: VIEW_MAX_SCALE };

export type Hand = {
  /** The picture, the middle of the fingers and the factor of the recogniser when the pinch took hold. */
  pinch: { view: VideoView; middle: Point; factor: number } | null;
  /** Where the picture stands less the way of the drag. */
  drag: Point | null;
};

export const FREE_HAND: Hand = { pinch: null, drag: null };

/** The picture covers the box: it goes no further than half of what is beyond it. A smaller one stands in the middle. */
export function holdEdges(view: VideoView, box: Size): VideoView {
  "worklet";
  const maxX = Math.max(0, (box.width * (view.scale - 1)) / 2);
  const maxY = Math.max(0, (box.height * (view.scale - 1)) / 2);
  // "+ 0" removes −0.
  return { scale: view.scale, x: Math.min(maxX, Math.max(-maxX, view.x)) + 0, y: Math.min(maxY, Math.max(-maxY, view.y)) + 0 };
}

/** The place of the notebook that was at `from` goes with the fingers to `to`; only the edge of the picture stops it. */
export function pinchView(start: VideoView, factor: number, from: Point, to: Point, box: Size, limits: ZoomLimits): VideoView {
  "worklet";
  const scale = Math.min(limits.max, Math.max(limits.min, start.scale * factor));
  const ratio = scale / start.scale;
  return holdEdges({ scale, x: to.x - (from.x - start.x) * ratio, y: to.y - (from.y - start.y) * ratio }, box);
}

type Moved = { hand: Hand; view: VideoView };

export function pinchMoved(hand: Hand, view: VideoView, event: { factor: number; middle: Point; fingers: number }, box: Size, limits: ZoomLimits): Moved {
  "worklet";
  // An iPhone goes on with the pinch when one of the fingers has gone: its middle is now the other finger, half a hand
  // away. (A trackpad pinches with none.)
  if (event.fingers === 1) return { hand: { pinch: null, drag: hand.drag }, view };
  const pinch = hand.pinch ?? { view, middle: event.middle, factor: event.factor };
  return { hand: { pinch, drag: null }, view: pinchView(pinch.view, event.factor / pinch.factor, pinch.middle, event.middle, box, limits) };
}

/** `way` — how far the drag has gone since it began. */
export function dragMoved(hand: Hand, view: VideoView, event: { way: Point; fingers: number }, box: Size): Moved {
  "worklet";
  if (hand.pinch && event.fingers !== 1) return { hand, view };
  const drag = hand.drag ?? { x: view.x - event.way.x, y: view.y - event.way.y };
  return { hand: { pinch: null, drag }, view: holdEdges({ scale: view.scale, x: drag.x + event.way.x, y: drag.y + event.way.y }, box) };
}

/** How much a picture shown whole in `box` is drawn smaller than it is. */
function fitOf(picture: Size, box: Size): number {
  return Math.min(box.width / picture.width, box.height / picture.height);
}

/**
 * The window has changed its shape under a zoomed photo — an iPad was turned, another app came beside it. The place of the notebook that
 * was in the middle stays in the middle, and a centimetre of the sheet stays a centimetre: the photo is fitted into the new box anew,
 * and with the same factor over another fit Полина looked for her line again. Only the limits and the edges change that.
 */
export function turnedView(view: VideoView, picture: Size | null, before: Size, after: Size, limits: ZoomLimits): VideoView {
  if (before.width <= 0 || before.height <= 0 || after.width <= 0 || after.height <= 0) return view;
  const whole = picture && picture.width > 0 && picture.height > 0 ? picture : before;
  const fit = fitOf(whole, after) / fitOf(whole, before);
  const scale = Math.min(limits.max, Math.max(limits.min, view.scale / fit));
  // What is drawn `ratio` times larger than it was: 1 unless a limit has held it.
  const ratio = (scale * fit) / view.scale;
  return holdEdges({ scale, x: view.x * ratio, y: view.y * ratio }, after);
}
