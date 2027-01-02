// Presence on the screen (93-sync-whiteboard §3.8.5, 101-sync-contract §5): who follows whom, and with it which sheet is open. The followed member's views
// and the list of members reach `BoardFollow`; the presence itself (cursors, laser trails, the own pointer and view) is `BoardPresence`, created with the
// stream in `use-board-sync.ts`.
import { useEffect, useState, useSyncExternalStore } from 'react';

import type { WhiteboardRole } from '@/domain/whiteboard';

import { BoardFollow, type BoardFollowState } from './board-follow';
import type { BoardOpening } from './board-memory';
import type { BoardPresence } from './board-presence';
import type { BoardViewStore } from './board-view';

export function useBoardPresence(input: {
  presence: BoardPresence;
  viewStore: BoardViewStore;
  role: WhiteboardRole;
  userId: string;
  /** Of this device: a teacher may have the board open on two. */
  clientId: string;
  /** Where the board begins (`openingSheet`), asked once. */
  opening: () => BoardOpening;
}): { follow: BoardFollow; led: BoardFollowState } {
  const { presence, viewStore, role, userId, clientId, opening } = input;
  const [follow] = useState(() => new BoardFollow(viewStore, { role, userId, clientId }, opening()));

  useEffect(() => {
    presence.setOnView(follow.onView);
    const unsubscribe = presence.subscribeMembers(() => follow.onMembers(presence.getMembers()));
    return () => {
      unsubscribe();
      presence.setOnView(() => undefined);
    };
  }, [follow, presence]);

  const led = useSyncExternalStore(follow.subscribe, follow.getSnapshot, follow.getSnapshot);
  return { follow, led };
}
