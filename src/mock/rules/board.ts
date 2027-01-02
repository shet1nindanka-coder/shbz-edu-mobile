/**
 * The lesson whiteboard on the mock store — `ctx.board` (docs/spec/93-sync-whiteboard.md §3.6, 94 R6 / R7 / §6;
 * 95-sync-whiteboard.md §3.5: the volume budget, «Сдать», the PDF of a closed board, `moved`).
 *
 * This file is owned by the board area (94 §6: an area-owned exception to «`src/mock/rules` is shared»). It is the
 * port of the site's server side of the board: `lib/whiteboard-data.ts` (access, snapshot, ops, images, prune,
 * forget, named sheets), `lib/whiteboard-archive.ts` (the PDF, the framed area), `lib/whiteboard-realtime.ts` (the per-lesson stream,
 * presence, the connection cap) and the checks of
 * `app/api/lesson-boards/**` (`lib/whiteboard-api.ts`: phase denial, `parseClientId`). The member
 * (`members/board.ts`) adds the session, the rate limits and the lazy prune; the scripted participant
 * (`rules/board-script.ts`) goes through the very same functions as a real caller.
 *
 * Named sheets (101-sync-contract §4): on a lesson of several pupils sheet 1 is shared and each of them has one with his name; on another's he only
 * watches — asked here in ops, live pieces, pictures and hand-ins. The rows hold the full names, and everything that leaves this file goes through
 * `publicState`: short ones.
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
 * - No access or a closed board at the handshake, an access or a sign-in lost at a re-check (every minute, and at once after
 *   `recheck`), `closesAt`, the lesson deleted (`forget`), the board pruned, the dataset replaced (`dispose`): the event
 *   `{ type: "closed", reason }` (`noAccess` — the access or the session; `cancelled` — the deleted lesson; `expired` — the
 *   rest), then the state `closed`, and the stream ends for good (no retry, nothing after it).
 * - The lesson got another time: `{ type: "moved" }`. The board is still open — the stream goes on with the new closing
 *   time; it is not — the state `closed` without a `closed` event: the page itself says when the board opens.
 * - Unsubscribing stops every callback at once (even ones already queued) and leaves the presence list (a
 *   `presence` event to the others).
 */
