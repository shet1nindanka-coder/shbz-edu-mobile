// Presence on the screen (93-sync-whiteboard §3.8.5 / §3.8.6): the members list for the avatars and the «⋯»
// sheet, and following — the followed member's views reach `BoardFollow`, a member leaving resets it. The
// presence itself (cursors, laser trails, the own pointer and view) is `BoardPresence`, created with the
// stream in `use-board-sync.ts`.
import { useEffect, useState, useSyncExternalStore } from 'react';

import type { WhiteboardRole } from '@/domain/whiteboard';

import { BoardFollow } from './board-follow';
import type { FollowTarget } from './board-logic';
import type { BoardPresence } from './board-presence';
import type { BoardViewStore } from './board-view';

export function useBoardPresence(input: { presence: BoardPresence; viewStore: BoardViewStore; role: WhiteboardRole }): {
  follow: BoardFollow;
  following: FollowTarget;
} {
  const { presence, viewStore, role } = input;
  const [follow] = useState(() => new BoardFollow(viewStore, role));

  useEffect(() => {
    presence.setOnView(follow.onView);
    const unsubscribe = presence.subscribeMembers(() => follow.onMembers(presence.getMembers()));
    return () => {
      unsubscribe();
      presence.setOnView(() => undefined);
    };
  }, [follow, presence]);

  const following = useSyncExternalStore(follow.subscribe, follow.getSnapshot, follow.getSnapshot);
  return { follow, following };
}
