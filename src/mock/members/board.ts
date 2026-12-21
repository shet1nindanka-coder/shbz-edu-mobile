/**
 * Mock member `board` — the lesson whiteboard (docs/spec/93-sync-whiteboard.md §3.2, §3.6; 94 R6).
 *
 * A stub of the shared layer (94 §7 WP-4): every method resolves the caller first, like the real member, then
 * rejects `501 notImplemented`; `subscribe` (synchronous, never throws) reports a closed stream. The board area
 * replaces it with the real rules (`rules/board.ts`: access, phase, ops, images, prune; `rules/board-script.ts`).
 */
import type { BoardApi } from "@/api/client";

import type { MockContext } from "../context";

export function createBoard(ctx: MockContext): BoardApi {
  const { auth, errors } = ctx;

  return {
    async getBoard(_lessonId, opts) {
      auth.requireUser();
      ctx.throwIfAborted(opts?.signal);
      // SYNC-TODO(board): access (§3.6.1), phase and window, the board row upserted when open, snapshot, conditions.
      throw errors.notImplemented("board.getBoard");
    },

    async applyOps() {
      auth.requireUser();
      // SYNC-TODO(board): `parseWhiteboardOps`, locks, caps, create / update / remove / restore / state (§3.6.2).
      throw errors.notImplemented("board.applyOps");
    },

    async sendLive() {
      auth.requireUser();
      // SYNC-TODO(board): `parseLiveChunk`, lock, page, publish `live` (§3.6.3).
      throw errors.notImplemented("board.sendLive");
    },

    async sendPresence() {
      auth.requireUser();
      // SYNC-TODO(board): joined client of this user, `parsePresenceUpdate`, publish `cursor` (§3.6.3).
      throw errors.notImplemented("board.sendPresence");
    },

    async uploadImage() {
      auth.requireUser();
      // SYNC-TODO(board): image checks, caps, idempotent retry, progress, publish `items` (§3.6.3).
      throw errors.notImplemented("board.uploadImage");
    },

    async readImage(_lessonId, _itemId, opts) {
      auth.requireUser();
      ctx.throwIfAborted(opts?.signal);
      // SYNC-TODO(board): an IMAGE row of the lesson (soft-deleted included), sample or local file (§3.6.3).
      throw errors.notImplemented("board.readImage");
    },

    subscribe(_lessonId, _clientId, _listener, options) {
      // SYNC-TODO(board): `ctx.board.subscribe(user, …)` with the handshake of §3.6.5. Until then the stream is
      // reported closed (a later microtask, like every delivery), so the screen never waits for it.
      let active = true;
      void Promise.resolve().then(() => {
        if (active) options?.onState?.({ status: "closed" });
      });
      return () => {
        active = false;
      };
    },
  };
}