import type {
  AddBoardPageResult,
  AiMode,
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
import { lessonClosesAt, lessonOpensAt } from "@/domain/lesson-status";
import { shortPersonName, shortPersonNames } from "@/domain/person-name";
import {
  WHITEBOARD_PAGE_CEILING,
  canDrawOnSheet,
  canDrawOnWhiteboard,
  itemsForAi,
  parseLiveChunk,
  parsePage,
  parseWhiteboardOps,
  whiteboardOpHasCard,
  whiteboardPagesFor,
  whiteboardPdfExpiresAt,
  whiteboardPhase,
  whiteboardWindow,
} from "@/domain/whiteboard";
import {
  EMPTY_WHITEBOARD_USAGE,
  fitsWhiteboardBudget,
  growsWhiteboard,
  planWhiteboardOps,
  whiteboardItemWeight,
  whiteboardOpIds,
  type WhiteboardPlan,
  type WhiteboardRow,
  type WhiteboardUsage,
} from "@/domain/whiteboard-budget";
import {
  isForeignSheet,
  parseSheetOwners,
  shortSheetOwners,
  startingSheets,
  studentsWithoutSheet,
  withSheets,
  type SheetOwner,
  type SheetOwners,
} from "@/domain/whiteboard-owners";
import { whiteboardPdfFileName, whiteboardPrintPages, whiteboardRegionItems } from "@/domain/whiteboard-region";
import { parsePresenceUpdate } from "@/domain/whiteboard-select";

import { mockSampleUrl, type MockFileSample } from "../assets";
import type { MockTimer } from "../clock";
import { deleteBoard } from "../store/cascade";
import type { MockBoard, MockBoardItem, MockUser } from "../store/schema";
import { boardRegionRequest } from "./board-identify";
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

/** How often an open stream of a student marks him present (the site's ping: he may only watch, waiting for the start). */
export const WHITEBOARD_PRESENCE_MS = 20_000;

/** Erased items wait for «Отменить» this long; on a full board their place then goes to the new ones. */
export const WHITEBOARD_ERASED_KEEP_MS = 2 * 60_000;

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
    /** The very sign-in the stream was opened with: once it is gone, the stream ends (`noAccess`). */
    sessionId?: string,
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
   * every stream are checked at once, not within a minute; who has come gets his sheet (`giveSheets`).
   */
  recheck(lessonId: string): void;
  /**
   * A pupil has signed up or was let in while the board is there: he gets a sheet with his name at the end, once, and everybody on the board sees it at
   * once (`state` with empty ids). No board yet — its sheets are given out as it opens. Nobody's sheet is ever taken away (the site's `giveStudentSheets`).
   */
  giveSheets(lessonId: string): void;
  /** Another pupil's named sheet: he sees the solution there, but cannot hand it in as his own. */
  isForeignSheet(user: MockUser, lessonId: string, page: number): boolean;
  /**
   * What the frame of «Сдать» holds: the visible items of the page that meet it, plus every text of the page (its real
   * size is not known); `"empty"` when nothing meets it. `forAi`: the AI will read it — without the lines of the students who do not allow it and
   * without the photos of the leaders (`itemsForAi`). Otherwise only a teacher sees it, and it is whole.
   */
  region(lessonId: string, page: number, box: WhiteboardBox, forAi?: boolean): WhiteboardItem[] | "empty";
  /** The picture of that area, drawn by the device hook `renderBoardRegion`; null when it could not be drawn. */
  snapshotRegion(lessonId: string, page: number, box: WhiteboardBox, forAi?: boolean): Promise<FileUpload | null>;
  /**
   * Until when the PDF of the lesson's closed board is kept; null when there is none or it has expired. The fact only:
   * whether the viewer may download it is the caller's question.
   */
  pdfUntil(lessonId: string): IsoDateTime | null;
  /**
   * `GET /board/{lessonId}/pdf` — the PDF of a closed board, in any phase; `404 lessonNotFound` without access or PDF.
   * `materialize` turns the sample that stands in for it into a local file (`ctx.documents.download("boardPdf", …)`).
   */
  downloadPdf(user: MockUser, lessonId: string, materialize: (fileName: string) => Promise<string>): Promise<DownloadedFile>;
  /**
   * The site's `pruneExpiredWhiteboards` [MOBILE addition to the interface of §3.6.5]: deletes every board (with
   * its items) whose lesson is gone, has no start, or whose phase is not `open` any more, and ends their
   * streams. A CLOSED board with something on it first leaves its PDF and tells the students (95-sync-whiteboard §3.5.4); a
   * board moved ahead does not. PDFs past their 7 days go too. Returns how many boards went. Run lazily by every board
   * call, by the `boardSweep` job every 10 mock minutes and once at start.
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
  /** `POST /board/{lessonId}` — a batch of ops, all-or-nothing (93-sync-whiteboard §3.6.2, 95-sync-whiteboard §3.5.1). */
  applyOps(user: MockUser, lessonId: string, input: unknown): ApplyBoardOpsResult;
  /** `POST /board/{lessonId}/live` — a chunk of the line being written, broadcast as `live` (§3.6.3). */
  sendLive(user: MockUser, lessonId: string, input: unknown): void;
  /** `POST /board/{lessonId}/presence` — pointer, laser trail, visible box, broadcast as `cursor` (§3.6.3); the sheet stays with the member. */
  sendPresence(user: MockUser, lessonId: string, input: unknown): void;
  /** `POST /board/{lessonId}/pages` — a new sheet with the number the server gives (101 §8.1; the site's `addWhiteboardPage`). */
  addPage(user: MockUser, lessonId: string, input: unknown): AddBoardPageResult;
  /** `POST /board/{lessonId}/call` — «Все ко мне» / «Все по своим листам»: published, stored nowhere (101 §8.1). */
  callStudents(user: MockUser, lessonId: string, input: unknown): void;
  /**
   * The write of `POST /board/{lessonId}/images` (the site's `addWhiteboardImage`): access and phase again, then
   * the own picture of this id (a retry of the same upload resolves with that row without publishing), locked, page, another pupil's sheet, a taken id, room.
   */
  addImage(user: MockUser, lessonId: string, input: BoardImageInput): WhiteboardItem;
  /**
   * `GET /board/{lessonId}/images/{itemId}` — an IMAGE item of the lesson as a local file: the picked file as is, a
   * fixture sample through the device's sample materialisation. A removed one only for those who can bring it back: a
   * leader and its author.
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
  /** Turns a bundled sample into a local file URI (the client's `materializeDocument` hook): a board picture. */
  materializeImage: (sample: MockFileSample, mimeType: "image/png" | "image/jpeg", fileName: string) => Promise<string>;
  /** `whiteboardPdf` — the students of a board whose PDF was saved. */
  notify: Pick<MockNotifications, "whiteboardPdf">;
  /**
   * Being on the board counts as being at the lesson (`ctx.lessons.notePresence`, 96 R12): after each successful call of
   * a student, at his stream's handshake and every 20 s. Never for the scripted participant.
   */
  notePresence: (userId: string, lessonId: string) => void;
  /** `ctx.ai` of the pupil who hands in from the board, and of everybody whose lines are in the frame. */
  aiMode: (studentId: string) => AiMode;
  hasAiConsent: (studentId: string) => boolean;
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
  /** The sign-in it was opened with; undefined — not checked. */
  sessionId?: string;
  /** Ends the stream at `closesAt`; set anew when the lesson gets another time. */
  closing: MockTimer | null;
};

