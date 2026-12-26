// The outbox of a whiteboard after its page has been left. See `board-parking.ts`.
import { subscribeOnline } from '@/services/network';

import { createBoardParking } from './board-parking';

export { createBoardParking, type BoardParking, type ParkedBoard } from './board-parking';

/** The boards of this app; the engine they hold is `BoardEngine` of the board area, the only one that parks here. */
export const boardParking = createBoardParking(subscribeOnline);

/** The next account must not send what the previous one was drawing. */
export function forgetParkedBoards(): void {
  boardParking.forgetAll();
}
