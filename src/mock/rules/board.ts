/**
 * The lesson whiteboard on the mock store — `ctx.board` (docs/spec/93-sync-whiteboard.md §3.6, 94 R6 / R7 / §6).
 *
 * This file is owned by the board area (94 §6: an area-owned exception to «`src/mock/rules` is shared»). It is the
 * port of the site's server side of the board: `lib/whiteboard-data.ts` (access, snapshot, ops, images, prune,
 * forget), `lib/whiteboard-realtime.ts` (the per-lesson stream, presence, the connection cap) and the checks of
 * `app/api/lesson-boards/**` (`lib/whiteboard-api.ts`: phase denial, `parseClientId`). The member
 * (`members/board.ts`) adds the session, the rate limits and the lazy prune; the scripted participant
 * (`rules/board-script.ts`) goes through the very same functions as a real caller.
 *
 * Stream contract (what the board screen relies on — `board.subscribe`):
 * - `subscribe` is synchronous and never throws; nothing is called before it returns. Every callback (state or
 *   event) comes in a later microtask, in the order it was produced.
 * - States: `connecting` → (handshake) → `open` (with `connectedAt`), then the event `{ type: "connected" }`, then
 *   `presence` (to everyone on the board, the joiner included). A refused handshake reports
 *   `{ status: "refused", code, retryAt }` and is retried after a flat 5 s (offline / forced `serviceUnavailable`,
 *   `rateLimited` of `api:whiteboard-connect`, `tooManyConnections` past 4 streams of one user). A `clientId` joined
 *   by ANOTHER user is refused `serviceUnavailable` without a retry ([DECISION] 93-sync-whiteboard §3.6.5).
 * - The device going offline drops an open stream within a second (the site's `EventSource` errors at once):
 *   the server forgets the connection and the presence, the state is `refused` `serviceUnavailable`, and the
 *   handshake is retried after the same flat 5 s until the device is back.
 * - No access or a phase other than `open` at the handshake, a lost access at the minute re-check, `closesAt`, the
 *   lesson deleted (`forget`), the board pruned, the dataset replaced (`dispose`): the event `{ type: "closed", reason }`
 *   (`noAccess` — the access; `cancelled` — the deleted lesson; `expired` — the rest), then the state `closed`, and the
 *   stream ends for good (no retry, nothing after it).
 * - Unsubscribing stops every callback at once (even ones already queued) and leaves the presence list (a
 *   `presence` event to the others).
 */
import type {
  ApplyBoardOpsResult,
  BoardImageFile,
  BoardStreamEvent,
  BoardView,
  DownloadedFile,
  FileUpload,
  IsoDateTime,
  Lesson,
  RealtimeConnectionState,
  WhiteboardBox,
  WhiteboardCloseReason,
  WhiteboardConditionGroup,
  WhiteboardEvent,
  WhiteboardImageData,
  WhiteboardItem,
  WhiteboardItemData,
  WhiteboardMember,
  WhiteboardPhase,
  WhiteboardRole,
  WhiteboardState,
} from "@/api/types";
import {
  WHITEBOARD_LEADER_IMAGE_RESERVE,
  WHITEBOARD_LEADER_RESERVE,
  WHITEBOARD_MAX_IMAGES,
  WHITEBOARD_MAX_IMAGES_PER_STUDENT,
  WHITEBOARD_MAX_ITEMS,
  WHITEBOARD_MAX_ITEMS_PER_STUDENT,
  WHITEBOARD_MAX_PAGES,
  canDrawOnWhiteboard,
  canEditWhiteboardItem,
  parseItemData,
  parseLiveChunk,
  parseWhiteboardOps,
  whiteboardPageLimit,
  whiteboardPhase,
  whiteboardWindow,
} from "@/domain/whiteboard";
import { parsePresenceUpdate } from "@/domain/whiteboard-select";

import type { MockFileSample } from "../assets";
import type { MockTimer } from "../clock";
import { deleteBoard } from "../store/cascade";
import type { MockBoard, MockBoardItem, MockUser } from "../store/schema";
import { createBoardScript, type BoardScriptHost } from "./board-script";
import type { MockCore } from "./core";
import type { MockFiles } from "./files";
import type { MockNotifications } from "./notifications";
import type { MockQueries } from "./queries";
import type { MockLimiter } from "./rate-limit";

/** More board streams of one user are refused with `tooManyConnections` (site `lib/whiteboard-realtime.ts`). */
export const WHITEBOARD_MAX_CONNECTIONS_PER_USER = 4;

/** The flat wait before a refused handshake is tried again (the site's `EventSource` retry; 94 §2.1). */
export const WHITEBOARD_RECONNECT_MS = 5_000;

/** Access and phase are checked again this often while a stream is open (the site: every third 20 s ping). */
export const WHITEBOARD_RECHECK_MS = 60_000;

/** How soon an open stream notices that the device went offline. */
export const WHITEBOARD_NETWORK_CHECK_MS = 1_000;

/** The scope the board handshake is limited by (`board.subscribe`, 40 / 60 s per user). */
const CONNECT_SCOPE = "api:whiteboard-connect" as const;

/** The homework file types a leader can put on the board (site `getWhiteboardConditions`: no docx). */
const BOARD_FILE_TYPES = new Set(["application/pdf", "image/png", "image/jpeg"]);

