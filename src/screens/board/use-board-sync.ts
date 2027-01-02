// Binds the whiteboard's sync engine and presence to the screen (93-sync-whiteboard §3.8.5, 95-sync-whiteboard C6, C7): one engine per
// open board — left with something unsent it waits in `@/services/board-outbox` and is taken again, after a restart too (`board-kept-outbox`) —, the `board.subscribe` stream while the app is in the foreground (background → unsubscribe,
// which leaves the presence list; foreground → subscribe again → `connected` → resync), the closing timer at
// `closesAt` by the server clock, and a fresh read after more than 30 minutes away.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useApi, type BoardView, type PhotoUpload, type WhiteboardMember } from '@/api';
import { newWhiteboardItemId, type WhiteboardItem, type WhiteboardState } from '@/domain/whiteboard';
import { boardDisk, boardParking } from '@/services/board-outbox';
import { readLocalFileBytes } from '@/services/files';

import { BoardEngine, type BoardEngineSnapshot } from './board-engine';
import { boardPlace, keepOutbox } from './board-kept-outbox';
import { closingDelay, shouldRefetchAfterAway } from './board-logic';
import { BoardPresence } from './board-presence';
import { BoardViewStore, type BoardWindow } from './board-view';

/** The site's pause before a refused stream is opened again. */
const STREAM_REOPEN_MS = 5000;

function subscribeAppState(notify: () => void): () => void {
  const subscription = AppState.addEventListener('change', notify);
  return () => subscription.remove();
}

/** The app is in the foreground (`active`); the board's stream follows it. */
export function useAppActive(): boolean {
  return useSyncExternalStore(subscribeAppState, () => AppState.currentState !== 'background', () => true);
}

export type BoardSync = {
  engine: BoardEngine;
  presence: BoardPresence;
  viewStore: BoardViewStore;
  snapshot: BoardEngineSnapshot;
  members: WhiteboardMember[];
  clientId: string;
};

