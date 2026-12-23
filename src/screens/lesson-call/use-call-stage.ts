import { useEffect, useState } from 'react';
import { PixelRatio } from 'react-native';

import type { CallQuality } from '@/domain/lesson-call-view';
import type { CallEngine, CallSnapshot, CallTile } from '@/services/call';

import { qualityPlan, weakNow } from './logic';

/** A bad picture is named only when it lasts: on a change of the size it is small for a couple of seconds. */
const WEAK_AFTER_MS = 7_000;

/**
 * What size every tile needs and whose link is weak (the site's `use-call-stage.ts`). One and the same for the page and
 * for the window: both show one call.
 */
export function useCallQuality(input: {
  engine: CallEngine;
  snapshot: CallSnapshot;
  main: CallTile | null;
  visible: boolean;
  showOthers: boolean;
  zoomed: boolean;
  /** In points. */
  mainWidth: number;
  tileWidth: number;
}) {
  const { engine, snapshot, main } = input;
  const mainKey = main?.key ?? null;
  const [owner] = useState(() => ({}));
  const pixels = PixelRatio.get();
  const plan = qualityPlan({
    tiles: snapshot.tiles,
    mainKey,
    pinnedKey: snapshot.pinnedKey,
    visible: input.visible,
    showOthers: input.showOthers,
    zoomed: input.zoomed,
    mainWidth: input.mainWidth * pixels,
    tileWidth: input.tileWidth * pixels,
  });

  // The plan itself is new on every render; the engine hears of it only when it has changed.
  const wanted = JSON.stringify([...plan]);
  useEffect(() => engine.setQuality(owner, new Map(JSON.parse(wanted) as [string, CallQuality][])), [engine, owner, wanted]);
  useEffect(() => () => engine.clearQuality(owner), [engine, owner]);

  // What arrives now belongs to the large tile of now.
  const [seen, setSeen] = useState<{ key: string | null; received: number; frozen: boolean }>({ key: null, received: 0, frozen: false });
  if (seen.key !== mainKey) setSeen({ key: mainKey, received: 0, frozen: false });

  const quality = (mainKey && plan.get(mainKey)) || 'off';
  const now = weakNow(snapshot, main, quality, seen.key === mainKey ? seen.received : 0);
  const weakKey = now ? `${now} ${mainKey}` : null;
  const [lasting, setLasting] = useState<string | null>(null);
  useEffect(() => {
    if (!weakKey) return;
    const timer = setTimeout(() => setLasting(weakKey), WEAK_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setLasting(null);
    };
  }, [weakKey]);

  return {
    qualityOf: (tile: CallTile): CallQuality => (tile.self ? 'high' : (plan.get(tile.key) ?? 'off')),
    weak: weakKey !== null && lasting === weakKey ? now : null,
    frozen: seen.key === mainKey && seen.frozen,
    onSize: (received: number) => setSeen((state) => (state.key === mainKey ? { ...state, received } : state)),
    onFrozen: (frozen: boolean) => setSeen((state) => (state.key === mainKey ? { ...state, frozen } : state)),
  };
}
