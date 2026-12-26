// Presence on the screen (93-sync-whiteboard §3.8.5 / §3.8.6): the members list for the avatars and the «⋯»
// sheet, and following — the followed member's views reach `BoardFollow`, a member leaving resets it. The
// presence itself (cursors, laser trails, the own pointer and view) is `BoardPresence`, created with the
// stream in `use-board-sync.ts`.
import { useEffect, useState, useSyncExternalStore } from 'react';

import type { WhiteboardRole } from '@/domain/whiteboard';

import type { BoardEngine } from './board-engine';
import { BoardFollow } from './board-follow';
import type { FollowTarget } from './board-logic';
import type { BoardPresence } from './board-presence';
import type { BoardViewStore } from './board-view';

export function useBoardPresence(input: { presence: BoardPresence; engine: BoardEngine; viewStore: BoardViewStore; role: WhiteboardRole; /** As it was left (`board-memory`). */ initial: FollowTarget }): {
  follow: BoardFollow;
  following: FollowTarget;
} {
  const { presence, engine, viewStore, role, initial } = input;
  const [follow] = useState(() => new BoardFollow(viewStore, role, undefined, initial));

  useEffect(() => {
    presence.setOnView(follow.onView);
    const unsubscribe = presence.subscribeMembers(() => follow.onMembers(presence.getMembers()));
    // Where the others point and write: a phone shows a part of the followed view and has to know which. The laser and a line only — a
    // mouse walks about the sheet all the time, and the sheet of the pupil walked after it.
    const offPointers = presence.subscribeOverlay(() => {
      for (const { userId, page, x, y, laser, lastAt } of presence.getOverlay().cursors) if (laser) follow.onPoint({ userId, page, x, y, writes: false, at: lastAt });
    });
    const offLines = engine.subscribeLive(() => {
      for (const { authorId, page, points, lastAt } of engine.remoteLive.values()) {
        if (points.length >= 2) follow.onPoint({ userId: authorId, page, x: points[points.length - 2], y: points[points.length - 1], writes: true, at: lastAt });
      }
    });
    return () => {
      unsubscribe();
      offPointers();
      offLines();
      presence.setOnView(() => undefined);
    };
  }, [engine, follow, presence]);

  const following = useSyncExternalStore(follow.subscribe, follow.getSnapshot, follow.getSnapshot);
  return { follow, following };
}