export function useBoardSync(input: {
  lessonId: string;
  userId: string;
  view: BoardView & { snapshot: { state: WhiteboardState; items: WhiteboardItem[] } };
  /** When the view was received (device clock), for the server offset. */
  receivedAt: number;
  /** The window as the board opens. */
  window: Pick<BoardWindow, 'width' | 'height' | 'insets'>;
}): BoardSync {
  const { lessonId, userId, view, receivedAt, window } = input;
  const api = useApi();
  const queryClient = useQueryClient();

  const [parts] = useState(() => {
    const place = boardPlace(userId, lessonId);
    const era = boardParking.era();
    // Left a moment ago without a connection: the same board goes on, with what has not been sent yet.
    const parked = boardParking.find(place);
    const left = parked instanceof BoardEngine ? parked : null;
    const clientId = left?.clientId ?? `c${newWhiteboardItemId()}`;
    const engine = left ?? new BoardEngine({
      clientId,
      userId,
      role: view.role,
      initial: view.snapshot,
      api: {
        getBoard: () => api.board.getBoard(lessonId),
        applyOps: (body) => api.board.applyOps(lessonId, body),
        sendLive: (chunk) => api.board.sendLive(lessonId, chunk),
        uploadImage: (upload) => api.board.uploadImage(lessonId, upload),
        readImageFile: async (itemId): Promise<PhotoUpload> => {
          const file = await api.board.readImage(lessonId, itemId);
          const bytes = await readLocalFileBytes(file.uri);
          const ext = file.mimeType === 'image/png' ? 'png' : 'jpg';
          return { uri: file.uri, mimeType: file.mimeType, name: `board.${ext}`, size: bytes?.length ?? 1 };
        },
      },
    });
    const presence = new BoardPresence({
      clientId,
      send: (update) => api.board.sendPresence(lessonId, { clientId, ...update }),
      onView: () => undefined,
    });
    return { place, era, clientId, engine, presence, viewStore: new BoardViewStore(undefined, window) };
  });
  const { place, era, clientId, engine, presence, viewStore } = parts;

  useEffect(() => {
    boardParking.take(place);
    engine.start();
    keepOutbox(engine, place, { disk: boardDisk, isHis: () => boardParking.era() === era });
    presence.start();
    return () => {
      // What has not reached the server goes on without the page (94 R6); a board with nothing on its way just stops.
      boardParking.leave(place, engine, era);
      presence.dispose();
      viewStore.dispose();
      // The next visit begins with the board as it was left, not as it was read when this one began: of three pages it had two, a
      // teacher came back to the second one, and the line he had just drawn on the third was gone from sight. The answer keeps its
      // time: `serverNow` in it is of that moment.
      const key = ['board', 'getBoard', lessonId];
      queryClient.setQueryData<BoardView>(
        key,
        (read) => (read?.snapshot ? { ...read, snapshot: { state: engine.state, items: [...engine.items.values()] } } : undefined),
        { updatedAt: queryClient.getQueryState(key)?.dataUpdatedAt },
      );
    };
  }, [engine, era, lessonId, place, presence, queryClient, viewStore]);

  const snapshot = useSyncExternalStore(engine.subscribe, engine.getSnapshot, engine.getSnapshot);
  const members = useSyncExternalStore(presence.subscribeMembers, presence.getMembers, presence.getMembers);
  const active = useAppActive();
  const closed = snapshot.closed;

  // The stream: only in the foreground and until the board closes. A stream that ended without a reason (the lesson was moved
  // away and back while the page was being read) is opened again, as the site's `EventSource` does.
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!active || closed) return;
    let again: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = api.board.subscribe(lessonId, clientId, (event) => engine.handleEvent(event, presence.handle), {
      onState: (state) => {
        engine.onStreamState(state);
        // The stream dropped: the server took this client out of the presence list; no pointer until it joins.
        if (state.status !== 'open') {
          presence.disconnected();
          engine.streamDropped();
        }
        if (state.status === 'closed' && !engine.closed) again = setTimeout(() => setAttempt((value) => value + 1), STREAM_REOPEN_MS);
      },
    });
    return () => {
      if (again !== null) clearTimeout(again);
      unsubscribe();
      presence.disconnected();
      engine.streamDropped();
    };
  }, [active, api, attempt, clientId, closed, engine, lessonId, presence]);

  // The lesson got another time: the page is read again — the board goes on with the new closing time or, when it is not
  // open any more, gives way to «Доска ещё не открыта» (`BoardScreen`).
  useEffect(() => {
    engine.onMoved(() => void queryClient.invalidateQueries({ queryKey: ['board', 'getBoard', lessonId] }));
    return () => engine.onMoved(null);
  }, [engine, lessonId, queryClient]);

  // Away for more than 30 minutes: the board view (title, conditions, window) is read again.
  const hiddenAt = useRef<number | null>(null);
  useEffect(() => {
    if (!active) {
      hiddenAt.current = Date.now();
      return;
    }
    const since = hiddenAt.current;
    hiddenAt.current = null;
    if (since !== null && shouldRefetchAfterAway(Date.now() - since)) {
      void queryClient.invalidateQueries({ queryKey: ['board', 'getBoard', lessonId] });
    }
  }, [active, lessonId, queryClient]);

  // Closing: a timer at `closesAt` by the server clock switches to the closed banner and stops input.
  const { closesAt, serverNow } = view;
  useEffect(() => {
    if (closed) return;
    const wait = closingDelay(closesAt, serverNow, receivedAt, Date.now());
    if (wait === null) return;
    if (wait <= 0) {
      engine.setClosed('expired');
      return;
    }
    const timer = setTimeout(() => engine.setClosed('expired'), wait);
    return () => clearTimeout(timer);
  }, [closed, closesAt, engine, receivedAt, serverNow]);

  return { engine, presence, viewStore, snapshot, members, clientId };
}
