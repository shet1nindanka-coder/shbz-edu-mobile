/**
 * Mock member `board` — the lesson whiteboard (docs/spec/93-sync-whiteboard.md §3.2, §3.6; 94 R6, R7).
 *
 * The member is the site's routes `app/api/lesson-boards/**`: the session, the rate limit of the route's scope,
 * the lazy prune of expired boards (§3.6.4), then the board rules of `ctx.board` (`rules/board.ts`: access,
 * phase, ops, live, presence, images, the stream) — the very functions the scripted participant uses too.
 *
 * Board writes are an idempotent outbox on the screen (94 R6): `applyOps` with an already written id counts it
 * in `skipped` (never an error), `uploadImage` of the same id by the same author resolves with the stored item.
 * Board 403s (`boardLocked`, `boardLeaderOnly`) are endpoint refusals: they never sign out (94 R7).
 */
import type { BoardApi } from "@/api/client";
import type { RealtimeConnectionState } from "@/api/types";
import {
  WHITEBOARD_MAX_IMAGE_BYTES,
  WHITEBOARD_MAX_PAGES,
  isWhiteboardItemId,
  parseImageData,
  sniffWhiteboardImage,
} from "@/domain/whiteboard";

import type { MockContext } from "../context";

/** Steps of the simulated transfer of a board photo (like the topic files of `content.uploadFile`). */
const UPLOAD_PROGRESS_STEPS = [0, 25, 50, 75] as const;

export function createBoard(ctx: MockContext): BoardApi {
  const { auth, errors, limits, board } = ctx;

  const badImage = () => errors.make({ status: 400, code: "boardBadImage", message: (dict) => dict.apiCommon.whiteboard.badImage });

  /** Progress is advisory: a listener's error never fails the upload. */
  const reportProgress = (onProgress: ((percent: number) => void) | undefined, percent: number): void => {
    try {
      onProgress?.(percent);
    } catch {
      // Ignored.
    }
  };

  return {
    async getBoard(lessonId, opts) {
      const user = auth.requireUser();
      ctx.throwIfAborted(opts?.signal);
      board.prune();
      limits.enforce("api:whiteboard-read");
      return board.view(user, lessonId);
    },

    async applyOps(lessonId, input) {
      const user = auth.requireUser();
      board.prune();
      limits.enforce("api:whiteboard-ops");
      return board.applyOps(user, lessonId, input);
    },

    async sendLive(lessonId, input) {
      const user = auth.requireUser();
      board.prune();
      limits.enforce("api:whiteboard-live");
      board.sendLive(user, lessonId, input);
    },

    async sendPresence(lessonId, input) {
      const user = auth.requireUser();
      board.prune();
      limits.enforce("api:whiteboard-presence");
      board.sendPresence(user, lessonId, input);
    },

    async uploadImage(lessonId, input, opts) {
      const user = auth.requireUser();
      ctx.throwIfAborted(opts?.signal);
      board.prune();
      limits.enforce("api:whiteboard-image");
      board.resolve(user, lessonId, true);

      // The form, in the site's order: the id and the page are a broken request; the geometry, the size and the
      // bytes are a bad image (93-sync-whiteboard §3.2: `boardBadImage` covers size / bytes / geometry).
      const file = input?.file;
      const page = input?.page;
      if (!isWhiteboardItemId(input?.id) || typeof page !== "number" || !Number.isInteger(page) || page < 0 || page >= WHITEBOARD_MAX_PAGES) {
        throw errors.invalidData();
      }
      if (!file || typeof file.uri !== "string" || file.uri.length === 0) throw errors.invalidData();
      const data = parseImageData({ x: input.x, y: input.y, w: input.w, h: input.h });
      if (!data) throw badImage();
      const size = file.size;
      if (typeof size !== "number" || !Number.isFinite(size) || size <= 0 || size > WHITEBOARD_MAX_IMAGE_BYTES) throw badImage();

      // The type is sniffed from the bytes, never taken from the request. Unreadable bytes (no device hook, an
      // unreadable URI) skip the sniff, as the files layer does; the declared type must then be PNG / JPEG.
      const bytes = await ctx.files.readUploadBytes(file.uri);
      const mime = bytes ? sniffWhiteboardImage(bytes) : file.mimeType === "image/png" || file.mimeType === "image/jpeg" ? file.mimeType : null;
      if (!mime) throw badImage();
      ctx.throwIfAborted(opts?.signal);

      // The transfer: nothing is sent anywhere, so the bar moves in steps over one more slice of the simulated
      // latency (none in tests). SPEC-GAP: the spec defines `onProgress` 0 → 100 but no mock timing for it.
      const stepMs = Math.floor(Math.max(0, ctx.store.controls.latency.maxMs) / UPLOAD_PROGRESS_STEPS.length);
      for (const percent of UPLOAD_PROGRESS_STEPS) {
        reportProgress(opts?.onProgress, percent);
        if (stepMs > 0) await ctx.clock.sleep(stepMs);
        ctx.throwIfAborted(opts?.signal);
      }

      // Access, phase, locked, page, caps and the id again at the moment of the write (the board may have
      // closed or been locked during the transfer).
      const item = board.addImage(user, lessonId, { clientId: input.clientId, id: input.id, page, data, uri: file.uri, mime, bytes: size });
      reportProgress(opts?.onProgress, 100);
      return { item };
    },

    async readImage(lessonId, itemId, opts) {
      const user = auth.requireUser();
      ctx.throwIfAborted(opts?.signal);
      board.prune();
      limits.enforce("api:whiteboard-image-read");
      return board.readImage(user, lessonId, itemId);
    },

    async submitRegion(_lessonId, _input, opts) {
      auth.requireStudent();
      ctx.throwIfAborted(opts?.signal);
      // SYNC-TODO(board): «Сдать решение» — the picture, the number, `ctx.submissions` (95-sync-whiteboard A1.5, 96 R13).
      throw errors.notImplemented("board.submitRegion");
    },

    async downloadPdf(lessonId) {
      const user = auth.requireUser();
      // SYNC-TODO(board): the PDF of a closed board, kept 7 days (95-sync-whiteboard A2, 96 R27).
      return board.downloadPdf(user, lessonId);
    },

    subscribe(lessonId, clientId, listener, options) {
      // Synchronous and never throws. Without a session nothing connects: the stream reports `closed` (a later
      // microtask, like every delivery) and the next API call of the screen answers `401 sessionExpired`.
      const user = auth.currentUser();
      if (!user) {
        let active = true;
        const onState = options?.onState;
        void Promise.resolve().then(() => {
          if (!active || !onState) return;
          const closed: RealtimeConnectionState = { status: "closed" };
          try {
            onState(closed);
          } catch {
            // A listener's failure stays with the listener.
          }
        });
        return () => {
          active = false;
        };
      }
      board.prune();
      return board.subscribe(user, lessonId, clientId, listener, options?.onState);
    },
  };
}