/** The site's `parseClientId`: the tab id, only safe characters — else "" (the echo is then just not filtered). */
export function parseBoardClientId(value: unknown): string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{4,40}$/.test(value) ? value : "";
}

/** The site's `WhiteboardAccess`: the lesson, the caller's role on its board and the phase now. */
export type BoardAccess = { lesson: Lesson; role: WhiteboardRole; phase: WhiteboardPhase };

/** What `addImage` stores (the member has validated the request and the bytes). */
export type BoardImageInput = {
  clientId: unknown;
  id: string;
  page: number;
  data: WhiteboardImageData;
  /** The picked file on this device (`PhotoUpload.uri`); the device layer keeps the bytes. */
  uri: string;
  mime: "image/png" | "image/jpeg";
  /** Size of the file (the volume budget of the board). */
  bytes: number;
};

/**
 * What the device layer needs to draw a framed area of the board («Сдать решение», 95-sync-whiteboard A1.5): the real
 * server draws the picture itself, so the screen never makes one. Layers as on the sheet — white, the grid, pictures,
 * texts, lines — each in the order of `createdAt`.
 */
export type MockBoardRegionRequest = {
  /** Size of the picture and its scale to world units (×2 at most, the long side ≤ 1600). */
  width: number;
  height: number;
  scale: number;
  /** The frame, world units. */
  box: WhiteboardBox;
  images: { uri: string; x: number; y: number; w: number; h: number }[];
  /** A card is a white rounded box; its formulas are written as their LaTeX source ([MOBILE]: no KaTeX off screen). */
  texts: { text: string; x: number; y: number; w: number; size: number; color: string; card: boolean }[];
  strokes: { d: string; color: string; width: number; opacity: number }[];
};

/** The device hook behind `snapshotRegion`: a local PNG of the area, null when it could not be drawn. */
export type RenderBoardRegion = (request: MockBoardRegionRequest) => Promise<{ uri: string; size: number } | null>;

export interface MockBoards {
  /**
   * The `board.subscribe` of the member; per lesson it keeps the streams, the members (presence) and the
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
  /** Everyone on the lesson's board now, in join order (the scripted participant included). */
  members(lessonId: string): WhiteboardMember[];
  /**
   * The lesson has changed under its board (the site's `forgetWhiteboardLesson`):
   * - `"cancelled"` — it is gone (`ctx.cascade.deleteLesson`): deletes the board's rows, publishes `{ type: "closed" }`
   *   with that reason and ends the streams;
   * - `"moved"` — it got another time (`planner.scheduleLesson`, after the write): the rows stay, every stream hears
   *   `{ type: "moved" }` and is checked against the new window (95-sync-whiteboard §3.5.3).
   */
  forget(lessonId: string, change: "cancelled" | "moved"): void;
  /**
   * The people of the lesson have changed (leaders set, taken or released, a sign-up cancelled): access and phase of
   * every stream are checked at once, not within a minute.
   */
  recheck(lessonId: string): void;
  /**
   * What the frame of «Сдать» holds: the visible items of the page that meet it, plus every text of the page (its real
   * size is not known); `"empty"` when nothing meets it.
   */
  region(lessonId: string, page: number, box: WhiteboardBox): WhiteboardItem[] | "empty";
  /** The picture of that area, drawn by the device hook `renderBoardRegion`; null when it could not be drawn. */
  snapshotRegion(lessonId: string, page: number, box: WhiteboardBox): Promise<FileUpload | null>;
  /**
   * Until when the PDF of the lesson's closed board is kept; null when there is none or it has expired. The fact only:
   * whether the viewer may download it is the caller's question.
   */
  pdfUntil(lessonId: string): IsoDateTime | null;
  /** `GET /board/{lessonId}/pdf` — the PDF of a closed board, in any phase; `404 lessonNotFound` without access or PDF. */
  downloadPdf(user: MockUser, lessonId: string): Promise<DownloadedFile>;
  /**
   * The site's `pruneExpiredWhiteboards` [MOBILE addition to the interface of §3.6.5]: deletes every board (with
   * its items) whose lesson is gone, has no start, or whose phase is not `open` any more, and closes their
   * streams. Returns how many boards went. Run lazily by every board call, by the `boardSweep` job every 10 mock
   * minutes and once at start.
   */
  prune(): number;
  /** Ends every stream and timer, the scripted participants included (client disposal, dataset replaced). */
  dispose(): void;

  // ── The site's `lib/whiteboard-data.ts` and route checks (the member adds session, rate limit, prune) ──

