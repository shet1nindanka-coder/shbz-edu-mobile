import { useEffect, useState } from 'react';
import { useReducedMotion, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

import { VIEW_RESET, clampView, zoomView, type VideoView } from '@/domain/lesson-call-view';

import type { Size } from './layout';

const SETTLE_MS = 180;
/** One press of «+» and «−» (the site's 1.6). */
export const ZOOM_STEP = 1.6;

export type ZoomView = {
  scale: SharedValue<number>;
  x: SharedValue<number>;
  y: SharedValue<number>;
  /** The same on the UI thread: a drag moves the zoomed picture, not the window. */
  zoomedShared: SharedValue<boolean>;
  zoomed: boolean;
  box: Size;
  /** Around the middle of the box; ± one press of a button. */
  zoomBy: (factor: number) => void;
  reset: () => void;
  /** The fingers have let go: remember the place, in shares of the box. */
  settled: (view: VideoView) => void;
};

/**
 * Zoom and shift of the large video. They are kept per participant and angle in `engine.views`, in shares of the box, so
 * the page, the whiteboard and the window show the same place of the notebook (95 §3.9.2).
 */
export function useZoomView(views: Map<string, VideoView>, viewKey: string | null, box: Size): ZoomView {
  const reducedMotion = useReducedMotion();
  const duration = reducedMotion ? 0 : SETTLE_MS;
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const zoomedShared = useSharedValue(false);
  const [zoomed, setZoomed] = useState(false);
  const { width, height } = box;

  const mark = (next: VideoView) => {
    const now = next.scale > 1.01;
    zoomedShared.set(now);
    setZoomed(now);
  };

  // Another participant, another angle or another place: the remembered part of the picture, or the whole of it.
  const [shown, setShown] = useState('');
  const place = `${viewKey ?? ''} ${width} ${height}`;
  const saved = viewKey ? views.get(viewKey) : undefined;
  const isZoomed = (saved?.scale ?? 1) > 1.01;
  if (shown !== place) {
    setShown(place);
    setZoomed(isZoomed);
  }
  useEffect(() => {
    const stored = viewKey ? views.get(viewKey) : undefined;
    const next = stored ? clampView({ scale: stored.scale, x: stored.x * width, y: stored.y * height }, { width, height }) : VIEW_RESET;
    scale.set(next.scale);
    x.set(next.x);
    y.set(next.y);
    zoomedShared.set(next.scale > 1.01);
  }, [height, scale, viewKey, views, width, x, y, zoomedShared]);

  const remember = (next: VideoView) => {
    if (viewKey && width > 0 && height > 0) views.set(viewKey, { scale: next.scale, x: next.x / width, y: next.y / height });
    mark(next);
  };
  const moveTo = (next: VideoView) => {
    scale.set(withTiming(next.scale, { duration }));
    x.set(withTiming(next.x, { duration }));
    y.set(withTiming(next.y, { duration }));
    remember(next);
  };

  return {
    scale,
    x,
    y,
    zoomedShared,
    zoomed,
    box,
    zoomBy: (factor) => {
      const stored = viewKey ? views.get(viewKey) : undefined;
      const current = stored ? { scale: stored.scale, x: stored.x * width, y: stored.y * height } : VIEW_RESET;
      moveTo(zoomView(current, factor, { x: 0, y: 0 }, { width, height }));
    },
    reset: () => moveTo(VIEW_RESET),
    settled: remember,
  };
}
