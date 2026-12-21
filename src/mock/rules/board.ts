/**
 * The lesson whiteboard on the mock store — `ctx.board` (docs/spec/93-sync-whiteboard.md §3.6, 94 R6 / §6).
 *
 * This file is owned by the board area (94 §6: an area-owned exception to «`src/mock/rules` is shared»). The
 * shared layer (WP-4) gives it the interface `MockBoards`, the delete / prune lifecycle (§3.6.4) and a plain
 * per-lesson event bus; the board area fills in the stream handshake (access, phase, connection cap),
 * presence, the minute re-check and the scripted participant (`rules/board-script.ts`).
 */
import type {
  BoardStreamEvent,
  RealtimeConnectionState,
  WhiteboardEvent,
  WhiteboardMember,
} from "@/api/types";
import { whiteboardPhase } from "@/domain/whiteboard";

import { deleteBoard } from "../store/cascade";
import type { MockUser } from "../store/schema";
import type { MockCore } from "./core";

/** More board streams of one user are refused with `tooManyConnections` (site `lib/whiteboard-realtime.ts`). */
export const WHITEBOARD_MAX_CONNECTIONS_PER_USER = 4;

export interface MockBoards {
  /**
   * The `board.subscribe` of the member; per lesson it keeps the listeners, the members (presence) and the
   * connection count of each user. Synchronous, never throws; delivery happens in a later microtask.
   */
  subscribe(
    user: MockUser,
    lessonId: string,
    clientId: string,
    listener: (event: BoardStreamEvent) => void,
    onState?: (state: RealtimeConnectionState) => void,
  ): () => void;
  /** Delivers an event to every open stream of the lesson (later microtask). */
  publish(lessonId: string, event: WhiteboardEvent): void;
  /** Everyone on the lesson's board now. */
  members(lessonId: string): WhiteboardMember[];
  /**
   * The lesson is gone (`ctx.cascade.deleteLesson`): deletes its board rows, publishes `{ type: "closed" }` and
   * ends its streams (the site's `forgetWhiteboardLesson`).
   */
  forget(lessonId: string): void;
  /**
   * The site's `pruneExpiredWhiteboards` [MOBILE addition to the interface of §3.6.5]: deletes every board (with
   * its items) whose lesson is gone, has no start, or whose phase is not `open` any more. Returns how many boards
   * went. Run lazily by every board call, by the `boardSweep` job every 10 mock minutes and once at start.
   */
  prune(): number;
  /** Ends every stream and timer (client disposal). */
  dispose(): void;
}

type Subscriber = {
  user: MockUser;
  clientId: string;
  listener: (event: BoardStreamEvent) => void;
  onState?: (state: RealtimeConnectionState) => void;
};

export function createBoards(core: MockCore): MockBoards {
  const { store } = core;
  const streams = new Map<string, Set<Subscriber>>();

  const deliver = (subscriber: Subscriber, event: BoardStreamEvent): void => {
    // A listener never runs inside the write that published the event.
    void Promise.resolve().then(() => {
      try {
        subscriber.listener(event);
      } catch {
        // A failing listener must not break the others.
      }
    });
  };

  const close = (lessonId: string): void => {
    const subscribers = streams.get(lessonId);
    if (!subscribers) return;
    streams.delete(lessonId);
    for (const subscriber of subscribers) {
      deliver(subscriber, { type: "closed" });
      subscriber.onState?.({ status: "closed" });
    }
  };

  return {
    subscribe(user, lessonId, clientId, listener, onState) {
      // SYNC-TODO(board): the handshake of §3.6.5 — access and phase (a denial delivers `closed`), the cap of
      // WHITEBOARD_MAX_CONNECTIONS_PER_USER streams (`refused` + retry after 5 s), a clientId joined by another
      // user, `connected` then `presence`, the minute re-check, `closed` at `closesAt`, the scripted participant.
      const subscriber: Subscriber = { user, clientId, listener, onState };
      const subscribers = streams.get(lessonId) ?? new Set<Subscriber>();
      subscribers.add(subscriber);
      streams.set(lessonId, subscribers);
      onState?.({ status: "connecting" });
      deliver(subscriber, { type: "connected" });
      void Promise.resolve().then(() => {
        if (subscribers.has(subscriber)) onState?.({ status: "open", connectedAt: core.nowIso() });
      });
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        subscribers.delete(subscriber);
        if (subscribers.size === 0 && streams.get(lessonId) === subscribers) streams.delete(lessonId);
      };
    },
    publish(lessonId, event) {
      for (const subscriber of streams.get(lessonId) ?? []) deliver(subscriber, event);
    },
    members() {
      // SYNC-TODO(board): presence of the joined clients (and the scripted participant).
      return [];
    },
    forget(lessonId) {
      deleteBoard(store, lessonId);
      close(lessonId);
    },
    prune() {
      const now = core.now();
      const expired = store.boards.filter((board) => {
        const lesson = store.lessons.get(board.lessonId);
        return !lesson || lesson.startsAt === null || whiteboardPhase(lesson, now) !== "open";
      });
      if (expired.length === 0) return 0;
      store.transaction(() => {
        for (const board of expired) deleteBoard(store, board.lessonId);
      });
      for (const board of expired) close(board.lessonId);
      return expired.length;
    },
    dispose() {
      for (const lessonId of [...streams.keys()]) close(lessonId);
    },
  };
}