  /** The site's `getWhiteboardAccess`: a LESSON the caller leads (DEVELOPER: any) or takes part in; else null. */
  access(user: MockUser, lessonId: string): BoardAccess | null;
  /**
   * `access`, or `404 lessonNotFound`; with `requireOpen`, a phase other than `open` is refused with
   * `409 boardNotOpenYet` / `409 boardUnscheduled` / `410 boardClosed` (the site's `whiteboardPhaseDenial`).
   */
  resolve(user: MockUser, lessonId: string, requireOpen: boolean): BoardAccess;
  /** `GET /board/{lessonId}` — the page model in every phase; the board row is created on the first open read. */
  view(user: MockUser, lessonId: string): BoardView;
  /** `POST /board/{lessonId}` — a batch of ops, all-or-nothing (93-sync-whiteboard §3.6.2). */
  applyOps(user: MockUser, lessonId: string, input: unknown): ApplyBoardOpsResult;
  /** `POST /board/{lessonId}/live` — a chunk of the line being written, broadcast as `live` (§3.6.3). */
  sendLive(user: MockUser, lessonId: string, input: unknown): void;
  /** `POST /board/{lessonId}/presence` — pointer, laser trail, visible box, broadcast as `cursor` (§3.6.3). */
  sendPresence(user: MockUser, lessonId: string, input: unknown): void;
  /**
   * The write of `POST /board/{lessonId}/images` (the site's `addWhiteboardImage`): access and phase again, then
   * locked, page, caps, an existing id (a retry of the same upload resolves with that row without publishing).
   */
  addImage(user: MockUser, lessonId: string, input: BoardImageInput): WhiteboardItem;
  /**
   * `GET /board/{lessonId}/images/{itemId}` — an IMAGE item of the lesson, removed ones included (undo), as a
   * local file: the picked file as is, a fixture sample through the device's sample materialisation.
   */
  readImage(user: MockUser, lessonId: string, itemId: string): Promise<BoardImageFile>;
}

export type MockBoardDeps = {
  q: MockQueries;
  limits: MockLimiter;
  files: MockFiles;
  /** False while the device is offline: the handshake is refused (`serviceUnavailable`) and retried; an open stream drops. */
  isOnline: () => boolean;
  /** The display title of a lesson (`ctx.titles.lesson`, 94 R1). */
  title: (lesson: Lesson) => string;
  /** Turns a bundled sample into a local file URI (the client's `materializeDocument` hook). */
  materializeImage: (sample: MockFileSample, mimeType: "image/png" | "image/jpeg", fileName: string) => Promise<string>;
  /** `whiteboardPdf` — the students of a board whose PDF was saved. */
  notify: Pick<MockNotifications, "whiteboardPdf">;
  /**
   * Being on the board counts as being at the lesson (`ctx.lessons.notePresence`, 96 R12): after each successful call of
   * a student, at his stream's handshake and every 20 s. Never for the scripted participant.
   */
  notePresence: (userId: string, lessonId: string) => void;
  /** Draws a framed area for `snapshotRegion`; absent without a device layer (tests): a bundled sample stands in. */
  renderRegion?: RenderBoardRegion;
};

type StreamStatus = "connecting" | "open" | "refused" | "closed";

type Stream = {
  user: MockUser;
  lessonId: string;
  /** `parseBoardClientId` of the requested id ("" — the stream works but never joins the presence list). */
  clientId: string;
  listener: (event: BoardStreamEvent) => void;
  onState?: (state: RealtimeConnectionState) => void;
  status: StreamStatus;
  /** The caller unsubscribed: nothing is called any more, queued callbacks included. */
  unsubscribed: boolean;
  /** The server side ended the stream: nothing more is queued for it. */
  ended: boolean;
  /** Frees the connection slot of the user (set while open). */
  release: (() => void) | null;
  /** Leaves the presence list (set while joined). */
  leave: (() => void) | null;
  timers: Set<MockTimer>;
};

/** A deep copy of item data: rows are frozen only on the surface, a DTO never shares arrays with the store. */
function cloneData(data: WhiteboardItemData): WhiteboardItemData {
  return "points" in data ? { ...data, points: [...data.points] } : { ...data };
}

function toItem(row: MockBoardItem): WhiteboardItem {
  return { id: row.id, page: row.page, kind: row.kind, authorId: row.authorId, data: cloneData(row.data), createdAt: row.createdAt };
}

function toState(board: Pick<MockBoard, "pageCount" | "studentsLocked" | "teacherPage">): WhiteboardState {
  return { pageCount: board.pageCount, studentsLocked: board.studentsLocked, teacherPage: Math.min(board.teacherPage, board.pageCount - 1) };
}

const byCreatedThenId = (left: MockBoardItem, right: MockBoardItem) =>
  left.createdAt.localeCompare(right.createdAt) || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0);