/** A deep copy of item data: rows are frozen only on the surface, a DTO never shares arrays with the store. */
function cloneData(data: WhiteboardItemData): WhiteboardItemData {
  return "points" in data ? { ...data, points: [...data.points] } : { ...data };
}

function toItem(row: MockBoardItem): WhiteboardItem {
  return { id: row.id, page: row.page, kind: row.kind, authorId: row.authorId, data: cloneData(row.data), createdAt: row.createdAt };
}

function toState(board: MockBoard): WhiteboardState {
  return {
    pageCount: board.pageCount,
    studentsLocked: board.studentsLocked,
    teacherPage: Math.min(board.teacherPage, board.pageCount - 1),
    owners: parseSheetOwners(board.sheetOwners),
  };
}

/** The site's `publicWhiteboardState`: what everybody on the board gets — the owners of the sheets by short names. */
function publicState(state: WhiteboardState): WhiteboardState {
  return { ...state, owners: shortSheetOwners(state.owners) };
}

/** The columns of a board with these sheets (the site's `sheetColumns`). */
function sheetColumns(owners: SheetOwners): Pick<MockBoard, "pageCount" | "sheetOwners"> {
  return { pageCount: owners.length, sheetOwners: owners.some(Boolean) ? [...owners] : [] };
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
  const foreignSheet = () => errors.make({ status: 403, code: "boardForeignSheet", message: (dict) => dict.apiCommon.whiteboard.foreignSheet });
  const pagesLimit = () => errors.make({ status: 403, code: "boardPagesLimit", message: (dict) => dict.apiCommon.whiteboard.pagesLimit });
  const studentPagesLimit = () => errors.make({ status: 403, code: "boardStudentPagesLimit", message: (dict) => dict.apiCommon.whiteboard.studentPagesLimit });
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

  /** Who gets a sheet of his own: the pupils of a lesson of several, by name. One to one all sheets are shared — nobody (the site's `sheetStudents`). */
  const sheetStudents = (lessonId: string): SheetOwner[] => {
    const students = q.participants(lessonId).flatMap(({ studentId }) => {
      const student = q.user(studentId);
      return student ? [{ id: student.id, name: student.name }] : [];
    });
    return q.lesson(lessonId)?.isOpen || students.length > 1 ? students : [];
  };

  /** The site's `ensureBoard`: the row is created on the first use inside the window, its sheets are given out at once. */
  const ensureBoard = (lessonId: string): MockBoard => {
    const existing = store.boards.get(lessonId);
    if (existing) return existing;
    return store.boards.insert({ id: lessonId, lessonId, ...sheetColumns(startingSheets(sheetStudents(lessonId))), studentsLocked: false, teacherPage: 0 });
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
      if (items.length > 0) groups.push({ studentId: participant.studentId, studentName: student?.name ?? "", items });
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

  /** As his sheet is called; of a teacher the same short form. */
  const shortNameOf = (lessonId: string, { id, name }: Pick<MockUser, "id" | "name">): string => {
    const students = q.participants(lessonId).flatMap(({ studentId }) => q.user(studentId) ?? []);
    const at = students.findIndex((student) => student.id === id);
    return at < 0 ? shortPersonName(name) : shortPersonNames(students.map((student) => student.name))[at]!;
  };

  /**
   * The site's `joinWhiteboard`: a clientId of another user is not taken over; leaving removes only the own record. The list goes to every pupil of the lesson, so
   * the name in it is the short one of the sheets (owner 01.01.2027; the site still sends the whole one — 101 §17).
   */
  const join = (lessonId: string, user: Pick<MockUser, "id" | "name">, { clientId, role }: Pick<WhiteboardMember, "clientId" | "role">): (() => void) => {
    const member: WhiteboardMember = { clientId, userId: user.id, name: shortNameOf(lessonId, user), role };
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
    if (stream.ended) return;
    const timer = core.clock.setTimeout(() => {
      stream.timers.delete(timer);
      if (!stream.ended) work();
    }, delayMs);
    stream.timers.add(timer);
  };

  /** The stream ends by itself at `closesAt`; a lesson that got another time sets the moment anew. */
  const armClosing = (stream: Stream, lesson: Lesson): void => {
    if (stream.closing) {
      stream.closing.cancel();
      stream.timers.delete(stream.closing);
    }
    const closesAt = whiteboardWindow(lesson)?.closesAt.getTime() ?? core.now();
    const timer = core.clock.setTimeout(() => {
      stream.timers.delete(timer);
      finish(stream, "expired");
    }, Math.max(0, closesAt - core.now()));
    stream.closing = timer;
    stream.timers.add(timer);
  };

  /** That very sign-in, not just any of the user (the site's `currentSessionProbe`). */
  const isSignedIn = (stream: Stream): boolean => {
    if (stream.sessionId === undefined) return true;
    const session = store.sessions.get(stream.sessionId);
    return session !== undefined && session.userId === stream.user.id && Date.parse(session.expiresAt) > core.now();
  };

  /** What the stream's user may see now; null — no access any more, or signed out. */
  const accessOf = (stream: Stream): BoardAccess | null => {
    const viewer = isSignedIn(stream) ? store.users.get(stream.user.id) : undefined;
    return viewer ? access(viewer, stream.lessonId) : null;
  };

  /** Frees everything a stream holds. The stream must already be `ended`. */
  const cleanup = (stream: Stream): void => {
    for (const timer of stream.timers) timer.cancel();
    stream.timers.clear();
    stream.closing = null;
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

  /** The lesson got another time and its board is not open now: the page says when it opens, nothing has «closed». */
  const finishMoved = (stream: Stream, announce: boolean): void => {
    if (stream.ended) return;
    if (announce) send(stream, { type: "moved" });
    setState(stream, { status: "closed" });
    stream.ended = true;
    stream.status = "closed";
    cleanup(stream);
  };

  /** The sign-in, the access and the phase of an open stream, now. `announced` — it has heard about the move already. */
  const checkStream = (stream: Stream, announced = false): void => {
    if (stream.ended || stream.status !== "open") return;
    const found = accessOf(stream);
    if (!found) return finish(stream, "noAccess");
    if (found.phase === "closed") return finish(stream, "expired");
    if (found.phase !== "open") return finishMoved(stream, !announced);
    armClosing(stream, found.lesson);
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
    stream.closing = null;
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
    const found = accessOf(stream);
    if (!found) return finish(stream, "noAccess");
    if (found.phase === "closed") return finish(stream, "expired");
    if (found.phase !== "open") return finishMoved(stream, true);
    const taken = stream.clientId ? presence.get(lessonId)?.get(stream.clientId) : undefined;
    if (taken && taken.userId !== user.id) return refuse(stream, "serviceUnavailable", false);
    const release = acquireConnection(user.id);
    if (!release) return refuse(stream, "tooManyConnections", true);

    stream.release = release;
    stream.status = "open";
    setState(stream, { status: "open", connectedAt: core.nowIso() });
    send(stream, { type: "connected" });
    if (stream.clientId) {
      stream.leave = join(lessonId, user, { clientId: stream.clientId, role: found.role });
    }

    // The stream ends by itself past `closesAt` …
    armClosing(stream, found.lesson);
    // … and when the sign-in, the access or the phase is lost (a student removed, a co-leader left, the lesson moved).
    const recheck = () => {
      checkStream(stream);
      after(stream, WHITEBOARD_RECHECK_MS, recheck);
    };
    after(stream, WHITEBOARD_RECHECK_MS, recheck);
    // Being on the board counts as being at the lesson: who opened it early and only watches is marked at the start.
    const markPresent = () => {
      deps.notePresence(user.id, lessonId);
      after(stream, WHITEBOARD_PRESENCE_MS, markPresent);
    };
    markPresent();
    // … and the device going offline drops it.
    const watchNetwork = () => {
      if (!deps.isOnline()) return drop(stream);
      after(stream, WHITEBOARD_NETWORK_CHECK_MS, watchNetwork);
    };
    after(stream, WHITEBOARD_NETWORK_CHECK_MS, watchNetwork);

    if (store.controls.boardScript) script.start(lessonId, user);
  }

  // ───────────────────────────── writes ─────────────────────────────

  /** How much lies on the board, erased items included («Отменить» brings them back): all of it, and this person's part. */
  const usageOf = (lessonId: string, userId: string): { total: WhiteboardUsage; own: WhiteboardUsage } => {
    const total = { ...EMPTY_WHITEBOARD_USAGE };
    const own = { ...EMPTY_WHITEBOARD_USAGE };
    for (const row of store.boardItems.by("lessonId", lessonId)) {
      const weight = whiteboardItemWeight(row.kind, row.data);
      for (const usage of row.authorId === userId ? [total, own] : [total]) {
        usage.items += 1;
        usage.weight += weight;
        if (row.kind === "IMAGE") {
          usage.images += 1;
          usage.imageBytes += row.imageBytes;
        } else if (row.kind === "TEXT") {
          usage.cards += 1;
          usage.cardChars += weight;
        }
      }
    }
    return { total, own };
  };

  /**
   * Whether the board has room for what is added. A full one first gives up what was erased more than two minutes ago: a
   * leader frees the whole board, a student only his own; `keepIds` — the items the request itself names.
   */
  const hasRoom = (role: WhiteboardRole, lessonId: string, userId: string, added: WhiteboardUsage, keepIds: readonly string[]): boolean => {
    if (!growsWhiteboard(added)) return true;
    const usage = usageOf(lessonId, userId);
    if (fitsWhiteboardBudget(role, usage.total, usage.own, added)) return true;
    const before = new Date(core.now() - WHITEBOARD_ERASED_KEEP_MS).toISOString();
    const keep = new Set(keepIds);
    const stale = store.boardItems
      .by("lessonId", lessonId)
      .filter((row) => row.deletedAt !== null && row.deletedAt < before && !keep.has(row.id) && (role === "leader" || row.authorId === userId));
    if (stale.length === 0) return false;
    for (const row of stale) store.boardItems.delete(row.id);
    const after = usageOf(lessonId, userId);
    return fitsWhiteboardBudget(role, after.total, after.own, added);
  };

  /** The rows a batch names, as the plan needs them; an id of another board is `taken` there. */
  const planRows = (ids: readonly string[]): WhiteboardRow[] =>
    ids.flatMap((id) => {
      const row = store.boardItems.get(id);
      if (!row) return [];
      return [
        {
          id: row.id,
          lessonId: row.lessonId,
          page: row.page,
          kind: row.kind,
          authorId: row.authorId,
          weight: whiteboardItemWeight(row.kind, row.data),
          deleted: row.deletedAt !== null,
          createdAt: new Date(row.createdAt),
        },
      ];
    });

  /** Writes the plan and returns the items everyone sees after it (what the event carries). */
  const writePlan = (lessonId: string, userId: string, plan: WhiteboardPlan): WhiteboardItem[] => {
    const now = core.nowIso();
    const items: WhiteboardItem[] = [];
    for (const item of plan.creates) {
      const row = store.boardItems.insert({
        id: item.id,
        lessonId,
        page: item.page,
        kind: item.kind,
        authorId: userId,
        data: cloneData(item.data),
        createdAt: now,
        deletedAt: item.deleted ? now : null,
        sample: null,
        localUri: null,
        imageMime: null,
        imageBytes: 0,
      });
      if (!item.deleted) items.push(toItem(row));
    }
    const removed = new Set(plan.removed.map((row) => row.id));
    for (const { row, data } of plan.updates) {
      const updated = store.boardItems.update(row.id, { data });
      // What is restored below goes out from there, what is erased does not go out at all.
      if (!removed.has(row.id) && !row.deleted) items.push(toItem(updated));
    }
    for (const id of removed) store.boardItems.update(id, { deletedAt: now });
    for (const row of plan.restored) items.push(toItem(store.boardItems.update(row.id, { deletedAt: null })));
    if (plan.stateChanged) store.boards.update(lessonId, { studentsLocked: plan.state.studentsLocked, teacherPage: plan.state.teacherPage });
    return items;
  };

  const applyOps = (user: MockUser, lessonId: string, input: unknown): ApplyBoardOpsResult => {
    const { role } = resolve(user, lessonId, true);
    const body = input && typeof input === "object" ? (input as { clientId?: unknown; ops?: unknown }) : null;
    // Pages are parsed against the ceiling; what stands on a sheet that is not there is skipped by the plan.
    const ops = parseWhiteboardOps(body?.ops, WHITEBOARD_PAGE_CEILING);
    if (!ops) throw errors.invalidData();
    const clientId = parseBoardClientId(body?.clientId);

    // Rights first, the whole batch refused: a student changes neither the board's state nor its condition cards.
    if (role !== "leader" && ops.some((op) => op.type === "state" || whiteboardOpHasCard(op))) throw leaderOnly();

    // The batch is played in memory first (`planWhiteboardOps`), then checked, then written — all of it or nothing.
    const { plan, items } = store.transaction(() => {
      const state = loadState(lessonId);
      if (ops.some((op) => op.type === "create") && !canDrawOnWhiteboard(role, state)) throw locked();
      const ids = whiteboardOpIds(ops);
      const planned = planWhiteboardOps({ ops, rows: planRows(ids), lessonId, role, userId: user.id, state });
      if (!hasRoom(role, lessonId, user.id, planned.added, ids)) throw tooMany();
      return { plan: planned, items: writePlan(lessonId, user.id, planned) };
    });

    if (items.length > 0 || plan.removedIds.length > 0) {
      publish(lessonId, { type: "items", clientId, actorId: user.id, items, removed: plan.removedIds });
    }
    if (plan.stateChanged) publish(lessonId, { type: "state", clientId, actorId: user.id, state: publicState(plan.state) });
    return { skipped: plan.skipped, taken: plan.taken };
  };

  // ───────────────────────────── sheets (101-sync-contract §4) ─────────────────────────────

  const addPage = (user: MockUser, lessonId: string, input: unknown): AddBoardPageResult => {
    const { role } = resolve(user, lessonId, true);
    const state = store.transaction(() => {
      const current = loadState(lessonId);
      if (!canDrawOnWhiteboard(role, current)) throw locked();
      if (current.pageCount >= whiteboardPagesFor(role, current.owners)) throw role === "leader" ? pagesLimit() : studentPagesLimit();
      if (role === "student" && !deps.limits.check("whiteboard:student-pages", `${lessonId}:${user.id}`).allowed) throw studentPagesLimit();
      // The number is the server's: of two who have pressed at once each gets his own. A pupil's new sheet is his too where the sheets have names.
      const page = current.pageCount;
      const mine = role === "student" && current.owners.some(Boolean) ? { id: user.id, name: user.name } : null;
      return toState(store.boards.update(lessonId, { ...sheetColumns(withSheets(current.owners, page, [mine])), teacherPage: role === "leader" ? page : current.teacherPage }));
    });
    const clientId = parseBoardClientId(input && typeof input === "object" ? (input as { clientId?: unknown }).clientId : undefined);
    const open = publicState(state);
    publish(lessonId, { type: "state", clientId, actorId: user.id, state: open });
    return { page: state.pageCount - 1, owners: open.owners };
  };

  const giveSheets = (lessonId: string): void => {
    const board = store.boards.get(lessonId);
    if (!board) return;
    const current = toState(board);
    const added = studentsWithoutSheet(current.owners, sheetStudents(lessonId));
    if (added.length === 0) return;
    const state = toState(store.boards.update(lessonId, sheetColumns(withSheets(current.owners, current.pageCount, added))));
    publish(lessonId, { type: "state", clientId: "", actorId: "", state: publicState(state) });
  };

  const callStudents = (user: MockUser, lessonId: string, input: unknown): void => {
    const { role } = resolve(user, lessonId, true);
    if (role !== "leader") throw leaderOnly();
    const body = input && typeof input === "object" ? (input as { clientId?: unknown; to?: unknown; page?: unknown }) : null;
    const page = parsePage(body?.page, WHITEBOARD_PAGE_CEILING);
    if ((body?.to !== "teacher" && body?.to !== "own") || page === null) throw errors.invalidData();
    // Who has called and from which sheet: there may be two leaders, and the students go to this one.
    publish(lessonId, { type: "call", to: body.to, guide: parseBoardClientId(body.clientId), page });
    script.called(lessonId, body.to);
  };

  const sendLive = (user: MockUser, lessonId: string, input: unknown): void => {
    const found = resolve(user, lessonId, true);
    const chunk = parseLiveChunk(input);
    if (!chunk) throw errors.invalidData();
    const state = loadState(lessonId);
    // A cancel chunk passes even while locked: the draft would otherwise hang on the others' screens.
    if (!chunk.cancel && !canDrawOnWhiteboard(found.role, state)) throw locked();
    if (chunk.page >= state.pageCount) throw badPage();
    if (!chunk.cancel && !canDrawOnSheet(found.role, user.id, state, chunk.page)) throw foreignSheet();
    const clientId = parseBoardClientId(input && typeof input === "object" ? (input as { clientId?: unknown }).clientId : undefined);
    publish(lessonId, { type: "live", clientId, authorId: user.id, ...chunk });
  };

  const sendPresence = (user: MockUser, lessonId: string, input: unknown): void => {
    resolve(user, lessonId, true);
    const clientId = parseBoardClientId(input && typeof input === "object" ? (input as { clientId?: unknown }).clientId : undefined);
    const update = parsePresenceUpdate(input, WHITEBOARD_PAGE_CEILING);
    // Only a tab whose board stream is open (it is in the presence list) under this very user.
    const member = clientId ? presence.get(lessonId)?.get(clientId) : undefined;
    if (!update || !member || member.userId !== user.id) throw errors.invalidData();
    // On which sheet he is stands in the list of sheets, also for who comes later.
    member.page = update.page;
    publish(lessonId, { type: "cursor", clientId, userId: member.userId, ...update });
  };

  const addImage = (user: MockUser, lessonId: string, input: BoardImageInput): WhiteboardItem => {
    const found = resolve(user, lessonId, true);
    const state = loadState(lessonId);
    // A retry of the same upload resolves without publishing again, before anything is asked: the picture is there, and a lock that has fallen since its lost
    // answer says nothing of it — refused, it was held by the app and put a second time (101-sync-contract §18.3, 3).
    const existing = store.boardItems.get(input.id);
    if (existing && existing.lessonId === lessonId && existing.authorId === user.id && existing.kind === "IMAGE") return toItem(existing);
    if (!canDrawOnWhiteboard(found.role, state)) throw locked();
    if (input.page >= state.pageCount) throw badPage();
    if (!canDrawOnSheet(found.role, user.id, state, input.page)) throw foreignSheet();
    // An id of anything else is refused.
    if (existing) throw idTaken();
    const room = store.transaction(() =>
      hasRoom(found.role, lessonId, user.id, { ...EMPTY_WHITEBOARD_USAGE, items: 1, images: 1, imageBytes: input.bytes }, [input.id]),
    );
    if (!room) throw tooMany();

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

  /** A local file of a picture: the picked one as is, a fixture sample from the device layer; null when it has neither. */
  const imageFile = async (row: MockBoardItem): Promise<BoardImageFile | null> => {
    if (row.kind !== "IMAGE" || !row.imageMime) return null;
    const mimeType = row.imageMime;
    if (row.localUri) return { uri: row.localUri, mimeType };
    if (!row.sample) return null;
    return { uri: await deps.materializeImage(row.sample, mimeType, `${row.id}.${mimeType === "image/png" ? "png" : "jpg"}`), mimeType };
  };

  const readImage = async (user: MockUser, lessonId: string, itemId: string): Promise<BoardImageFile> => {
    const { role } = resolve(user, lessonId, true);
    const row = typeof itemId === "string" ? store.boardItems.get(itemId) : undefined;
    // A photo put by mistake and removed at once: only those who can bring it back still read it.
    const readable = row !== undefined && row.lessonId === lessonId && (row.deletedAt === null || role === "leader" || row.authorId === user.id);
    const file = readable ? await imageFile(row) : null;
    if (!file) throw errors.notFound("boardImageNotFound");
    return file;
  };

  // ───────────────────────────── «Сдать решение»: the framed area ─────────────────────────────

  /** What the AI may see of the board (the site's `selectItemsForAi`): who made an item, and whether the AI is allowed for this student. */
  const forTheAi = (items: readonly WhiteboardItem[]): WhiteboardItem[] => {
    const leaders = new Set<string>();
    const students = new Set<string>();
    for (const { authorId } of items) {
      const author = q.user(authorId);
      if (!author) continue;
      if (author.role !== "STUDENT") leaders.add(author.id);
      else if (deps.hasAiConsent(author.id)) students.add(author.id);
    }
    return itemsForAi(items, { leaders, students });
  };

  const region = (lessonId: string, page: number, box: WhiteboardBox, forAi = false): WhiteboardItem[] | "empty" => {
    const items = visibleRows(lessonId).map(toItem);
    return whiteboardRegionItems(forAi ? forTheAi(items) : items, page, box);
  };

  const snapshotRegion = async (lessonId: string, page: number, box: WhiteboardBox, forAi = false): Promise<FileUpload | null> => {
    const items = region(lessonId, page, box, forAi);
    if (items === "empty") return null;
    const uris = new Map<string, string>();
    for (const item of items) {
      const row = item.kind === "IMAGE" ? store.boardItems.get(item.id) : undefined;
      // A picture that cannot be read is left out of the snapshot, as on the site.
      const file = row ? await imageFile(row).catch(() => null) : null;
      if (file) uris.set(item.id, file.uri);
    }
    const drawn = deps.renderRegion
      ? await deps.renderRegion(boardRegionRequest(items, box, (id) => uris.get(id) ?? null)).catch(() => null)
      : { uri: mockSampleUrl("photo3"), size: 1 };
    return drawn && drawn.size > 0 ? { uri: drawn.uri, name: "board.png", mimeType: "image/png", size: drawn.size } : null;
  };

  // ───────────────────────────── the PDF of a closed board ─────────────────────────────

  const pdfUntil = (lessonId: string): IsoDateTime | null => {
    const pdf = store.boardPdfs.get(lessonId);
    return pdf && Date.parse(pdf.expiresAt) > core.now() ? pdf.expiresAt : null;
  };

  /** Prints a board that has just closed (the site's `archiveWhiteboard`); returns until when the PDF is kept. */
  const archive = (lesson: Lesson): IsoDateTime | null => {
    const window = whiteboardWindow(lesson);
    const pages = whiteboardPrintPages(visibleRows(lesson.id).map(toItem)).length;
    if (!window || pages === 0) return null;
    const expiresAt = whiteboardPdfExpiresAt(window.closesAt).toISOString();
    // The app was away for more than a week: a PDF nobody can open any more is neither kept nor announced.
    if (Date.parse(expiresAt) <= core.now()) return null;
    const saved = { pageCount: pages, createdAt: core.nowIso(), expiresAt };
    if (store.boardPdfs.has(lesson.id)) store.boardPdfs.update(lesson.id, saved);
    else store.boardPdfs.insert({ id: lesson.id, lessonId: lesson.id, ...saved });
    return expiresAt;
  };

  const prune = (): number => {
    const now = core.now();
    store.boardPdfs.deleteWhere((pdf) => Date.parse(pdf.expiresAt) <= now);
    const gone = store.boards.filter((board) => {
      const lesson = store.lessons.get(board.lessonId);
      return !lesson || whiteboardPhase(lesson, now) !== "open";
    });
    if (gone.length === 0) return 0;
    const saved: { lesson: Lesson; until: IsoDateTime }[] = [];
    store.transaction(() => {
      for (const { lessonId } of gone) {
        const lesson = store.lessons.get(lessonId);
        // Only a board that has closed: one whose lesson was moved ahead goes without a PDF.
        const until = lesson && whiteboardPhase(lesson, now) === "closed" ? archive(lesson) : null;
        if (lesson && until) saved.push({ lesson, until });
        deleteBoard(store, lessonId);
      }
    });
    for (const { lesson, until } of saved) {
      deps.notify.whiteboardPdf(store.participants.by("lessonId", lesson.id).map((participant) => participant.studentId), lesson, until);
    }
    for (const { lessonId } of gone) {
      const lesson = store.lessons.get(lessonId);
      if (!lesson) closeLesson(lessonId, "cancelled");
      else if (whiteboardPhase(lesson, now) === "closed") closeLesson(lessonId, "expired");
      else for (const stream of openStreams(lessonId)) finishMoved(stream, true);
    }
    return gone.length;
  };

  // ───────────────────────────── the scripted participant ─────────────────────────────

  const scriptHost: BoardScriptHost = {
    access,
    state: loadState,
    items: (lessonId) => visibleRows(lessonId).map(toItem),
    applyOps,
    sendLive,
    sendPresence,
    callStudents,
    join,
    hasItem: (id) => store.boardItems.has(id),
    conditions,
  };
  const script = createBoardScript(core, { q, host: scriptHost });

  /** When a student hands solutions in from the board: while the lesson is open for work. The AI has nothing to do with it (100 §7.2). */
  const submitWindowOf = (lesson: Lesson): BoardView["submitWindow"] => {
    const closesAt = lesson.startsAt ? lessonClosesAt(lesson) : null;
    if (!lesson.startsAt || !closesAt) return null;
    return { opensAt: lessonOpensAt(lesson.startsAt).toISOString(), closesAt: closesAt.toISOString() };
  };

  // ───────────────────────────── the interface ─────────────────────────────

  return {
    subscribe(user, lessonId, clientId, listener, onState, sessionId) {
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
        sessionId,
        closing: null,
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
      if (change === "cancelled") {
        deleteBoard(store, lessonId);
        closeLesson(lessonId, "cancelled");
        return;
      }
      // The rows stay. Everyone hears about it first, then each stream is checked against the new window.
      const list = openStreams(lessonId);
      for (const stream of list) send(stream, { type: "moved" });
      for (const stream of list) checkStream(stream, true);
    },
    recheck(lessonId) {
      for (const stream of openStreams(lessonId)) checkStream(stream);
      giveSheets(lessonId);
    },
    giveSheets,
    isForeignSheet: (user, lessonId, page) => {
      const board = store.boards.get(lessonId);
      return board !== undefined && isForeignSheet(user.role === "STUDENT" ? "student" : "leader", user.id, toState(board), page);
    },
    region,
    snapshotRegion,
    pdfUntil,
    async downloadPdf(user, lessonId, materialize) {
      const { lesson } = resolve(user, lessonId, false);
      if (pdfUntil(lesson.id) === null) throw lessonNotFound();
      const fileName = whiteboardPdfFileName(lesson.startsAt);
      return { uri: await materialize(fileName), fileName };
    },
    prune,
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
      // Signed up when the board was open already: his sheet is made before the snapshot.
      if (open) giveSheets(lesson.id);
      const state = open ? publicState(loadState(lesson.id)) : null;
      const snapshot = state ? { state, items: visibleRows(lesson.id).map(toItem) } : null;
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
        submitWindow: role === "student" ? submitWindowOf(lesson) : null,
        aiMode: role === "student" ? deps.aiMode(user.id) : "off",
      };
    },
    applyOps,
    sendLive,
    sendPresence,
    addPage,
    callStudents,
    addImage,
    readImage,
  };
}
