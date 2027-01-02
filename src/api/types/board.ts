/**
 * The lesson whiteboard («Доска занятия», owner 15.12 / 16.12.2026): member `board` (94 R6).
 * Source: docs/spec/101-sync-contract.md §8 (A4 sheets with names), 93-sync-whiteboard.md §3.1, 95-sync-whiteboard.md §3.1 and A1.2 (site
 * `lib/whiteboard.ts`, `lib/whiteboard-owners.ts`, `lib/whiteboard-select.ts`, `lib/whiteboard-realtime.ts`, `lib/whiteboard-data.ts`).
 *
 * The item, op, live-chunk and presence shapes are declared once, by the pure domain port
 * (`src/domain/whiteboard*.ts`), and re-exported here so the domain and the wire cannot drift; the domain imports
 * nothing from `src/api`. `ImageData` is renamed on export because the DOM lib has a global `ImageData`.
 * In this file «board» = the whiteboard; the teacher's lesson page (`planner.getLessonBoard`) is unrelated.
 */
import type {
  Box as WhiteboardBox,
  WhiteboardCall,
  WhiteboardCloseReason,
  WhiteboardItem,
  WhiteboardLiveChunk,
  WhiteboardPhase,
  WhiteboardRole,
  WhiteboardState,
} from "@/domain/whiteboard";
import type { SheetOwners } from "@/domain/whiteboard-owners";
import type { PresenceUpdate as WhiteboardPresenceUpdate } from "@/domain/whiteboard-select";

import type { AiMode, IsoDateTime } from "./primitives";
import type { FileRef, PhotoUpload, RealtimeConnectionState } from "./shared";
import type { LessonSubmissionDto } from "./student-homework-lesson";

export type {
  Box as WhiteboardBox,
  ImageData as WhiteboardImageData,
  StrokeData,
  TextData,
  WhiteboardCall,
  WhiteboardCloseReason,
  WhiteboardItem,
  WhiteboardItemData,
  WhiteboardItemKindName,
  WhiteboardLiveChunk,
  WhiteboardOp,
  WhiteboardPhase,
  WhiteboardRole,
  WhiteboardState,
} from "@/domain/whiteboard";
export type { SheetOwner, SheetOwners } from "@/domain/whiteboard-owners";
export type { LaserSegment, PresenceUpdate as WhiteboardPresenceUpdate, PresenceView, ShapeKind } from "@/domain/whiteboard-select";

/**
 * A person on the board right now (one per open board screen; a user may be there from several devices). `page` — the sheet he is on; absent — he has
 * not said yet.
 */
export type WhiteboardMember = { clientId: string; userId: string; name: string; role: WhiteboardRole; page?: number };

/**
 * The events of one board's stream (site `lib/whiteboard-realtime.ts`). An `items` / `state` / `live` / `cursor`
 * event is the caller's own echo only when BOTH `clientId` equals the screen's client id and the actor id
 * (`actorId ?? authorId ?? userId`) is the viewer's id: a foreign client id can be forged.
 */
export type WhiteboardEvent =
  /** Created / updated / restored items and removed ids, after `applyOps` or `uploadImage`. */
  | { type: "items"; clientId: string; actorId: string; items: WhiteboardItem[]; removed: string[] }
  /** Both ids are "" when the server itself has given a latecomer his sheet. Applied in the order of the server, the own echo too. */
  | { type: "state"; clientId: string; actorId: string; state: WhiteboardState }
  /** A chunk of a line being written; the finished line arrives as `items` with the same id (`strokeId`). */
  | ({ type: "live"; clientId: string; authorId: string } & WhiteboardLiveChunk)
  /** Everyone on the board now (on every join and leave). */
  | { type: "presence"; members: WhiteboardMember[] }
  /** Pointer, laser trail and visible box of one member. */
  | ({ type: "cursor"; clientId: string; userId: string } & WhiteboardPresenceUpdate)
  /** A leader gathers the students: to himself (`guide` — his client id, `page` — his sheet), or each to his own sheet. Stored nowhere. */
  | { type: "call"; to: WhiteboardCall; guide: string; page: number }
  /** The board is gone: its window ended, the lesson was deleted, or access was lost; the stream ends. The first reason stays. */
  | { type: "closed"; reason: WhiteboardCloseReason }
  /** The lesson has another time: read the board page again. */
  | { type: "moved" };

/** What `board.subscribe` delivers: the site's SSE frames, `connected` included (the screen resyncs on each). */
export type BoardStreamEvent = { type: "connected" } | WhiteboardEvent;