export function createBoards(core: MockCore, deps: MockBoardDeps): MockBoards {
  const { store, errors } = core;
  const { q } = deps;

  /** lessonId → every stream of that lesson that has not ended. */
  const streams = new Map<string, Set<Stream>>();
  /** userId → open streams (all lessons): the cap of `WHITEBOARD_MAX_CONNECTIONS_PER_USER`. */
  const connectionCounts = new Map<string, number>();
  /** lessonId → clientId → member, in join order (the site's `__whiteboardMembers__`). */
  const presence = new Map<string, Map<string, WhiteboardMember>>();

  // ───────────────────────────── errors ─────────────────────────────

  const lessonNotFound = () => errors.notFound("lessonNotFound");
  const phaseDenial = (phase: WhiteboardPhase) => {
    if (phase === "closed") return errors.make({ status: 410, code: "boardClosed", message: (dict) => dict.apiCommon.whiteboard.closed });
    return phase === "upcoming"
      ? errors.make({ status: 409, code: "boardNotOpenYet", message: (dict) => dict.apiCommon.whiteboard.notOpenYet })
      : errors.make({ status: 409, code: "boardUnscheduled", message: (dict) => dict.apiCommon.whiteboard.unscheduled });
  };
  const locked = () => errors.make({ status: 403, code: "boardLocked", message: (dict) => dict.apiCommon.whiteboard.locked });
  const leaderOnly = () => errors.make({ status: 403, code: "boardLeaderOnly", message: (dict) => dict.apiCommon.whiteboard.forbidden });
  const tooMany = () => errors.make({ status: 413, code: "boardTooMany", message: (dict) => dict.apiCommon.whiteboard.tooMany });
  const badPage = () => errors.make({ status: 400, code: "boardBadPage", message: (dict) => dict.apiCommon.whiteboard.badPage });
  const idTaken = () => errors.make({ status: 409, code: "boardIdTaken", message: (dict) => dict.apiCommon.invalidData });

  // ───────────────────────────── access and state ─────────────────────────────

  const access = (user: MockUser, lessonId: string): BoardAccess | null => {
    if (typeof lessonId !== "string" || lessonId.length === 0 || lessonId.length > 64) return null;
    const lesson = q.lesson(lessonId);
    if (!lesson || lesson.kind !== "LESSON") return null;
    const allowed =
      user.role === "DEVELOPER" ||
      (user.role === "TEACHER" && q.isLessonLedBy(lesson, user.id)) ||
      (user.role === "STUDENT" && q.participantOf(lesson.id, user.id) !== undefined);
    if (!allowed) return null;
    return { lesson, role: user.role === "STUDENT" ? "student" : "leader", phase: whiteboardPhase(lesson, core.now()) };
  };

  const resolve = (user: MockUser, lessonId: string, requireOpen: boolean): BoardAccess => {
    const found = access(user, lessonId);
    if (!found) throw lessonNotFound();
    if (requireOpen && found.phase !== "open") throw phaseDenial(found.phase);
    return found;
  };

  /** The site's `ensureBoard`: the row is created on the first use inside the window. */
  const ensureBoard = (lessonId: string): MockBoard => {
    const existing = store.boards.get(lessonId);
    if (existing) return existing;
    return store.boards.insert({ id: lessonId, lessonId, pageCount: 1, studentsLocked: false, teacherPage: 0 });
  };

  const loadState = (lessonId: string): WhiteboardState => toState(ensureBoard(lessonId));

  /** Items of the board without the removed ones, `createdAt` asc, then id. */
  const visibleRows = (lessonId: string): MockBoardItem[] =>
    store.boardItems
      .by("lessonId", lessonId)
      .filter((row) => row.deletedAt === null)
      .sort(byCreatedThenId);

  /** The site's `getWhiteboardConditions`: per participant (name asc) the numbers of the set, main part first. */
  const conditions = (lessonId: string): WhiteboardConditionGroup[] => {
    const groups: WhiteboardConditionGroup[] = [];
    for (const participant of q.participants(lessonId)) {
      const student = q.user(participant.studentId);
      const items = store.lessonItems
        .by("participantId", participant.id)
        .sort((left, right) => Number(left.isExtra) - Number(right.isExtra) || left.order - right.order)
        .flatMap((item) => {
          const number = q.number(item.homeworkNumberId);
          if (!number) return [];
          const topic = q.topic(number.topicId);
          const file = deps.files.ref(topic?.homeworkFileId);
          return [
            {
              id: item.id,
              number: number.number,
              topicTitle: topic?.title ?? "",
              conditionLatex: number.conditionLatex ?? null,
              homeworkFile: file && BOARD_FILE_TYPES.has(file.mimeType) ? file : null,
            },
          ];
        });
      // [DECISION] a participant without numbers adds no empty group: the API says `[]` when the lesson has no
      // numbers (93-sync-whiteboard §3.1), and the sheet shows `conditions.empty` for it.
      if (items.length > 0) groups.push({ studentName: student?.name ?? "", items });
    }
    return groups;
  };

  // ───────────────────────────── the stream ─────────────────────────────

  /** Runs `work` in a later microtask: a listener never runs inside the write that produced the event. */
  const later = (work: () => void) => {
    void Promise.resolve().then(work);
  };

  const send = (stream: Stream, event: BoardStreamEvent): void => {
    if (stream.ended) return;
    later(() => {
      if (stream.unsubscribed) return;
      try {
        stream.listener(event);
      } catch {
        // A failing listener must not break the others or the publisher.
      }
    });
  };

  const setState = (stream: Stream, state: RealtimeConnectionState): void => {
    if (stream.ended) return;
    later(() => {
      if (stream.unsubscribed || !stream.onState) return;
      try {
        stream.onState(state);
      } catch {
        // Same as above.
      }
    });
  };

  const openStreams = (lessonId: string): Stream[] => [...(streams.get(lessonId) ?? [])].filter((stream) => stream.status === "open" && !stream.ended);

  const publish = (lessonId: string, event: WhiteboardEvent): void => {
    for (const stream of openStreams(lessonId)) send(stream, event);
  };

  const membersOf = (lessonId: string): WhiteboardMember[] => [...(presence.get(lessonId)?.values() ?? [])].map((member) => ({ ...member }));

  /** The site's `joinWhiteboard`: a clientId of another user is not taken over; leaving removes only the own record. */
  const join = (lessonId: string, member: WhiteboardMember): (() => void) => {
    const list = presence.get(lessonId) ?? new Map<string, WhiteboardMember>();
    const existing = list.get(member.clientId);
    if (existing && existing.userId !== member.userId) return () => undefined;
    list.set(member.clientId, member);
    presence.set(lessonId, list);
    publish(lessonId, { type: "presence", members: membersOf(lessonId) });
    let left = false;
    return () => {
      if (left) return;
      left = true;
      if (list.get(member.clientId) === member) list.delete(member.clientId);
      if (list.size === 0 && presence.get(lessonId) === list) presence.delete(lessonId);
      publish(lessonId, { type: "presence", members: [...list.values()].map((entry) => ({ ...entry })) });
    };
  };

  /** The site's `acquireWhiteboardConnection`; null past the cap. */
  const acquireConnection = (userId: string): (() => void) | null => {
    const count = connectionCounts.get(userId) ?? 0;
    if (count >= WHITEBOARD_MAX_CONNECTIONS_PER_USER) return null;
    connectionCounts.set(userId, count + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const next = (connectionCounts.get(userId) ?? 1) - 1;
      if (next <= 0) connectionCounts.delete(userId);
      else connectionCounts.set(userId, next);
    };
  };

  const after = (stream: Stream, delayMs: number, work: () => void): void => {
    const timer = core.clock.setTimeout(() => {
      stream.timers.delete(timer);
      if (!stream.ended) work();
    }, delayMs);
    stream.timers.add(timer);
  };

  /** Frees everything a stream holds. The stream must already be `ended`. */
  const cleanup = (stream: Stream): void => {
    for (const timer of stream.timers) timer.cancel();
    stream.timers.clear();
    const set = streams.get(stream.lessonId);
    if (set) {
      set.delete(stream);
      if (set.size === 0 && streams.get(stream.lessonId) === set) streams.delete(stream.lessonId);
    }
    stream.release?.();
    stream.release = null;
    const leave = stream.leave;
    stream.leave = null;
    leave?.();
    // The scripted participant leaves with the last real viewer.
    if (openStreams(stream.lessonId).length === 0) script.stop(stream.lessonId);
  };

  /** The server ends a stream: `closed` (event, then state), then nothing more. */
  const finish = (stream: Stream, reason: WhiteboardCloseReason): void => {
    if (stream.ended) return;
    send(stream, { type: "closed", reason });
    setState(stream, { status: "closed" });
    stream.ended = true;
    stream.status = "closed";
    cleanup(stream);
  };

  /** Closes every stream of a lesson: all get `closed` first, so none sees the others leave. */
  const closeLesson = (lessonId: string, reason: WhiteboardCloseReason): void => {
    const list = [...(streams.get(lessonId) ?? [])];
    for (const stream of list) {
      if (stream.ended) continue;
      send(stream, { type: "closed", reason });
      setState(stream, { status: "closed" });
      stream.ended = true;
      stream.status = "closed";
    }
    for (const stream of list) cleanup(stream);
    script.stop(lessonId);
  };

  const refuse = (stream: Stream, code: "tooManyConnections" | "rateLimited" | "serviceUnavailable", retry: boolean): void => {
    stream.status = "refused";
    setState(stream, { status: "refused", code, retryAt: new Date(core.now() + WHITEBOARD_RECONNECT_MS).toISOString() });
    if (retry) after(stream, WHITEBOARD_RECONNECT_MS, () => handshake(stream));
  };

  /**
   * The network went away under an open stream: the server forgets the connection and the presence (the others
   * see this client leave), the client sees `refused` and connects again after the flat 5 s.
   */
  const drop = (stream: Stream): void => {
    if (stream.ended || stream.status !== "open") return;
    for (const timer of stream.timers) timer.cancel();
    stream.timers.clear();
    stream.release?.();
    stream.release = null;
    const leave = stream.leave;
    stream.leave = null;
    // Refused first: the stream is no longer open, so the presence update below is not sent to it.
    refuse(stream, "serviceUnavailable", true);
    leave?.();
    // The scripted participant leaves with the last real viewer (and comes back with the reconnect).
    if (openStreams(stream.lessonId).length === 0) script.stop(stream.lessonId);
  };

  /** A forced error armed for `"board.subscribe"` on the Demo data screen (like the shell stream's). */
  const takeForcedHandshakeError = (): "rateLimited" | "serviceUnavailable" | null => {
    const forced = store.controls.forceNextError;
    if (!forced || forced.method !== "board.subscribe" || forced.times < 1) return null;
    if (forced.error !== "rateLimited" && forced.error !== "serviceUnavailable") return null;
    store.patchControls({ forceNextError: forced.times > 1 ? { ...forced, times: forced.times - 1 } : null });
    return forced.error;
  };

  /** The site's events route, in its order: rate limit, access + phase, connection cap, then the stream. */
  function handshake(stream: Stream): void {
    if (stream.ended) return;
    const { user, lessonId } = stream;
    if (!deps.isOnline()) return refuse(stream, "serviceUnavailable", true);
    const forced = takeForcedHandshakeError();
    if (forced) return refuse(stream, forced, true);
    // A refused connect also consumes a hit of the connect limit, as the site's route does.
    if (!deps.limits.check(CONNECT_SCOPE, user.id).allowed) return refuse(stream, "rateLimited", true);
    const found = access(user, lessonId);
    // SYNC-TODO(board): an upcoming or unscheduled board answers `moved`, then the state `closed` (95-sync-whiteboard §3.5.3).
    if (!found || found.phase !== "open") return finish(stream, found ? "expired" : "noAccess");
    const taken = stream.clientId ? presence.get(lessonId)?.get(stream.clientId) : undefined;
    if (taken && taken.userId !== user.id) return refuse(stream, "serviceUnavailable", false);
    const release = acquireConnection(user.id);
    if (!release) return refuse(stream, "tooManyConnections", true);

    stream.release = release;
    stream.status = "open";
    setState(stream, { status: "open", connectedAt: core.nowIso() });
    send(stream, { type: "connected" });
    if (stream.clientId) {
      stream.leave = join(lessonId, { clientId: stream.clientId, userId: user.id, name: user.name, role: found.role });
    }

    // The stream ends by itself past `closesAt` (the window at connect time, as on the site) …
    const closesAt = whiteboardWindow(found.lesson)?.closesAt.getTime() ?? core.now();
    after(stream, Math.max(0, closesAt - core.now()), () => finish(stream, "expired"));
    // … and when the access or the phase is lost (a student removed, a co-leader left, the lesson moved).
    const recheck = () => {
      const viewer = store.users.get(user.id);
      const now = viewer ? access(viewer, lessonId) : null;
      if (!now || now.phase !== "open") return finish(stream, now ? "expired" : "noAccess");
      after(stream, WHITEBOARD_RECHECK_MS, recheck);
    };
    after(stream, WHITEBOARD_RECHECK_MS, recheck);
    // … and the device going offline drops it.
    const watchNetwork = () => {
      if (!deps.isOnline()) return drop(stream);
      after(stream, WHITEBOARD_NETWORK_CHECK_MS, watchNetwork);
    };
    after(stream, WHITEBOARD_NETWORK_CHECK_MS, watchNetwork);

    if (store.controls.boardScript) script.start(lessonId, user);
  }

  // ───────────────────────────── writes ─────────────────────────────

  const applyOps = (user: MockUser, lessonId: string, input: unknown): ApplyBoardOpsResult => {
    const found = resolve(user, lessonId, true);
    const body = input && typeof input === "object" ? (input as { clientId?: unknown; ops?: unknown }) : null;
    // Pages are checked against the ceiling, not the current count: a page may appear in this very batch.
    const ops = parseWhiteboardOps(body?.ops, WHITEBOARD_MAX_PAGES);
    if (!ops) throw errors.invalidData();
    const clientId = parseBoardClientId(body?.clientId);
    const { role } = found;
    let state = loadState(lessonId);

    // Rights first, the whole batch refused: a student never changes the board's state.
    if (role !== "leader" && ops.some((op) => op.type === "state")) throw leaderOnly();

    const upserts = new Map<string, WhiteboardItem>();
    const removed = new Set<string>();
    const taken: string[] = [];
    let skipped = 0;
    let stateChanged = false;

    store.transaction(() => {
      const creates = ops.flatMap((op) => (op.type === "create" ? op.items : []));
      if (creates.length > 0) {
        if (!canDrawOnWhiteboard(role, state)) throw locked();
        // The caps count every row of the board, removed ones included (undo can bring them back).
        const rows = store.boardItems.by("lessonId", lessonId);
        const total = rows.length;
        const own = role === "student" ? rows.filter((row) => row.authorId === user.id).length : 0;
        // A student has his own ceiling and leaves a reserve to the leader.
        const limit = role === "student" ? WHITEBOARD_MAX_ITEMS - WHITEBOARD_LEADER_RESERVE : WHITEBOARD_MAX_ITEMS;
        if (total + creates.length > limit || own + creates.length > WHITEBOARD_MAX_ITEMS_PER_STUDENT) throw tooMany();
      }

      /** Ids of the lesson's rows in the wanted deletion state that the caller may edit; the rest is skipped. */
      const editable = (ids: readonly string[], deleted: boolean): string[] => {
        const allowed = ids.filter((id) => {
          const row = store.boardItems.get(id);
          return row !== undefined && row.lessonId === lessonId && (row.deletedAt !== null) === deleted && canEditWhiteboardItem(role, user.id, row, state);
        });
        skipped += ids.length - allowed.length;
        return allowed;
      };

      for (const op of ops) {
        switch (op.type) {
          case "create": {
            // One id twice in a batch: the first is written (and published).
            const seen = new Set<string>();
            const items = op.items.filter((item) => {
              if (item.page >= state.pageCount || seen.has(item.id)) return false;
              seen.add(item.id);
              return true;
            });
            skipped += op.items.length - items.length;
            const createdAt = core.nowIso();
            for (const item of items) {
              const existing = store.boardItems.get(item.id);
              if (existing) {
                // A repeated request after a lost answer is not an error (`skipDuplicates`), but only what this
                // call wrote is published; an id of someone else's item (picked from a `live` event) is `taken`.
                skipped += 1;
                if (existing.lessonId !== lessonId || existing.authorId !== user.id) taken.push(item.id);
                continue;
              }
              const row = store.boardItems.insert({
                id: item.id,
                lessonId,
                page: item.page,
                kind: item.kind,
                authorId: user.id,
                data: cloneData(item.data),
                createdAt,
                deletedAt: null,
                sample: null,
                localUri: null,
                imageMime: null,
                imageBytes: 0,
              });
              upserts.set(row.id, toItem(row));
            }
            break;
          }
          case "update": {
            const row = store.boardItems.get(op.id);
            if (!row || row.lessonId !== lessonId || row.deletedAt !== null || !canEditWhiteboardItem(role, user.id, row, state)) {
              skipped += 1;
              break;
            }
            const data = parseItemData(row.kind, op.data);
            if (!data) {
              skipped += 1;
              break;
            }
            upserts.set(row.id, toItem(store.boardItems.update(row.id, { data })));
            break;
          }
          case "remove": {
            const deletedAt = core.nowIso();
            for (const id of editable(op.ids, false)) {
              store.boardItems.update(id, { deletedAt });
              removed.add(id);
              upserts.delete(id);
            }
            break;
          }
          case "restore": {
            for (const id of editable(op.ids, true)) {
              const row = store.boardItems.update(id, { deletedAt: null });
              removed.delete(id);
              upserts.set(id, toItem(row));
            }
            break;
          }
          case "state": {
            // Pages are only added (a removed page would take others' work with it), up to the ceiling.
            const board = ensureBoard(lessonId);
            const current = Math.max(state.pageCount, board.pageCount);
            const pageCount = Math.min(WHITEBOARD_MAX_PAGES, Math.max(current, op.pageCount ?? current));
            const next = store.boards.update(lessonId, {
              pageCount,
              ...(op.studentsLocked !== undefined ? { studentsLocked: op.studentsLocked } : {}),
              ...(op.teacherPage !== undefined ? { teacherPage: Math.min(op.teacherPage, pageCount - 1) } : {}),
            });
            state = toState(next);
            stateChanged = true;
            break;
          }
        }
      }
    });

    if (upserts.size > 0 || removed.size > 0) {
      publish(lessonId, { type: "items", clientId, actorId: user.id, items: [...upserts.values()], removed: [...removed] });
    }
    if (stateChanged) publish(lessonId, { type: "state", clientId, actorId: user.id, state });
    return { skipped, taken };
  };

  const sendLive = (user: MockUser, lessonId: string, input: unknown): void => {
    const found = resolve(user, lessonId, true);
    const chunk = parseLiveChunk(input);
    if (!chunk) throw errors.invalidData();
    const state = loadState(lessonId);
    // A cancel chunk passes even while locked: the draft would otherwise hang on the others' screens.
    if (!chunk.cancel && !canDrawOnWhiteboard(found.role, state)) throw locked();
    if (chunk.page >= state.pageCount) throw badPage();
    const clientId = parseBoardClientId(input && typeof input === "object" ? (input as { clientId?: unknown }).clientId : undefined);
    publish(lessonId, { type: "live", clientId, authorId: user.id, ...chunk });
  };

  const sendPresence = (user: MockUser, lessonId: string, input: unknown): void => {
    resolve(user, lessonId, true);
    const clientId = parseBoardClientId(input && typeof input === "object" ? (input as { clientId?: unknown }).clientId : undefined);
    const update = parsePresenceUpdate(input, WHITEBOARD_MAX_PAGES);
    // Only a tab whose board stream is open (it is in the presence list) under this very user.
    const member = clientId ? presence.get(lessonId)?.get(clientId) : undefined;
    if (!update || !member || member.userId !== user.id) throw errors.invalidData();
    publish(lessonId, { type: "cursor", clientId, userId: member.userId, ...update });
  };

  const addImage = (user: MockUser, lessonId: string, input: BoardImageInput): WhiteboardItem => {
    const found = resolve(user, lessonId, true);
    const state = loadState(lessonId);
    if (!canDrawOnWhiteboard(found.role, state)) throw locked();
    if (input.page >= state.pageCount) throw badPage();

    const student = found.role === "student";
    const rows = store.boardItems.by("lessonId", lessonId);
    const images = rows.filter((row) => row.kind === "IMAGE");
    const ownImages = student ? images.filter((row) => row.authorId === user.id).length : 0;
    // A student has his own ceiling of images and less of the total: room stays for the leader's photos.
    if (
      rows.length >= (student ? WHITEBOARD_MAX_ITEMS - WHITEBOARD_LEADER_RESERVE : WHITEBOARD_MAX_ITEMS) ||
      images.length >= (student ? WHITEBOARD_MAX_IMAGES - WHITEBOARD_LEADER_IMAGE_RESERVE : WHITEBOARD_MAX_IMAGES) ||
      ownImages >= WHITEBOARD_MAX_IMAGES_PER_STUDENT
    ) {
      throw tooMany();
    }

    const existing = store.boardItems.get(input.id);
    if (existing) {
      // A retry of the same upload resolves without publishing again; an id of anything else is refused.
      if (existing.lessonId === lessonId && existing.authorId === user.id && existing.kind === "IMAGE") return toItem(existing);
      throw idTaken();
    }

    const row = store.boardItems.insert({
      id: input.id,
      lessonId,
      page: input.page,
      kind: "IMAGE",
      authorId: user.id,
      data: { x: input.data.x, y: input.data.y, w: input.data.w, h: input.data.h },
      createdAt: core.nowIso(),
      deletedAt: null,
      sample: null,
      localUri: input.uri,
      imageMime: input.mime,
      imageBytes: input.bytes,
    });
    const item = toItem(row);
    publish(lessonId, { type: "items", clientId: parseBoardClientId(input.clientId), actorId: user.id, items: [item], removed: [] });
    return toItem(row);
  };

  const readImage = async (user: MockUser, lessonId: string, itemId: string): Promise<BoardImageFile> => {
    resolve(user, lessonId, true);
    const row = typeof itemId === "string" ? store.boardItems.get(itemId) : undefined;
    // No `deletedAt` filter: undo / restore shows the image again.
    if (!row || row.lessonId !== lessonId || row.kind !== "IMAGE" || !row.imageMime) throw errors.notFound("boardImageNotFound");
    const mimeType = row.imageMime;
    if (row.localUri) return { uri: row.localUri, mimeType };
    if (!row.sample) throw errors.notFound("boardImageNotFound");
    const uri = await deps.materializeImage(row.sample, mimeType, `${row.id}.${mimeType === "image/png" ? "png" : "jpg"}`);
    return { uri, mimeType };
  };

  // ───────────────────────────── the scripted participant ─────────────────────────────

  const scriptHost: BoardScriptHost = {
    access,
    state: loadState,
    items: (lessonId) => visibleRows(lessonId).map(toItem),
    applyOps,
    sendLive,
    sendPresence,
    join,
    hasItem: (id) => store.boardItems.has(id),
  };
  const script = createBoardScript(core, { q, host: scriptHost });

  // ───────────────────────────── the interface ─────────────────────────────

  return {
    subscribe(user, lessonId, clientId, listener, onState) {
      const stream: Stream = {
        user,
        lessonId,
        clientId: parseBoardClientId(clientId),
        listener,
        onState,
        status: "connecting",
        unsubscribed: false,
        ended: false,
        release: null,
        leave: null,
        timers: new Set(),
      };
      const set = streams.get(lessonId) ?? new Set<Stream>();
      set.add(stream);
      streams.set(lessonId, set);
      setState(stream, { status: "connecting" });
      later(() => handshake(stream));
      return () => {
        if (stream.unsubscribed) return;
        stream.unsubscribed = true;
        if (stream.ended) return;
        stream.ended = true;
        stream.status = "closed";
        cleanup(stream);
      };
    },
    publish,
    members: membersOf,
    forget(lessonId, change) {
      // SYNC-TODO(board): "moved" — the event, then the check of every stream against the new window (95-sync-whiteboard
      // §3.5.3). Until then a stream learns about the new time at its minute re-check, as before.
      if (change === "moved") return;
      deleteBoard(store, lessonId);
      closeLesson(lessonId, "cancelled");
    },
    // SYNC-TODO(board): the check of every stream, now (95-sync-whiteboard §3.5.3); so far within a minute.
    recheck: () => undefined,
    // SYNC-TODO(board): «Сдать решение» — the items of the frame and their picture (95-sync-whiteboard A1.5).
    region: () => "empty",
    snapshotRegion: async () => null,
    // SYNC-TODO(board): `store.boardPdfs`, filled when a board closes (95-sync-whiteboard §3.5.4, 96 R27).
    pdfUntil: () => null,
    async downloadPdf() {
      throw errors.notImplemented("board.downloadPdf");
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
      for (const board of expired) closeLesson(board.lessonId, store.lessons.has(board.lessonId) ? "expired" : "cancelled");
      return expired.length;
    },
    dispose() {
      for (const lessonId of [...streams.keys()]) closeLesson(lessonId, "expired");
      script.stopAll();
      presence.clear();
      connectionCounts.clear();
    },
    access,
    resolve,
    view(user, lessonId) {
      const found = resolve(user, lessonId, false);
      const { lesson, role, phase } = found;
      const window = whiteboardWindow(lesson);
      const open = phase === "open";
      const snapshot = open ? { state: loadState(lesson.id), items: visibleRows(lesson.id).map(toItem) } : null;
      return {
        serverNow: core.nowIso(),
        lessonId: lesson.id,
        title: deps.title(lesson),
        role,
        phase,
        opensAt: window ? window.opensAt.toISOString() : null,
        closesAt: window ? window.closesAt.toISOString() : null,
        snapshot,
        conditions: open && role === "leader" ? conditions(lesson.id) : null,
        // SYNC-TODO(board): `applyOps` does not hold the limit yet, and a student's `submitWindow` (95-sync-whiteboard C2, A1.3).
        pageLimit: Math.max(
          store.boards.get(lesson.id)?.pageCount ?? 1,
          whiteboardPageLimit({ isOpen: lesson.isOpen, capacity: lesson.capacity, participantCount: store.participants.by("lessonId", lesson.id).length }),
        ),
        submitWindow: null,
      };
    },
    applyOps,
    sendLive,
    sendPresence,
    addImage,
    readImage,
  };
}
