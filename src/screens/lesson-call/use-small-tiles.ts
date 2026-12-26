import { useCallback, useLayoutEffect, useRef } from 'react';

import type { CallEngine, CallTile } from '@/services/call';

import { pressedTile, smallTiles, type TilesBefore } from './logic';

type Row = { mainKey: string | null; keys: readonly string[]; inCall: readonly string[]; before: TilesBefore | null };

/**
 * The small tiles beside the large one, and what a press on the place of one of them does: right after another speaker has become large the
 * place holds somebody else, and the finger that was on its way meant who stood there before (`pressedTile`).
 */
export function useSmallTiles(input: { engine: CallEngine; tiles: readonly CallTile[]; mainKey: string | null; viewer: CallTile['role'] }): { others: CallTile[]; pinAt: (index: number) => void } {
  const { engine, tiles, mainKey, viewer } = input;
  const others = smallTiles(tiles, mainKey, viewer);
  const row = useRef<Row>({ mainKey: null, keys: [], inCall: [], before: null });
  // After every render: the tiles are new objects with every word somebody says.
  useLayoutEffect(() => {
    const known = row.current;
    const at = Date.now();
    row.current = {
      mainKey,
      keys: others.map((tile) => tile.key),
      inCall: tiles.map((tile) => tile.key),
      before: known.mainKey === mainKey ? known.before : { at, keys: known.keys },
    };
  });
  const pinAt = useCallback(
    (index: number) => {
      const { keys, inCall, before } = row.current;
      engine.setPinned(pressedTile({ index, keys, inCall, before, now: Date.now() }));
    },
    [engine],
  );
  return { others, pinAt };
}
