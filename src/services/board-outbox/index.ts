// The outbox of a whiteboard after its page has been left (`board-parking.ts`) and after the app has been closed (`board-disk.ts`), and the student's own
// sheet of the last one (`own-sheet.ts`).
import AsyncStorage from '@react-native-async-storage/async-storage';

import { subscribeOnline } from '@/services/network';

import { createBoardDisk } from './board-disk';
import { createBoardParking } from './board-parking';
import { createBoardOwnSheet } from './own-sheet';

export { createBoardDisk, type BoardDisk, type BoardOp } from './board-disk';
export { createBoardParking, type BoardParking, type ParkedBoard } from './board-parking';
export { createBoardOwnSheet, type BoardOwnSheet } from './own-sheet';

/** The boards of this app; the engine they hold is `BoardEngine` of the board area, the only one that parks here. */
export const boardParking = createBoardParking(subscribeOnline);

/** What they have not sent yet, for the next start of the app. */
export const boardDisk = createBoardDisk({ storage: AsyncStorage });

/** At which sheet the board opens after a restart. */
export const boardOwnSheet = createBoardOwnSheet(AsyncStorage);

/** The next account must not send what the previous one was drawing. Resolves when nothing of it is on the disk. */
export function forgetParkedBoards(): Promise<void> {
  boardParking.forgetAll();
  return Promise.all([boardDisk.forgetAll(), boardOwnSheet.forget()]).then(() => undefined);
}