/** A number condition for «Условие на доску» (leaders only; never answers). Site `getWhiteboardConditions`. */
export type WhiteboardConditionItem = {
  /** `LessonAssignmentItem` id. */
  id: string;
  number: string;
  topicTitle: string;
  conditionLatex: string | null;
  /**
   * [MOBILE] The topic's homework file when it is a PDF / PNG / JPEG (a docx cannot go on the board); else null. The site
   * no longer sends it; the app keeps «Открыть PDF» and «Картинку на доску» (owner 22.12.2026, 96 R29).
   */
  homeworkFile: FileRef | null;
};
/** `studentId` — the numbers of the pupil whose sheet is open come first. */
export type WhiteboardConditionGroup = { studentId: string; studentName: string; items: WhiteboardConditionItem[] };

/** `GET /board/{lessonId}` — the page model. Resolves in every phase, like the site's page. */
export type BoardView = {
  serverNow: IsoDateTime;
  lessonId: string;
  /** The lesson's display title, rendered by the server in the session locale and the device zone (94 R1). */
  title: string;
  /** DEVELOPER and the primary / co-teachers → "leader"; a participant → "student". */
  role: WhiteboardRole;
  phase: WhiteboardPhase;
  /** null only when `phase === "unscheduled"`. */
  opensAt: IsoDateTime | null;
  closesAt: IsoDateTime | null;
  /**
   * Only when `phase === "open"` (the board row is created on this first read; a latecomer gets his sheet before it). `state.owners` carries SHORT names
   * only («Полина З.»); `[]` — no named sheets. Items without the removed ones, `createdAt` asc, then id.
   */
  snapshot: { state: WhiteboardState; items: WhiteboardItem[] } | null;
  /** Only for a leader and only when open; [] when the lesson has no numbers; null for a student. Groups by student name asc. */
  conditions: WhiteboardConditionGroup[] | null;
  /** A student: when solutions can be handed in from the board, with the AI and without it; null — not a student, or the lesson takes none. */
  submitWindow: { opensAt: IsoDateTime; closesAt: IsoDateTime } | null;
  /** Of lessons; "off" for staff and while there is no `submitWindow`. Not read again under a drawing hand: the server decides at the hand-in (100 R31). */
  aiMode: AiMode;
};

/** The frame of «Сдать»: a sheet and the part of it in board units (sides ≥ 16; what lies beside the sheet is cut off, `parseBoardRegion`). */
export type BoardRegionInput = {
  page: number;
  box: WhiteboardBox;
  /** `LessonAssignmentItem` id: the number picked by hand after `needsChoice`. */
  itemId?: string;
};
/** `POST /board/{lessonId}/submissions` result. */
export type SubmitBoardRegionResult =
  | {
      status: "submitted";
      /** `submission.checkSkipped` is the site's `checked: false`: no AI check, the teacher will look at it. */
      submission: LessonSubmissionDto;
      number: string;
      /** The number was found by the server (no `itemId` was sent). */
      identified: boolean;
    }
  /** Not sure which number it is: the ones that can be handed in now, main part first. Nothing was stored. */
  | { status: "needsChoice"; items: { id: string; number: string; isExtra: boolean }[] };

/** `POST /board/{lessonId}/pages` result: the number the server gave, and the owners with it (the event of the board may come later). */
export type AddBoardPageResult = { page: number; owners: SheetOwners };

/** `POST /board/{lessonId}` result. */
export type ApplyBoardOpsResult = {
  /** Ops that were not applied (no right, another pupil's sheet, gone, an id already used by someone else …): the screen resyncs when > 0. */
  skipped: number;
  /** Ids of this request's creates that another author already owns: the screen re-creates them under new ids. */
  taken: string[];
};

/** A picked photo plus where it goes; the item id is made by the client (`newWhiteboardItemId`). */
export type BoardImageUpload = {
  clientId: string;
  id: string;
  page: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** image/jpeg after the board's own preparation (≤ 1600 px, quality 0.85, flattened on white); ≤ 4 MiB. */
  file: PhotoUpload;
};

/** A board image readable by `<Image>`: a local file (native) or an object URL (web), never a server URL. */
export type BoardImageFile = { uri: string; mimeType: "image/png" | "image/jpeg" };

/** Options of `board.subscribe`. */
export type BoardSubscribeOptions = {
  /** Connection state, as for the shell stream; a refused handshake is reported here (retried after 5 s), never thrown. */
  onState?: (state: RealtimeConnectionState) => void;
};
