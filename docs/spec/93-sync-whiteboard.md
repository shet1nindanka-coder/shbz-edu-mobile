# 93 — Sync with the site: whiteboard (site changes 2026-12-08 … 2026-12-21)

> CORRECTION (94 R16): icon names are `select` (mouse-pointer-2) and `unlock` (lock-open), not `pointer` / `lockOpen`.
>
> CORRECTION (94 R31): the member that owns `getLiveLesson` is `src/mock/members/student-homework-lesson.ts`.

Baseline of the mobile specs: site commit **dbab757** (2026-12-08). Site now: **af41b25** (2026-12-21). This file
covers the one new feature of that window that the app does not have at all: **the lesson whiteboard («Доска
занятия»)**, a shared drawing sheet per lesson for the leaders and the participants, with live strokes, cursors,
a laser, «следить за…», pages, photos and number conditions. Everything here is new to the mobile app; deltas
are stated against the current `src/api/client.ts` (10 members, 119 methods), `src/navigation/routes.ts` and the
mock as they are today. Precedence as for every `93-*` file: it overrides `92-sync-contract.md`, `00`, `90-*`
and `91-*` on the points it names; the reconciled contract (`94`) wins over this file.

Markers: **[CODE]** — fact read from the site (paths relative to the site repo root, with the commit that
introduced or last changed it); **[DECISION]** — a choice, with who made it (the owner — dated where the site's
`CLAUDE.md` dates it — or *here*, i.e. by this sync, for the owner to review); **[MOBILE]** — exists only in the
app / the mock.

Owner decisions that frame this file:

- **[DECISION] owner 15.12.2026** (site `CLAUDE.md`, «Доска занятия», 5eaade0): a board per lesson, shared by the
  leaders and the participants; lives from 30 min before the start to 60 min after the end, then is deleted
  with everything on it; full screen at `/board/[lessonId]`, its own header «← К занятию».
- **[DECISION] owner 16.12.2026** (site `CLAUDE.md`, 7695dc6 / ccafc49): **synchronisation is the top priority**
  (others see a line while it is being written); islands «как в Unidraw»; **no «Формула» tool and no
  stickers**; cursors with names, a laser, «следить за» **any** participant; the condition of a number can be
  put on the board as a card or **as a page of the topic's PDF**.
- **[DECISION] owner** (this app): data stays mock; the design is «Стекло над листом»
  (`docs/design/glass-over-paper.md`); a phone stays upright, a tablet turns both ways
  (`src/services/orientation/use-orientation-policy.ts`); there are no groups.

Site sources read: `lib/whiteboard.ts`, `lib/whiteboard-select.ts`, `lib/whiteboard-pdf.ts`,
`lib/whiteboard-data.ts`, `lib/whiteboard-realtime.ts`, `lib/whiteboard-api.ts`, `app/api/lesson-boards/**`
(`route.ts`, `live/`, `presence/`, `images/`, `images/[itemId]/`, `events/`), `app/board/[lessonId]/page.tsx`,
`components/lesson-whiteboard.tsx`, `components/use-whiteboard-presence.ts`,
`components/whiteboard-rich-text.tsx`, `components/whiteboard-pdf-page-picker.tsx`,
`components/teacher-lesson-board.tsx`, `app/(dashboard)/student/lesson/page.tsx`, `components/icon.tsx`,
`app/globals.css` (`.wb-*`), `lib/i18n/dictionaries/whiteboard.ts`, `lib/i18n/dictionaries/api-common.ts`,
`prisma/schema.prisma` + migration `20261215120000_lesson_whiteboard`, `lib/rate-limit*.ts`, `CLAUDE.md`
(«Доска занятия»), tests `tests/whiteboard.test.ts`, `tests/whiteboard-select.test.ts`,
`tests/whiteboard-pdf.test.ts`; commits 5eaade0, db2d507, 6262eec, 5db1a28, d362e18, cd14338, 7695dc6,
7c3b449, a0312b7, b4f61cd, ccafc49, 75dbe8a, fdb1e70, de481c9, 384d27c, cc8cacb, 80b7db5.

Naming: in this file **«board» = the whiteboard**. The teacher's existing lesson page `planner.lessonBoard`
(«доска урока», `getLessonBoard`) keeps its name and meaning; the new things are named `board.*` /
`Whiteboard*` exactly as the site names them. **[DECISION] here.**

---

## 1. Removed

Nothing is removed from the app: the board did not exist in it. Things the site built and then dropped, which
must **not** appear in the app:

| # | What | Status on the site | Mobile |
|---|---|---|---|
| WB-R1 | «Формула» tool (a LaTeX item kind `FORMULA` with its own dialog) | added 6262eec (15.12), removed ccafc49 — **[DECISION] owner 16.12.2026**: «без формул»; formulas are written as `$…$` inside a text item | never build it; the item kinds are `STROKE`, `IMAGE`, `TEXT` only |
| WB-R2 | Stickers | never built — **[DECISION] owner 16.12.2026** | none |
| WB-R3 | «Следить за учителем» only | replaced by «следить за любым участником» in ccafc49 | build the general follow (§3.8.6) |
| WB-R4 | Group boards | there are no groups (removed on the site 27.11.2026) | a board belongs to one lesson (individual or open); its people are the lesson's leaders and participants |

No dictionary key that the app uses is removed by this area (`dict.whiteboard` is new; see §3.5).

---

## 2. Changed

**C1 — `studentWork.getLiveLesson` gains `openBoardLessonId`.** [CODE] `app/(dashboard)/student/lesson/page.tsx`
(de481c9) loads `getStudentOpenBoardLessonId(studentId, now)` (`lib/whiteboard-data.ts`) next to the lesson and
shows «Доска» in the no-lesson card when it is not null. The app needs the same value:

```ts
// src/api/types/student-homework-lesson.ts
export type GetLessonResponse = {
  // …existing fields unchanged…
  /**
   * The lesson (kind LESSON, the caller is a participant) whose board is open now (`whiteboardPhase === "open"`)
   * and whose start is nearest to `serverNow`; null when none. Computed whether or not `active` is set.
   */
  openBoardLessonId: string | null;
};
```

Mock rule: among the caller's participations, lessons with `startsAt` in `[now − 26 h, now + 31 min]`, keep those
whose `whiteboardPhase(lesson, now) === "open"`, pick the one with the smallest `|startsAt − now|`. Not shown
anywhere except the «Доска» button (C3). **Conflict to settle with `93-sync-student`** if it reshapes
`GetLessonResponse`.

**C2 — «Доска» on the teacher's lesson page (`planner.lessonBoard`).** [CODE] `components/teacher-lesson-board.tsx`
(5eaade0, de481c9): a link (icon `pen`, text `dict.whiteboard.open`) is the **first** of the lesson actions when
`lesson.startsAt && whiteboardPhase(lesson, now) === "open"`; `now` ticks every 30 s; primary button, but an
outline button once the lesson is FINISHED (the board stays 60 min after the end). Mobile:

- `LessonBoardModel` already has `serverNow`, `startsAt`, `durationMinutes`, `status` — **no API change**. The
  screen computes `whiteboardPhase({ startsAt, durationMinutes }, correctedNow(serverNow, receivedAt, Date.now()))`
  (`src/domain/server-clock.ts`) and re-evaluates every 30 s (a `useEffect` interval, cleared on blur).
- Placement **[DECISION] here**: a `Button` with icon `pen` and `dict.whiteboard.open` in the `DetailAppBar`
  **`aside`** — on a phone its own row under the title, on a tablet in the header row **before** «Завершить урок».
  Variant `primary` (the mint accent) while the lesson is not FINISHED, `outline` after (the site's `shbz-btn-outline`). It is not put into
  the «⋯» action sheet: the site makes it the first, prominent action. Press → `navigate("board.main", { lessonId })`.
- Developer: the same screen and button (a developer acts as a leader on every lesson, §3.6.1).
- **Conflict to settle with `93-sync-lessons`** (it owns `PlannerLessonBoardScreen` and may change its header).

**C3 — «Доска» on the student «Урок» tab (`student.lesson`).** [CODE] `app/(dashboard)/student/lesson/page.tsx`
(de481c9, 384d27c): with an active lesson — `BoardLink` in the page header's `aside` when
`whiteboardPhase(active, serverNow) === "open"`; without one — `BoardLink` for `openBoardLessonId` in the
no-lesson card. Mobile **[DECISION] here**: one place for both cases — the `ShellAppBar` **`aside`** of
`StudentLessonScreen` (both the active and the no-lesson variant):

```ts
const boardLessonId = active
  ? (whiteboardPhase(active, now) === "open" ? active.lessonId : null)
  : data.openBoardLessonId;
```

`now` = `correctedNow(serverNow, receivedAt, Date.now())`, re-evaluated every 30 s while focused. Button: icon
`pen`, `dict.whiteboard.open`, variant `primary` in the no-lesson variant (it is the screen's one action, as the site's `shbz-btn-primary`
`BoardLink`), `outline` next to an active lesson (the lesson work keeps the one accent — **[DECISION] here**,
design doc §1: one accent per screen).

**C4 — `apiCommon.lessonNotFound` wording.** [CODE] `lib/i18n/dictionaries/api-common.ts`: ru text is now
«Занятие не найдено.». Comes with the verbatim dictionary sync; no code change.

**C5 — deleting a lesson closes its board.** [CODE] `lib/whiteboard-data.ts` `forgetWhiteboardLesson` (80b7db5) is
called on lesson delete and publishes `closed`. Mobile: `ctx.cascade.deleteLesson` (`src/mock/context.ts`)
also deletes the `boards` / `boardItems` rows of the lesson and publishes `{ type: "closed" }` on its board
stream (§3.6.5).

**C6 — the ApiClient grows an 11th member** `board` with 7 methods (§3.2): `API_METHOD_TABLE` gains
`board: { getBoard, applyOps, sendLive, sendPresence, uploadImage, readImage, subscribe }`, `API_METHOD_COUNT`
+7 (the reconciler sums all areas), `ApiMember` gains `"board"`, `qk` keys `["board", method, …args]`.

**C7 — photo picking takes a size and a quality.** [MOBILE] `pickFromCamera` / `pickFromLibrary`
(`src/services/photos/photo-picker.ts`) re-encode to JPEG with `planPhotoResize(w, h)` (2560) and quality 0.88.
The board needs **1600** and **0.85** ([CODE] `lib/whiteboard.ts` `WHITEBOARD_IMAGE_MAX_SIDE`,
`components/lesson-whiteboard.tsx` `canvas.toBlob(…, "image/jpeg", 0.85)`, drawn on white). Extend `PickOptions`
(`src/services/photos/pick-result.ts`) with `maxSide?: number` and `jpegQuality?: number` (defaults unchanged)
and always flatten onto white when the board asks (`flattenOnWhite?: boolean`; a PNG with transparency would
otherwise turn black in JPEG). Shared change; other callers unaffected.

---

## 3. Added

### 3.1 Types — `src/api/types/board.ts` (new, re-exported from `src/api/types/index.ts`)

Names and shapes are the site's ([CODE] `lib/whiteboard.ts`, `lib/whiteboard-select.ts`,
`lib/whiteboard-realtime.ts`, 5eaade0 … 80b7db5). `src/domain/whiteboard*.ts` (§3.4) declares the same
structural types for its pure functions (the domain imports nothing from `src/api`); the API file re-exports
**the domain's** types so the two cannot drift:

```ts
// src/api/types/board.ts
import type { IsoDateTime } from "./primitives";
import type { FileRef, PhotoUpload, RealtimeConnectionState } from "./shared";
import type { WhiteboardItem, WhiteboardState, WhiteboardPhase, WhiteboardRole, WhiteboardLiveChunk } from "@/domain/whiteboard";
import type { PresenceUpdate as WhiteboardPresenceUpdate } from "@/domain/whiteboard-select";
export type {
  StrokeData, ImageData as WhiteboardImageData, TextData, WhiteboardItemData, WhiteboardItemKindName,
  WhiteboardItem, WhiteboardState, WhiteboardPhase, WhiteboardRole, WhiteboardOp, WhiteboardLiveChunk,
} from "@/domain/whiteboard";
export type { PresenceUpdate as WhiteboardPresenceUpdate, PresenceView, LaserSegment, ShapeKind } from "@/domain/whiteboard-select";
```

(`ImageData` is renamed on export because the DOM lib has a global `ImageData`.) The shapes, for reference:

```ts
type StrokeData = { tool: "pen" | "highlighter"; color: string; width: number; points: number[]; straight?: true; arrow?: true };
type ImageData  = { x: number; y: number; w: number; h: number };
type TextData   = { x: number; y: number; text: string; color: string; size: number; card?: boolean; w?: number };
type WhiteboardItemKindName = "STROKE" | "IMAGE" | "TEXT";
type WhiteboardItem = { id: string; page: number; kind: WhiteboardItemKindName; authorId: string | null; data: StrokeData | ImageData | TextData; createdAt: IsoDateTime };
type WhiteboardState = { pageCount: number; studentsLocked: boolean; teacherPage: number };
type WhiteboardPhase = "unscheduled" | "upcoming" | "open" | "closed";
type WhiteboardRole = "leader" | "student";
type WhiteboardOp =
  | { type: "create"; items: Array<{ id: string; page: number; kind: "STROKE" | "TEXT"; data: StrokeData | TextData }> }
  | { type: "update"; id: string; data: unknown }
  | { type: "remove"; ids: string[] }
  | { type: "restore"; ids: string[] }
  | { type: "state"; studentsLocked?: boolean; pageCount?: number; teacherPage?: number };
type WhiteboardLiveChunk = { strokeId: string; page: number; seq: number; tool: "pen" | "highlighter"; color: string; width: number; points: number[]; cancel?: boolean };
type PresenceView = { minX: number; minY: number; maxX: number; maxY: number };   // the visible world box
type LaserSegment = { s: number; p: number[] };                                   // s = touch number, p = x0,y0,x1,y1…
type PresenceUpdate = { page: number; x: number | null; y: number | null; laser: boolean; trail: LaserSegment[]; view: PresenceView | null };
```

API-only types (declared in `board.ts`):

```ts
/** A person on the board right now (one per open board screen; a user may be there from several devices). */
export type WhiteboardMember = { clientId: string; userId: string; name: string; role: WhiteboardRole };

/** [CODE] lib/whiteboard-realtime.ts — the events of one board's stream. */
export type WhiteboardEvent =
  | { type: "items"; clientId: string; actorId: string; items: WhiteboardItem[]; removed: string[] }
  | { type: "state"; clientId: string; actorId: string; state: WhiteboardState }
  | ({ type: "live"; clientId: string; authorId: string } & WhiteboardLiveChunk)
  | { type: "presence"; members: WhiteboardMember[] }
  | ({ type: "cursor"; clientId: string; userId: string } & WhiteboardPresenceUpdate)
  | { type: "closed" };

/** What `board.subscribe` delivers: the site's SSE frames, `connected` included (the screen resyncs on it). */
export type BoardStreamEvent = { type: "connected" } | WhiteboardEvent;

/** Number conditions for «Условие на доску» (leaders only; never answers). [CODE] getWhiteboardConditions */
export type WhiteboardConditionItem = {
  /** LessonItem id. */
  id: string;
  number: string;
  topicTitle: string;
  conditionLatex: string | null;
  /** The topic's homework file when it is a PDF / PNG / JPEG (docx cannot go on the board); else null. */
  homeworkFile: FileRef | null;
};
export type WhiteboardConditionGroup = { studentName: string; items: WhiteboardConditionItem[] };

/** `GET /board/{lessonId}` — the page model. Resolves in every phase, like the site's page. */
export type BoardView = {
  serverNow: IsoDateTime;
  lessonId: string;
  /** The lesson's display title, as every other lesson DTO carries it. */
  title: string;
  /** DEVELOPER and the primary / co-teachers → "leader"; a participant → "student". */
  role: WhiteboardRole;
  phase: WhiteboardPhase;
  /** null only when `phase === "unscheduled"`. */
  opensAt: IsoDateTime | null;
  closesAt: IsoDateTime | null;
  /** Only when `phase === "open"` (the board row is created on this first read). Items without deleted ones, createdAt asc, then id. */
  snapshot: { state: WhiteboardState; items: WhiteboardItem[] } | null;
  /** Only for a leader and only when open; [] when the lesson has no numbers; null for a student. Groups by student name asc. */
  conditions: WhiteboardConditionGroup[] | null;
};

export type ApplyBoardOpsResult = {
  /** Ops that were not applied (no right, gone, an id already used by someone else …): the screen resyncs when > 0. */
  skipped: number;
  /** Ids of this request's creates that another author already owns: the screen re-creates them under new ids. */
  taken: string[];
};

/** A picked photo plus where it goes; the id is made by the client (`newWhiteboardItemId`). */
export type BoardImageUpload = {
  clientId: string;
  id: string;
  page: number;
  x: number; y: number; w: number; h: number;
  file: PhotoUpload;           // image/jpeg after the board's own preparation (C7); ≤ 4 MiB
};

/** A board image readable by `<Image>`: a local file (native) or object URL (web), never a server URL. */
export type BoardImageFile = { uri: string; mimeType: "image/png" | "image/jpeg" };

export type BoardSubscribeOptions = {
  /** Connection state, as for the shell stream; a refused handshake is reported here, never thrown. */
  onState?: (state: RealtimeConnectionState) => void;
};
```

`title` **[DECISION] here**: the server-resolved title, the same field the other lesson DTOs carry. If
`93-sync-lessons` introduces the site's `lessonDisplayTitle` (viewer's language and zone, `lib/auto-title.ts`,
changed in this window), `BoardView` carries the same source fields as the other lesson DTOs and the screen
calls the same helper.

### 3.2 ApiClient — new member `board` (★, 7 methods) — `src/api/client.ts`

```ts
/** The lesson whiteboard (site `app/api/lesson-boards/**`, `app/board/[lessonId]`). */
export interface BoardApi {
  /**
   * ★ `GET /board/{lessonId}` · S T D · the board page: phase, window, role; snapshot (+ conditions for a leader)
   * only when open. Also the resync read (site `GET /api/lesson-boards/{id}`). Rate scope `api:whiteboard-read`
   * (120 / 60 s per user).
   * Errors: `404 lessonNotFound` (no such lesson, kind ≠ LESSON, or the caller neither leads it, nor is a
   * participant, nor is a DEVELOPER) · `429 rateLimited`.
   */
  getBoard(lessonId: string, opts?: Abortable): Promise<BoardView>;

  /**
   * ★ `POST /board/{lessonId}` · S T D · a batch of ops (1 … 200 ops; ≤ 30 000 points in creates + updates;
   * validated all-or-nothing by `parseWhiteboardOps(ops, WHITEBOARD_MAX_PAGES)`). Rate scope
   * `api:whiteboard-ops` (900 / min). Publishes `items` and/or `state` with the caller's `clientId`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `400 invalidData` (bad batch) · `403 boardLocked` (a student creates while locked) ·
   * `403 boardLeaderOnly` (a student sends a `state` op) · `413 boardTooMany` (item caps) · `429 rateLimited`.
   */
  applyOps(lessonId: string, input: { clientId: string; ops: WhiteboardOp[] }): Promise<ApplyBoardOpsResult>;

  /**
   * ★ `POST /board/{lessonId}/live` · S T D · a chunk of the line being written; stored nowhere, only broadcast as
   * `live`. Rate scope `api:whiteboard-live` (4000 / min). A `cancel` chunk is accepted even while locked.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `400 invalidData` (`parseLiveChunk` failed) · `403 boardLocked` (checked before the page) ·
   * `400 boardBadPage` (page ≥ pageCount) · `429 rateLimited`.
   */
  sendLive(lessonId: string, input: { clientId: string } & WhiteboardLiveChunk): Promise<void>;

  /**
   * ★ `POST /board/{lessonId}/presence` · S T D · the caller's pointer, laser trail and visible box; broadcast as
   * `cursor`. The `clientId` must be a member joined by this user's open `subscribe` (else `400 invalidData`).
   * Rate scope `api:whiteboard-presence` (3000 / min).
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `400 invalidData` · `429 rateLimited`.
   */
  sendPresence(lessonId: string, input: { clientId: string } & WhiteboardPresenceUpdate): Promise<void>;

  /**
   * ★ `POST /board/{lessonId}/images` (multipart) · S T D · puts a photo on the board; idempotent for a retry of
   * the same id by the same author. Bytes ≤ 4 MiB and sniffed (`sniffWhiteboardImage`); `w`/`h` 8 … 20 000;
   * page < pageCount. Rate scope `api:whiteboard-image` (40 / 10 min). Publishes `items`.
   * Errors: `404 lessonNotFound` · `409 boardNotOpenYet` · `409 boardUnscheduled` · `410 boardClosed` ·
   * `400 boardBadImage` (size / bytes / geometry) · `400 boardBadPage` · `403 boardLocked` · `413 boardTooMany`
   * · `409 boardIdTaken` (the id belongs to another author's item) · `429 rateLimited`.
   */
  uploadImage(lessonId: string, input: BoardImageUpload, opts?: UploadCallOptions): Promise<{ item: WhiteboardItem }>;

  /**
   * ★ `GET /board/{lessonId}/images/{itemId}` · S T D · the image bytes as a local file (cached per item for the
   * session: images never change). Rate scope `api:whiteboard-image-read` (600 / min). Works in any phase the
   * caller can see the snapshot in (open).
   * Errors: `404 lessonNotFound` · `409/410` phase codes · `404 boardImageNotFound` (no IMAGE item with that id
   * in this lesson; a removed one is still served, for undo) · `429 rateLimited` · `network`.
   */
  readImage(lessonId: string, itemId: string, opts?: Abortable): Promise<BoardImageFile>;

  /**
   * ★ `GET /board/{lessonId}/events?clientId=` (Server-Sent Events) · S T D · returns the unsubscribe function;
   * synchronous, never throws. Joins the presence list as `clientId` (a `clientId` already joined by another
   * user is refused). First frame `{ type: "connected" }` (the screen resyncs on every one), then
   * `WhiteboardEvent`s. A refused handshake (`429 tooManyConnections` — more than 4 board streams of one user;
   * `429 rateLimited`, scope `api:whiteboard-connect`, 40 / 60 s; `503 serviceUnavailable`) is reported through `onState`
   * and retried after 5 s (the site's flat retry). A phase denial or a lost access at the handshake or at the
   * minutely re-check delivers `{ type: "closed" }` and ends the stream (no retry). Past `closesAt` the stream
   * delivers `closed` and ends. `401 sessionExpired` follows the sign-out rule. Unsubscribing leaves the
   * presence list (a `presence` event to the others).
   */
  subscribe(lessonId: string, clientId: string, listener: (event: BoardStreamEvent) => void, options?: BoardSubscribeOptions): () => void;
}

// ApiClient:
/** 93 — lesson whiteboard (7). */
board: BoardApi;
```

`clientId` must match `^[A-Za-z0-9_-]{4,40}$` ([CODE] `lib/whiteboard-api.ts` `parseClientId`); the screen makes
one per mount: `"c" + newWhiteboardItemId()` ([CODE] `components/lesson-whiteboard.tsx`).

Echo rule (screen): an `items` / `state` / `live` / `cursor` event is the caller's own echo when
`event.clientId === myClientId && (event.actorId ?? event.authorId ?? event.userId) === me.id` — both must match
([CODE] comment in `lib/whiteboard-realtime.ts`: a foreign clientId can be forged).

No `HttpApiClient` work: the mapping to `/api/lesson-boards/**` is 1:1 (method → route above) when it is written.

### 3.3 Error codes

Added to `EndpointErrorCode` (`src/api/types/shared.ts`). Board codes are prefixed **[DECISION] here**: the site
answers with plain HTTP statuses and dict texts, and `closed` / `locked` / `forbidden` would collide with
meanings elsewhere in the app.

| Code | HTTP | Method(s) | `message` (dict leaf) |
|---|---|---|---|
| `boardNotOpenYet` | 409 | applyOps, sendLive, sendPresence, uploadImage, readImage | `apiCommon.whiteboard.notOpenYet` |
| `boardUnscheduled` | 409 | same | `apiCommon.whiteboard.unscheduled` |
| `boardClosed` | 410 | same | `apiCommon.whiteboard.closed` |
| `boardLocked` | 403 | applyOps (student create / update / remove), sendLive, uploadImage | `apiCommon.whiteboard.locked` |
| `boardLeaderOnly` | 403 | applyOps (`state` op from a student) | `apiCommon.whiteboard.forbidden` |
| `boardTooMany` | 413 | applyOps, uploadImage | `apiCommon.whiteboard.tooMany` |
| `boardBadImage` | 400 | uploadImage | `apiCommon.whiteboard.badImage` |
| `boardBadPage` | 400 | sendLive, uploadImage | `apiCommon.whiteboard.badPage` |
| `boardIdTaken` | 409 | uploadImage | `apiCommon.invalidData` |
| `boardImageNotFound` | 404 | readImage — **add to `NOT_FOUND_ERROR_CODES`** | `apiCommon.apiNotFound` |

Existing codes reused: `lessonNotFound` 404 (`apiCommon.lessonNotFound`), `invalidData` 400
(`apiCommon.invalidData`), `rateLimited` 429, `tooManyConnections` 429 (handshake only, via `onState`),
`serviceUnavailable` 503, `network` 0, `sessionExpired` 401.

[CODE] the site's 413 `invalidData` for an oversized request body (`lib/whiteboard-api.ts` `bodyTooLarge`) has no
mock counterpart (the mock counts items and points, not bytes, except the 4 MiB image) — the future
`HttpApiClient` maps it to `invalidData`.

Screen handling ([CODE] `components/lesson-whiteboard.tsx` ops queue): `boardClosed` → closed state;
`sessionExpired` → central sign-out; `rateLimited` / `serviceUnavailable` / `network` → keep the queue, retry
after 2 s, connection shows «Нет связи»; anything else → toast `dict.whiteboard.errors.saveFailed {error}`
(`{error}` = `message`) and a resync. **These are retries of an idempotent outbox, not auto-retried mutations
in the TanStack sense** — `applyOps` goes through the board's own queue, never `useMutation` retry.
**[DECISION] here** (CLAUDE.md «never auto-retry a mutation» is about user-visible actions; the site retries the
board queue itself).

### 3.4 Domain ports (pure, 1:1, no React / RN)

| Site file | Mobile file | Notes |
|---|---|---|
| `lib/whiteboard.ts` | `src/domain/whiteboard.ts` | every export, same names and signatures |
| `lib/whiteboard-select.ts` | `src/domain/whiteboard-select.ts` | every export |
| `components/whiteboard-rich-text.tsx` (the split only) | `src/domain/whiteboard-text.ts` | [MOBILE] the pure part of a site component |

`src/domain/whiteboard.ts` (types as in §3.1; `LessonTiming = { startsAt: Date | string | null; durationMinutes: number }`):

```ts
export const WHITEBOARD_OPEN_BEFORE_MS = 30 * 60_000;
export const WHITEBOARD_KEEP_AFTER_MS = 60 * 60_000;
export const WHITEBOARD_MAX_PAGES = 30;
export const WHITEBOARD_MAX_ITEMS = 8000;
export const WHITEBOARD_MAX_ITEMS_PER_STUDENT = 3000;
export const WHITEBOARD_MAX_POINTS_PER_REQUEST = 30_000;
export const WHITEBOARD_MAX_IMAGES = 60;
export const WHITEBOARD_LEADER_RESERVE = 1000;
export const WHITEBOARD_LEADER_IMAGE_RESERVE = 15;
export const WHITEBOARD_MAX_IMAGES_PER_STUDENT = 15;
export const WHITEBOARD_MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const WHITEBOARD_IMAGE_MAX_SIDE = 1600;
export const WHITEBOARD_MAX_STROKE_POINTS = 3000;
export const WHITEBOARD_MAX_TEXT_LENGTH = 3000;
export const WHITEBOARD_MAX_OPS = 200;
export const WHITEBOARD_COORD_LIMIT = 1_000_000;
export const WHITEBOARD_PEN_COLORS: readonly ["#1f2328", "#1e66f5", "#e03131", "#2f9e44", "#f08c00", "#7048e8"];
export const WHITEBOARD_HIGHLIGHTER_COLORS: readonly ["#ffd43b", "#8ce99a", "#faa2c1", "#74c0fc"];
export const WHITEBOARD_PEN_WIDTHS: readonly [2, 4, 8];
export const WHITEBOARD_HIGHLIGHTER_WIDTHS: readonly [14, 24, 36];
export const WHITEBOARD_TEXT_SIZES: readonly [16, 22, 32, 48];
export const WHITEBOARD_HIGHLIGHTER_OPACITY = 0.38;
export const WHITEBOARD_LIVE_MAX_POINTS = 1000;
export const WHITEBOARD_LIVE_GAP_MS = 150;
export const WHITEBOARD_MIN_SCALE = 0.2;
export const WHITEBOARD_MAX_SCALE = 6;

export function whiteboardWindow(lesson: LessonTiming): WhiteboardWindow | null;          // { opensAt: Date; closesAt: Date }
export function whiteboardPhase(lesson: LessonTiming, now?: number): WhiteboardPhase;
export function canDrawOnWhiteboard(role: WhiteboardRole, state: Pick<WhiteboardState, "studentsLocked">): boolean;
export function canEditWhiteboardItem(role: WhiteboardRole, userId: string, item: { authorId: string | null }, state: Pick<WhiteboardState, "studentsLocked">): boolean;
export function isWhiteboardItemId(value: unknown): value is string;                      // ^[A-Za-z0-9_-]{8,40}$
export function parseStrokeData(raw: unknown): StrokeData | null;
export function parseImageData(raw: unknown): ImageData | null;
export function parseTextData(raw: unknown): TextData | null;
export function parseItemData(kind: WhiteboardItemKindName, raw: unknown): WhiteboardItemData | null;
export function parsePage(value: unknown, pageCount: number): number | null;
export function parseWhiteboardOps(raw: unknown, pageCount: number): WhiteboardOp[] | null;
export function parseLiveChunk(raw: unknown): WhiteboardLiveChunk | null;
export type LiveOrderState = { nextSeq: number; pending: Map<number, number[]> };
export function acceptLiveChunk(state: LiveOrderState, seq: number, points: readonly number[]): number[];
export function flushLiveGap(state: LiveOrderState): number[];
export function liveRevealPoints(backlogPoints: number): number;
export function thinStrokePoints(points: readonly number[], minDistance: number): number[];
export function strokePath(points: readonly number[]): string;
export type Box = { minX: number; minY: number; maxX: number; maxY: number };
export function strokeBounds(points: readonly number[]): Box;
export function strokeHit(stroke: Pick<StrokeData, "points" | "width">, x: number, y: number, radius: number): boolean;
export type WhiteboardView = { x: number; y: number; scale: number };                     // screen = world × scale + (x, y)
export function clampScale(scale: number): number;
export function screenToWorld(view: WhiteboardView, sx: number, sy: number): { x: number; y: number };
export function zoomAt(view: WhiteboardView, sx: number, sy: number, nextScale: number): WhiteboardView;
export function fitView(box: Box, width: number, height: number, padding?: number, maxScale?: number): WhiteboardView;
export function itemBounds(item: Pick<WhiteboardItem, "kind" | "data">): Box;
export function unionBounds(boxes: readonly Box[]): Box | null;
export function fitImageSize(width: number, height: number, maxWidth: number, maxHeight: number): { w: number; h: number };
export function touchDraws(penSeen: boolean): boolean;
export function sniffWhiteboardImage(bytes: Uint8Array): "image/png" | "image/jpeg" | null;
export function newWhiteboardItemId(random?: () => number): string;
```

`src/domain/whiteboard-select.ts`:

```ts
export type ShapeKind = "rect" | "ellipse" | "diamond" | "triangle" | "line" | "arrow";
export const SHAPE_KINDS: readonly ShapeKind[];
export function shapePoints(kind: ShapeKind, x0: number, y0: number, x1: number, y1: number, constrain?: boolean): number[];
export function straightPath(points: readonly number[], arrow?: boolean, width?: number): string;
export function normalizeBox(x0: number, y0: number, x1: number, y1: number): Box;
export function boxesIntersect(a: Box, b: Box): boolean;
export function itemsInMarquee(items: readonly WhiteboardItem[], box: Box, boundsOf: (item: WhiteboardItem) => Box): string[];
export function translateItemData(item: Pick<WhiteboardItem, "kind" | "data">, dx: number, dy: number): WhiteboardItemData;
export const MIN_GROUP_SCALE = 0.05;
export const MAX_GROUP_SCALE = 20;
export function scaleItemData(item: Pick<WhiteboardItem, "kind" | "data">, ax: number, ay: number, factor: number): WhiteboardItemData;
export function recolorItemData(item: Pick<WhiteboardItem, "kind" | "data">, color: string): WhiteboardItemData | null;
export function topStrokeAt(strokes: readonly WhiteboardItem[], x: number, y: number, radius: number, hit: (stroke: StrokeData, x: number, y: number, radius: number) => boolean): WhiteboardItem | null;
export function strokeBoxWithWidth(stroke: StrokeData): Box;
export const PRESENCE_COLORS: readonly ["#e03131", "#1e66f5", "#2f9e44", "#f08c00", "#7048e8", "#0c8599", "#c2255c", "#5c940d"];
export function presenceColor(userId: string): string;
export function presenceLabel(name: string): string;      // «Анна П.»
export function presenceInitials(name: string): string;
export type PresenceView; export type PresenceUpdate; export type LaserSegment; export type LaserPoint = { x: number; y: number; brk?: boolean };
export const PRESENCE_MAX_TRAIL_POINTS = 100;
export function parsePresenceUpdate(raw: unknown, maxPages: number): PresenceUpdate | null;
export function laserTrailPath(points: readonly LaserPoint[]): string;
```

(Read the site file for `topStrokeAt`'s exact return type when porting; port bodies verbatim, only imports differ,
header comment «Ported 1:1 from the site (lib/whiteboard*.ts) — re-port instead of hand-editing» as in
`src/domain/auto-title.ts`.)

`src/domain/whiteboard-text.ts` [MOBILE] — the segmentation of `components/whiteboard-rich-text.tsx` (5eaade0,
ccafc49), so that a board text renders like on the site (line breaks kept, `$$…$$` block, `$…$` inline on one
line; a formula KaTeX cannot parse is shown as its source in the danger colour):

```ts
export type BoardTextSegment =
  | { kind: "text"; text: string }            // shown with white-space: pre-wrap
  | { kind: "inline"; latex: string }          // from /(\$[^$\n]+\$)/g, dollars stripped
  | { kind: "block"; latex: string };          // from /(\$\$[\s\S]+?\$\$)/g, applied first
export function splitBoardText(text: string): BoardTextSegment[];
export function boardTextHasMath(text: string): boolean;
```

**Not ported:** `lib/whiteboard-pdf.ts` `pageWithNumber` — only useful with a PDF text layer (§4); port it with
`tests/whiteboard-pdf.test.ts` together with «Страница из PDF» if that is ever built.

Server-only helpers (`lib/whiteboard-data.ts`, `lib/whiteboard-realtime.ts`, `lib/whiteboard-api.ts`) become
mock rules (§3.6), not domain files.

### 3.5 Texts

Site dictionaries (synced verbatim by `npm run sync:i18n -- /home/user/web_shetya`; never hand-edited):

- **new** `dict.whiteboard` ([CODE] `lib/i18n/dictionaries/whiteboard.ts`, registered as `whiteboard` in
  `ru.ts` / `en.ts`): `open`, `kicker`, `back`, `upcomingTitle`, `upcoming {time}`, `closedTitle`, `closed`,
  `unscheduledTitle`, `unscheduled`, `keptUntil {time}`, `status.{live,connecting,offline}`,
  `banners.{locked,closedNow,offline}`, `tools.{select,pen,highlighter,eraser,hand,text,image,condition,laser,shapes}`,
  `shapes.{rect,ellipse,diamond,triangle,line,arrow}`, `selected {n}`, `duplicate`,
  `follow.{on,off,hint,user {name},self {name},watching {name},stop}`, `menu`, `online {names}`,
  `help.{title,close,keys.*}`, `actions.{undo,redo,fit,zoomIn,zoomOut,grid,page,pageLabel,prevPage,nextPage,addPage,pagesLimit,studentsDraw,studentsWatch,lockStudents,allowStudents,clearPage,clearTitle,clearDescription,clearConfirm}`,
  `colorNames.*`, `color {name}`, `width {n}`, `selection.{edit,smaller,bigger,delete,text,image,hint}`,
  `textDialog.{titleText,titleEdit,placeholder,preview,size,color,cancel,done}`,
  `conditions.{title,empty,noCondition,noSource,put,putText,fromPdf,pdfTitle,pdfTitleNumber,pdfLoading,pdfFound,pdfNotFound,pdfPage,pdfInsert,pdfFailed,close}`,
  `errors.{imageUnreadable,imageFailed {error},saveFailed {error},generic}`.
- **new** `dict.apiCommon.whiteboard.{notOpenYet,closed,unscheduled,locked,forbidden,tooMany,badImage,badPage}`,
  `dict.apiCommon.apiNotFound`; **changed** `dict.apiCommon.lessonNotFound` (C4).
- `dict.lessonTitle` (for the title) if `93-sync-lessons` brings `lessonDisplayTitle`.

Not used on a phone or tablet: `help.*` (keyboard and mouse only, §4), `conditions.pdf*` except `fromPdf`
(§3.8.9), `follow.hint` goes into a `<Hint>` only.

Mobile-only strings — **new area file `src/i18n/mobile/board.ts`** (ru + en, same keys; register `board` in
`src/i18n/mobile/index.ts`):

| Key | ru | en | Where |
|---|---|---|---|
| `board.a11y.canvas` | «Лист доски» | "Board sheet" | `accessibilityLabel` of the drawing surface |
| `board.a11y.page {n} {total}` | «Страница {n} из {total}» | "Page {n} of {total}" | page counter label |
| `board.a11y.member {name}` | «{name} на доске» | "{name} is on the board" | avatar rows in the menu |
| `board.photo.camera` | «Снять» | "Take photo" | photo source sheet |
| `board.photo.library` | «Из галереи» | "From gallery" | photo source sheet |
| `board.conditions.openPdf` | «Открыть PDF» | "Open PDF" | condition row action for a PDF file (§3.8.9) |
| `board.conditions.putImage` | «Картинку на доску» | "Image to the board" | condition row action for a PNG / JPEG file |
| `board.demo.script` | «Участник на доске» | "Participant on the board" | Demo data switch (§3.6.7) |

Reuse `m.common.photos.*` for permission rationales (camera / library denied).

### 3.6 Mock rules

New files: `src/mock/members/board.ts` (`createBoard(ctx)`), `src/mock/rules/board.ts` (access, ops, images,
prune, the per-lesson stream), `src/mock/rules/board-script.ts` (the scripted participant). `MockContext` gains
`board: MockBoards` (below).

#### 3.6.1 Access ([CODE] `lib/whiteboard-data.ts` `getWhiteboardAccess`, de481c9)

- Lesson must exist and be `kind === "LESSON"`; else `404 lessonNotFound`.
- DEVELOPER → role `leader` on every lesson. TEACHER → `leader` when `lessonLedBy(lesson, user.id)`
  (`src/domain/lesson-leaders.ts`); otherwise 404. STUDENT → `student` when a `participants` row exists for him;
  otherwise 404. (A PENDING join request is not participation.)
- Phase = `whiteboardPhase(lesson, ctx.now())`; every method but `getBoard` and `subscribe` rejects outside
  `open` with `boardNotOpenYet` / `boardUnscheduled` / `boardClosed` ([CODE] `lib/whiteboard-api.ts`
  `whiteboardPhaseDenial`). The site's 30 s access cache is not reproduced (the mock is in-process).
- Every board call first runs the **lazy prune** (3.6.4) and `ctx.guard` / `ctx.limits.enforce(scope)` with the
  scopes `api:whiteboard-{read,ops,live,presence,image,image-read,connect}` and the site's limits:
  read 120 / 60 s, ops 900 / 60 s, live 4000 / 60 s, presence 3000 / 60 s, image 40 / 10 min,
  image-read 600 / 60 s, connect 40 / 60 s (memory scopes on the site). Add them to
  `RATE_LIMITS` (`src/api/types/limits.ts`).

#### 3.6.2 Ops ([CODE] `lib/whiteboard-data.ts` `applyWhiteboardOps`, 5eaade0 … 80b7db5)

- `parseWhiteboardOps(ops, WHITEBOARD_MAX_PAGES)` null → `400 invalidData`. The `clientId` is not validated on
  writes ([CODE] the routes pass `parseClientId(body.clientId)`, null when malformed, into the event); the mock
  puts `""` into the event for a malformed one.
- A student sending any `state` op → `403 boardLeaderOnly` (whole batch refused).
- Creates (when the batch has any): a student while `studentsLocked` → `403 boardLocked`. Caps — the site counts
  **all rows of the board, soft-deleted included**: total + new > `WHITEBOARD_MAX_ITEMS` for a leader, >
  `WHITEBOARD_MAX_ITEMS − WHITEBOARD_LEADER_RESERVE` for a student, or the student's own rows + new >
  `WHITEBOARD_MAX_ITEMS_PER_STUDENT` → `413 boardTooMany`. Per item: a page ≥ stored `pageCount` → skipped; a
  duplicate id inside the batch → skipped (the first wins); an id that already exists → skipped (counts in
  `skipped`, so the client resyncs) and, when the existing row is in another lesson or by another author, also
  into `taken`. Only rows actually written by this call are published.
- Update: the row must exist, not deleted, `canEditWhiteboardItem(role, userId, row, state)`, and
  `parseItemData(row.kind, data)` must pass; else skipped. Remove / restore: per id, the same right; else skipped.
  (A student's update / remove while locked is skipped, not refused: the site checks `locked` for creates only.)
- `state` (leader): `pageCount` only grows (`max(stored, given)`, capped 30); `teacherPage` clamped to
  `[0, pageCount − 1]`; `studentsLocked` as given.
- Result `{ skipped, taken }`. Publish one `items` event `{ clientId, actorId: user.id, items: <created + updated +
  restored rows>, removed: <removed ids> }` when anything changed, and one `state` event when the state changed.
- Rows: `createdAt = ctx.now()` ISO; `authorId = user.id`.

#### 3.6.3 Live, presence, images

- `sendLive` (site order): `parseLiveChunk` null → `400 invalidData`; locked student and not `cancel` →
  `403 boardLocked`; `page ≥ pageCount` → `400 boardBadPage`; publish `{ type: "live", clientId, authorId: user.id, …chunk }`; resolve.
- `sendPresence`: the clientId must be a joined member of this lesson **with the same userId**, else
  `400 invalidData`; `parsePresenceUpdate(raw, WHITEBOARD_MAX_PAGES)` null → `400 invalidData`; publish
  `{ type: "cursor", clientId, userId, …update }`.
- `uploadImage`: validate `parseImageData({x,y,w,h})` and `isWhiteboardItemId(id)` → `400 boardBadImage` /
  `400 invalidData`; `file.size` 1 … `WHITEBOARD_MAX_IMAGE_BYTES` → else `400 boardBadImage`; bytes through
  `ctx.files.readUploadBytes(file.uri)` and `sniffWhiteboardImage` (null bytes = unknown → skip the sniff, as
  the files layer does; a non-PNG/JPEG → `400 boardBadImage`); page → `400 boardBadPage`; locked student →
  `403 boardLocked`; caps, in the site's order after locked and page (rows counted with soft-deleted ones:
  total ≥ `WHITEBOARD_MAX_ITEMS` (leader) / ≥ `WHITEBOARD_MAX_ITEMS − WHITEBOARD_LEADER_RESERVE` (student), images ≥
  `WHITEBOARD_MAX_IMAGES` (leader) / ≥ `WHITEBOARD_MAX_IMAGES − WHITEBOARD_LEADER_IMAGE_RESERVE` (student), own
  images ≥ `WHITEBOARD_MAX_IMAGES_PER_STUDENT` (student)) → `413 boardTooMany`; then an existing id: same lesson,
  same author, kind IMAGE → resolve with that row **without** publishing again (a retry), anything else →
  `409 boardIdTaken`. Store `{ localUri: file.uri, imageMime }`; report `onProgress` 0 → 100 over the simulated
  latency; publish `items`.
- `readImage`: a row of kind IMAGE in this lesson — **soft-deleted ones included** ([CODE] `readWhiteboardImage`
  has no `deletedAt` filter: undo / restore must show the image again) — else `404 boardImageNotFound`; resolve a fixture
  `sample` through the same asset materialisation the files layer uses for samples, a `localUri` as is; never a
  URL of a server.

#### 3.6.4 Lifecycle ([CODE] `ensureBoard`, `pruneExpiredWhiteboards`, `forgetWhiteboardLesson`)

- `getBoard` in phase `open` upserts the `boards` row (`pageCount 1, studentsLocked false, teacherPage 0`).
- **Prune**: any board whose lesson is gone, has no `startsAt`, or whose phase is not `open` (ended + 60 min,
  or rescheduled further than 30 min ahead) is deleted with its items. Lazily on every board call, plus a
  `ctx.jobs` sweep every 10 min of mock time (the site's interval), and once on app start after the fixtures
  are loaded.
- `ctx.cascade.deleteLesson` (C5) → `ctx.board.forget(lessonId)`: delete rows, publish `closed`, end streams.
- Rows are in the persisted store like every table, but they never outlive the window (prune).

#### 3.6.5 The stream ([CODE] `lib/whiteboard-realtime.ts`, `app/api/lesson-boards/[lessonId]/events/route.ts`)

`MockBoards` (in `src/mock/rules/board.ts`, exposed as `ctx.board`):

```ts
export interface MockBoards {
  /** subscribe() of the member; per lesson: listeners, members (presence), connection counts per user. */
  subscribe(user: MockUser, lessonId: string, clientId: string, listener: (event: BoardStreamEvent) => void, onState?: (s: RealtimeConnectionState) => void): () => void;
  publish(lessonId: string, event: WhiteboardEvent): void;
  members(lessonId: string): WhiteboardMember[];
  forget(lessonId: string): void;
}
```

- Same contract as the shell emitter (`src/mock/rules/realtime.ts`): `subscribe` is synchronous and never throws;
  delivery happens in a later microtask; `onState` gets `connecting` → `open` (with `connectedAt`).
- Handshake: access + phase (3.6.1); a denial → deliver `{ type: "closed" }`, `onState({ status: "closed" })`,
  done. More than `WHITEBOARD_MAX_CONNECTIONS_PER_USER = 4` ([CODE] `lib/whiteboard-realtime.ts`; a constant of
  `src/mock/rules/board.ts`) streams of this user → `onState({ status:
  "refused", code: "tooManyConnections", retryAt: now + 5 s })` and retry after 5 s of mock time. A `clientId`
  already joined by **another** user → `onState({ status: "refused", code: "serviceUnavailable", … })` without a
  retry — **[DECISION] here** (the site refuses the join; the screen makes a new clientId on every mount, so a
  collision is a bug, not a state).
- On open: deliver `{ type: "connected" }`, then add the member and publish `presence` (to everyone, the joiner
  included). On unsubscribe: remove the member, publish `presence`.
- Every minute of mock time and at `closesAt`: re-check access and phase; a loss → `closed` and end
  ([CODE] events route: access re-checked every minute, `closed` sent past `closesAt`).
- The site's 20 s ping and the 2000-message queue cap have no mock counterpart (§4).

#### 3.6.6 The scripted participant — `src/mock/rules/board-script.ts` [MOBILE]

The owner's rule for this sync: **realtime is simulated by a scripted fake participant on the mock clock**, so
that a single device shows everything the site shows between two browsers.

- **Who.** When a real viewer's stream opens, the script joins **one** other person of that lesson (clientId
  `fake_<userId>`, which passes `parseClientId`): for a student viewer — the lesson's primary teacher, else its
  first co-teacher, else (an open lesson without leaders) another participant; for a leader or developer viewer
  — the first participant by name. Never the viewer himself. It is listed in `presence` like a real member and
  leaves when the last real stream of that lesson closes.
- **Timeline** on `ctx.clock.setTimeout` (deterministic: a PRNG seeded by `lessonId`; scenes separated by 4–8 s):
  1. *Cursor walk* — `cursor` events every 50 ms along a smooth path on `state.teacherPage` (a leader fake) or
     on the page it is on; a leader fake also sends `view` every 200 ms and pans it slowly, so «следить» visibly
     moves the viewer's sheet.
  2. *Live stroke* — picks one of ~6 canned pen strokes (a short formula-like scribble, an underline, an arrow),
     sends `live` chunks every 30 ms with `seq` 0…n (≤ 20 points each), occasionally **out of order by one**
     (to exercise `acceptLiveChunk`), then writes the finished stroke through the same code path as
     `applyOps` (`create`, same `strokeId`), so the viewer sees the live line replaced by the stored one.
  3. *Laser* — 1–2 s of `cursor` with `laser: true` and a `trail` of touches.
  4. *Text* (leader fake, once per board) — a `TEXT` item `«$\log_2 8 = 3$»`.
  5. *Erase* — removes its own oldest scripted stroke when it has more than 4 (a `remove` op).
- **Rules it obeys** — it goes through the same functions as a real caller (access, caps, `canDrawOnWhiteboard`):
  a student fake does not draw while `studentsLocked` (it keeps moving its cursor); it stops drawing after 40
  items of its own on the board; it never changes `state`; it switches to the leader's page when `state.teacherPage`
  changes (a student fake follows like a real student).
- **Switch** — `MockControls.boardScript: boolean` (`src/mock/controls.ts`, default `true`, persisted like the
  other controls) and a row on the Demo data screen (`m.board.demo.script`). Member tests run with it off unless
  they test it (manual clock).

#### 3.6.7 Store tables (`src/mock/store/schema.ts`, `TABLE_SCHEMAS`)

```ts
boards:     { lessonId: string /* pk, unique */; pageCount: number; studentsLocked: boolean; teacherPage: number }
boardItems: { id: string /* pk */; lessonId: string /* index */; page: number; kind: WhiteboardItemKindName;
              authorId: string | null; data: WhiteboardItemData; createdAt: IsoDateTime; deletedAt: IsoDateTime | null;
              /* IMAGE only, mock storage: */ sample: string | null; localUri: string | null; imageMime: "image/png" | "image/jpeg" | null }
```

`authorId` becomes null when the author is deleted (`cascade.deleteStudent` / account delete) — the site's
`onDelete: SetNull`.

### 3.7 Fixtures — bump `FIXTURES_REVISION` 6 → 7 (`src/mock/fixtures/index.ts`)

New `src/mock/fixtures/boards.ts`, built after lessons; ids `wb_*` (≥ 8 chars, `isWhiteboardItemId`):

- **`les_live`** (running, `rel(−25 min)`, 90 min; leaders Анна + Игорь; participants Артём, Полина, Кирилл):
  board `pageCount 2, studentsLocked false, teacherPage 0`. Page 0: three pen strokes by Анна (a short
  derivation, an underline, an arrow — `straight + arrow`), one highlighter stroke by Анна, one `rect` shape by
  Анна; a **condition card** (`card: true, w: 560, size 16, color "#1f2328"`, text `«№ <number>\n\n<conditionLatex>»`
  of the first item of the first participant by name — `format(dict.common.numberSign, { n })` in Russian, as the
  site builds it at insert time); a text with math by Анна (`«$\log_3 x = 2 \Rightarrow x = 9$»`); one pen stroke by
  **Артём** (so a student can select only his own); one IMAGE by Анна from sample `photo-3.jpg` with the sample's
  aspect ratio fitted by `fitImageSize(…, 640, 480)`. Page 1: two strokes by Игорь. `createdAt` spread over
  `rel(−20 min … −2 min)`.
- **`les_dasha_soon`** (+10 min): no board row (created on first open — the window is already open).
- **`les_ilya_tomorrow`** → phase `upcoming`; **`les_unscheduled`** → `unscheduled`; **`les_g_unfinalized`**
  (yesterday) → `closed`. No rows.
- `src/mock/fixtures/coverage.ts`: entries for «board open with items on two pages», «a student's own item»,
  «board image», and the three not-open phases.
- No `les_*` timing changes.

### 3.8 Screen and navigation

#### 3.8.1 Registry and route

| ScreenId | Roles | Route (= site path) | Params | Placement |
|---|---|---|---|---|
| `board.main` | S · T · D | `/board/[lessonId]` — `src/app/board/[lessonId].tsx` (root stack) | `{ lessonId: string }` | `overlay`, full screen, no dock |

- `src/navigation/routes.ts`: route-table comment row, `ScreenParams["board.main"] = { lessonId: string }`,
  `SHARED_ROUTES["board.main"] = { pattern: "/board/[lessonId]", placement: "overlay" }`, `paramsOf` case
  (untrusted param: `isWhiteboardItemId`-like check is not applicable — any non-empty id; the API 404s),
  **`OVERLAY_SEGMENTS` += `"board"`**.
- `src/navigation/registry.ts`: the new screen for all three roles; update the screen count comment.
- `src/app/_layout.tsx`: `<Stack.Screen name="board/[lessonId]" options={{ presentation: "fullScreenModal",
  animation: "fade", gestureEnabled: false }} />` inside the `signedIn` guard. **`gestureEnabled: false`**
  **[DECISION] here**: the iOS edge swipe would fight drawing from the left edge.
- The dock hides itself (`DOCK_SEGMENTS` does not contain `board`).
- Route file: thin, reads `lessonId`, renders `<BoardScreen lessonId={…} />` from `src/screens/board`.
- Back ([CODE] `app/board/[lessonId]/page.tsx`): student → `student.lesson`; TEACHER / DEVELOPER →
  `planner.lessonBoard { lessonId }`. Implementation: `nav.back()` when there is history, else
  `navigate(<that target>)`. Android hardware back: closes an open sheet first, then the same.
- `src/i18n/mobile/board.ts`, area folder **`src/screens/board/`** (ownership map 92 §6 gains area `board`).

#### 3.8.2 States of the page ([CODE] `app/board/[lessonId]/page.tsx`)

`useQuery(["board", "getBoard", lessonId])` — not refetched on focus while open (the stream drives it); refetched
on `connected` (resync) and when the app returns after > 30 min in the background ([CODE] the site refreshes a
tab hidden for more than 30 min).

- **Loading** — `Screen` with a `Skeleton` sheet (white).
- **404** — `LoadFailure` / not-found pattern with a back button.
- **Not open** — a paper screen with `DetailAppBar title={view.title} backTitle={dict.whiteboard.back}` and an
  `EmptyState` (icon `pen`): `upcomingTitle` + `upcoming {time}` (`time` = `formatInZone(opensAt, "time",
  locale, zone)`) — plus a timer that refetches at `opensAt` (corrected by the server offset; the site's
  `LessonStartWatcher`); `closedTitle` + `closed`; `unscheduledTitle` + `unscheduled`. The description lines are
  `<Hint>`-wrapped (text diet), the titles are not. CORRECTION (23.12.2026, 96 R22): *when* it opens is never a hint — with
  the hints off `m.board.opens`: «Откроется в 17:35» today, «Откроется 17 декабря в 15:30» on another day (the site's line
  names a time without its day).
- **Open** — the board (below).

#### 3.8.3 Layout — glass islands over a white sheet

[CODE] `components/lesson-whiteboard.tsx` + `.wb-*` CSS (7695dc6, ccafc49, 75dbe8a, fdb1e70, 384d27c): the sheet
is **always white with a 32-px grid, also in the dark theme**; the islands follow the theme. On mobile the
islands are **`<Glass variant="regular" interactive>`** containers (navigation and controls — exactly where the
design doc allows glass); nothing on the sheet is glass. Buttons are `IconButton`s of the kit, 44 pt.

Tablet (`theme.tablet`, ≥ 768) — the site's layout (≥ 900 px):

```
+------------------------------------------------------------------------------------------+
| [<] Title . (o) Online . kept until 18:40 [undo][redo]   (AP)(II)(+2) [eye] [< 1/2 >] [+][lock][clear] [...] |
|                    [ banner | "following ..." x | selection bar ]                       |
|                                                                                          |
|                              white sheet, grid 32                                        |
|                                                                                          |
|                    [ props: shape kinds . swatches . widths ]                            |
| [- 100% +][grid]   [ select hand | pen marker eraser laser | shapes text | photo condition ] |
+------------------------------------------------------------------------------------------+
```

- top-left island: back (`dict.whiteboard.back` as a11y label), the title (`numberOfLines 1`) with the
  connection dot and `status.*` text and, on wide tablets, `keptUntil {time}`; undo, redo.
- top-right island: up to 4 avatars (initials, `presenceColor`) then `+N`; for a student the follow toggle
  (`eye` / `eyeOff`, `follow.on` / `follow.off`); prev page · `pageLabel` · next page; leader-only add page
  (`plus`, disabled at 30 with `pagesLimit`), lock / unlock students (`lock` / `lockOpen`), clear page
  (`trash`); «⋯».
- top-centre: one banner at a time, then the follow pill, then the selection bar.
- bottom-left: zoom −, percent, +, grid toggle. Bottom-centre: the props island above the tool island.
- Below 900 pt (tablet portrait) the site moves leader actions, zoom and help into «⋯» (`wb-md-down`); same here.

Phone (< 768; the site's ≤ 639 rules):

- top-left island: back, undo, redo. top-right island: prev · `n / total` · next, «⋯». The title, the zoom
  island and the avatars are hidden ([CODE] `.wb-title, .wb-zoom, .wb-avatars { display: none }`); the title,
  status and `keptUntil`, the online people and zoom live in the «⋯» sheet.
- top-centre (below the top islands): banner / follow pill.
- bottom: the tool island centred, without dividers; the props island above it **wraps into rows** (colours,
  then widths; shape kinds above) and so does the selection bar ([CODE] `.wb-selection-bar, .wb-props { flex-wrap:
  wrap }`).
- **Tool button width on a phone — [DECISION] here, for the owner:** the site fits all tools in a phone's width by
  making them denser (`min-width: 32px`). Ten 44-pt buttons (leader) do not fit 375 pt. The tool island keeps
  44-pt height and lets buttons shrink to 36 pt width only when the row would not fit (a deviation from the
  44 × 44 rule, as on the site); the alternative — a horizontally scrolling island — hides tools.
- The phone stays upright (owner rule); a tablet turns both ways and re-lays out by width.

Safe areas: islands sit inside `useWindowInsets()` + 8 pt (phone) / 12 pt (tablet). The sheet itself fills the
whole window under the status bar.

#### 3.8.4 Drawing surface — react-native-svg, RNGH 3, Reanimated

**[DECISION] here** (the area brief asked for SVG rather than Skia; Skia is not loaded on web, and web export is
how screens are verified):

- One `Svg` filling the window: a grid pattern (`Pattern` 32 world units, faint stroke) in the world layer;
  committed items as memoised `<Path>` per item (`strokePath` / `straightPath` cached by id + data; the
  highlighter at `WHITEBOARD_HIGHLIGHTER_OPACITY`, round caps / joins); the remote live strokes (one `Path` per
  `strokeId`); the own in-progress stroke; the marquee; selection handles; laser trails (`laserTrailPath`,
  own laser `#e03131`) and cursors (an arrow + `presenceLabel` in `presenceColor`, dimmed to 0.25 after 5 s
  idle).
- Images: `SvgImage` (or `expo-image` in the world layer) from `board.readImage` (`useQuery(["board",
  "readImage", lessonId, itemId])`, `staleTime: Infinity`); an optimistic local URI while uploading.
- Texts: RN views positioned in the world layer — plain text as `Text` (pre-wrap), text with `$` through the math
  pipeline (§3.8.8). A `card` gets a light paper fill and a border from the board palette (not glass).
- **View transform**: `WhiteboardView {x, y, scale}`; during a pan / pinch the world layer is moved by a
  Reanimated transform on the UI thread; on gesture end the view is committed to React state and the SVG
  re-renders crisp at the new scale (no blurred bitmap after zoom). `clampScale`, `zoomAt`, `fitView` from the
  domain. «Показать всё» = `fitView(unionBounds(items of page), w, h)`.
- **Gestures** (RNGH 3.3 hooks; `pointerType` from the handler data: `TOUCH 0, STYLUS 1, MOUSE 2`):
  - a stylus or mouse always uses the tool; a finger uses the tool only while `touchDraws(penSeen)` — after the
    first stylus contact a finger only pans / pinches (palm rejection, [CODE] `touchDraws`).
  - a second finger turns any finger gesture into pan + pinch (the started stroke is cancelled: a `cancel` live
    chunk), except a stylus stroke in progress.
  - palm first: when a stylus touches while a finger gesture runs, that gesture is cancelled.
  - the stylus eraser end (`stylusData`, where reported) erases.
  - `hand` tool and a student who cannot draw: one finger pans.
  - hover (`useHoverGesture`, iPad with Pencil hover / web mouse): the own cursor is sent while hovering.
- **Eraser**: `ERASER_RADIUS_PX = 10` screen px → `10 / scale` world; `strokeHit` on strokes, bounds on
  images / texts; erased ids go into one `remove` op per gesture (one undo entry).
- **Finished stroke**: `thinStrokePoints(points, 0.6 / scale)`, rounded to 0.1, ≤ 3000 points, then a `create`
  op; shapes from `shapePoints(kind, …, constrain=false)` (no Shift on touch) stored as `straight` (+ `arrow`);
  a drag under 4 px is ignored.

#### 3.8.5 Sync engine — `src/screens/board/use-board-sync.ts` (hook, area-local)

Port of the site's client logic ([CODE] `components/lesson-whiteboard.tsx`), timings verbatim:
`OPS_PER_REQUEST = 150`, `BATCH_MAX_POINTS = 25 000`, `LIVE_INTERVAL_MS = 30`, `LIVE_MAX_IN_FLIGHT = 3`,
`MOVE_SEND_INTERVAL_MS = 100`, `LIVE_STALE_MS = 8000`, `MAX_UNDO = 100`.

- Ops outbox: one `applyOps` in flight; updates of the same id collapse; consecutive creates merge (≤ 150 ops,
  ≤ 25 000 points per request); retry rules of §3.3; `taken` ids re-created under new ids; `skipped > 0` →
  resync.
- Resync: `getBoard` → apply the snapshot, then events buffered during the request, keep pending creates and
  updates, drop pending removes ([CODE] the same order).
- Own live stroke: `sendLive` every 30 ms while drawing, ≤ 3 in flight; any error but `rateLimited` switches live
  sending off for the session (the stored stroke still arrives).
- Remote live strokes: only chunks whose `authorId` matches the chunk's author; ordered by `acceptLiveChunk`;
  `flushLiveGap` after 150 ms; revealed progressively per frame with `liveRevealPoints` (50 ms timer fallback);
  dropped after 8 s without chunks or when the stored item with that id arrives; cancelled ids remembered (≤ 500).
- Undo / redo stacks (`add` / `remove` / `update` / `updates`), disabled when the user cannot draw.
- Presence (`use-board-presence.ts`, port of `components/use-whiteboard-presence.ts`): `PRESENCE_INTERVAL_MS
  = 50`, `VIEW_INTERVAL_MS = 200`, `CURSOR_IDLE_MS = 5000`, `LASER_TRAIL_MS = 700`, `PRESENCE_MAX_TRAIL_POINTS =
  100`; nothing is sent until the own clientId appears in a `presence` event; a stream drop (`onState` leaving
  `open`) stops sending until the next join ([CODE] cc8cacb); the view is sent only while the app is active
  ([CODE] 384d27c: only a visible tab).
- Connection dot: `open` → live (green, `theme.status` good), `connecting` → orange, refused / offline → red;
  banner priority `closedNow` › `locked` (student) › `offline`.
- Closing: a timer at `closesAt` (server-corrected) switches to the closed banner and stops input; a `closed`
  event does the same.
- App lifecycle: background → unsubscribe (leaves presence); foreground → subscribe again (→ `connected` →
  resync); > 30 min away → `getBoard` refetch.
- Keep the screen awake while the board is open (`src/services/keep-awake`) — **[DECISION] here** (a lesson tool;
  the site has no equivalent in a browser).
- Pen preferences (tool colours and widths; defaults pen `#1f2328` / 4, highlighter `#ffd43b` / 24) persist in
  device storage under `shbz-whiteboard-pen` ([CODE] the site's localStorage key) — through the preferences
  service, not `PreferencesStore` (not an interface preference). [MOBILE]

#### 3.8.6 Follow and pages

- `following: "leaders" | userId | null`; a student starts with `"leaders"`, a leader with null ([CODE]).
- Followed view = the member's last `cursor.view` box → `fitView(box, w, h, 0, WHITEBOARD_MAX_SCALE)`, switching
  page when needed; `"leaders"` follows the most recent leader view.
- The viewer's own pan / zoom stops following; when the followed member leaves → `"leaders"` (student) or null.
- Follow pill (top-centre, glass, control): `follow.watching {name}` with × (`follow.stop`). Tapping a person in
  the avatar row / the «⋯» sheet follows them (`follow.user {name}`; one's own row shows `follow.self {name}`
  and is not pressable).
- Pages: a student follows `state.teacherPage` on every `state` event; a leader's page change sends `state
  { teacherPage }`; add page sends `state { pageCount: n + 1, teacherPage: n }` and jumps there; clear page →
  confirm `Dialog` (`actions.clearTitle`, `clearDescription`, `clearConfirm`) → `remove` of all items of the page
  (one undo entry).

#### 3.8.7 Selection

[CODE] 7695dc6: `select` tool — drag on empty space draws a marquee (`itemsInMarquee`); a tap selects the top
stroke (`topStrokeAt`) or the item under the finger; drag moves the group (updates sent every 100 ms when ≤ 20
items, all at the end otherwise); the corner handle scales (`scaleItemData`, anchor = opposite corner).
Students can select only their own items (`canEditWhiteboardItem`). Selection bar (glass control island):
`selected {n}`, recolour swatches (pen colours; not for images — `recolorItemData` null), edit text (one text
item), smaller ×0.8, bigger ×1.25, duplicate (+24, new ids), delete. No Shift-add and no clipboard on touch (§4).

#### 3.8.8 Text items

- Tap with `text` → a `BottomSheet` (glass `surface`): `textDialog.titleText` / `titleEdit`, a `TextArea`
  (`maxLength 3000`, placeholder `textDialog.placeholder`), 6 colour swatches, 4 sizes
  (`WHITEBOARD_TEXT_SIZES`), a fixed-height preview rendered exactly like the board, `cancel` / `done`. Empty →
  nothing is created.
- Rendering — **shared need in `src/components/math`** [MOBILE]: a board text mode that keeps line breaks and
  renders `splitBoardText` segments in **one** KaTeX HTML document (`white-space: pre-wrap`, the text colour and
  size of the item, a broken formula as its source in the danger colour), with the native-text fast path when
  `boardTextHasMath` is false. The existing `MathContent` parse (trims and drops empty lines) is **not** the
  site's board behaviour.

#### 3.8.9 Photo and «Условие на доску»

- `image` tool → an action sheet (`board.photo.camera`, `board.photo.library`) → `pickFromCamera` /
  `pickFromLibrary` with `{ maxSide: 1600, jpegQuality: 0.85, flattenOnWhite: true }` (C7) → size by
  `fitImageSize(w, h, 0.6 × viewport width / scale, 0.7 × viewport height / scale)`, centred in the view → shown
  at once from the local URI → `uploadImage`; failure removes it and shows `errors.imageFailed {error}`; an
  unreadable file → `errors.imageUnreadable`. Denied permissions → `m.common.photos.*`.
- `condition` tool (leaders) → `BottomSheet` `conditions.title`; grouped by `studentName` when more than one
  student; a row = `format(dict.common.numberSign, { n: number })` with caption `topicTitle`, or
  `conditions.noCondition` / `noSource`; the row's single trailing action is a «⋯» that opens the choices
  (`conditions.putText` — when `conditionLatex`; `board.conditions.putImage` — PNG / JPEG `homeworkFile`;
  `board.conditions.openPdf` — PDF `homeworkFile`). Empty list → `conditions.empty`.
  - putText ([CODE] `components/lesson-whiteboard.tsx`): `TEXT { card: true, w: 560, size: 16, color: "#1f2328",
    text: (format(dict.common.numberSign, { n }) + "\n\n" + (conditionLatex ?? "")).trim() }` at view centre −
    (280, 120).
  - putImage [MOBILE]: `FileService.download` → re-encode ≤ 1600 / 0.85 on white → the photo path above
    (uncropped; through the crop sheet if `93-sync-student` ports one).
  - openPdf **[DECISION] here**: opens `shared.fileViewer` with that file above the board (the board stays
    mounted under it); see §4 for why «Страница из PDF» is not ported.

#### 3.8.10 The «⋯» sheet

`BottomSheet` (glass `surface`), sections without headings, a row = icon + label:
title + status + `keptUntil {time}` (phone; header text, not a row); online people (`online {names}` as the
a11y summary; rows: initials + `presenceLabel`, tap = follow); leader actions on phone and tablet portrait (add
page, `lockStudents` / `allowStudents`); zoom −/+ with the percent (phone); `actions.fit`
(«Показать всё»); `actions.grid`; last, under a line, the leader's `clearPage` (the «⋯» rule of the design doc §7). The help
row is not shown on touch (§4).

#### 3.8.11 Entry points

C2 (`planner.lessonBoard` header aside) and C3 (`student.lesson` header aside) above. No dock tab, no
notification deep link (the site sends none).

---

## 4. Not ported

| What (site) | Why |
|---|---|
| «Страница из PDF» — pdfjs page picker, text search `pageWithNumber`, crop, insert as image (`components/whiteboard-pdf-page-picker.tsx`, `lib/whiteboard-pdf.ts`, ccafc49) | no pdfjs in the app, no dependency may be added, Android WebView cannot render PDF; replaced by «Открыть PDF» in the file viewer and image files inserted directly — **[DECISION] here**, for the owner |
| Keyboard shortcuts (V H P M E K R O L A T I, Ctrl+Z/Shift+Z/A/C/V/D, Delete, Esc, Space) and the «?» help dialog (`help.*`) | phone / tablet are touch-first; every help line is about keys or the mouse |
| Clipboard copy / paste of items and paste / drag-drop of images | browser-only; photos come from the camera / gallery |
| Shift-constrain (square / circle / 45°) and Shift-add to selection | no modifier keys on touch |
| Tool labels next to icons at ≥ 1200 px (`.wb-tool-label`) | icons + `accessibilityLabel` (text diet) |
| Server access cache (30 s), state cache, SSE 20 s ping, 2000-message queue cap, `Content-Length` checks, Postgres `FOR UPDATE` | server internals; the mock is in-process and single-threaded |
| Prune interval as a server timer | the mock prunes lazily + a jobs sweep (§3.6.4) |
| `forced-colors` and `prefers-reduced-motion` CSS of the board | no equivalent; the board has no decorative motion on mobile |

---

## 5. Checklist of mobile files

| File | Change |
|---|---|
| `src/lib/i18n/**` | `npm run sync:i18n -- /home/user/web_shetya` (new `whiteboard.ts`, `apiCommon.whiteboard`, `apiNotFound`, `lessonNotFound` text) |
| `src/domain/whiteboard.ts` | new — 1:1 port of `lib/whiteboard.ts` |
| `src/domain/whiteboard-select.ts` | new — 1:1 port of `lib/whiteboard-select.ts` |
| `src/domain/whiteboard-text.ts` | new — `splitBoardText`, `boardTextHasMath` |
| `src/domain/index.ts` | export the three |
| `src/api/types/board.ts`, `src/api/types/index.ts` | new types §3.1 |
| `src/api/types/student-homework-lesson.ts` | `GetLessonResponse.openBoardLessonId` (C1) |
| `src/api/types/shared.ts` | `EndpointErrorCode` += board codes; `NOT_FOUND_ERROR_CODES` += `boardImageNotFound` |
| `src/api/types/limits.ts` | `RATE_LIMITS` += `api:whiteboard-*` |
| `src/api/client.ts` | `BoardApi`, `ApiClient.board`, `API_METHOD_TABLE.board`, `API_METHOD_COUNT` |
| `src/mock/members/board.ts` | new `createBoard(ctx)` |
| `src/mock/rules/board.ts` | new — access, ops, images, prune, `MockBoards` stream |
| `src/mock/rules/board-script.ts` | new — the scripted participant |
| `src/mock/context.ts` | `board: MockBoards`; `cascade.deleteLesson` → `board.forget` |
| `src/mock/MockApiClient.ts` | wire the member; prune on start |
| `src/mock/controls.ts` | `boardScript: boolean` (default true) |
| `src/mock/store/schema.ts` | tables `boards`, `boardItems` |
| `src/mock/members/student-work.ts` (or the file owning `getLiveLesson`) | `openBoardLessonId` |
| `src/mock/fixtures/boards.ts`, `index.ts`, `coverage.ts` | board fixtures, `FIXTURES_REVISION = 7` |
| `src/navigation/routes.ts` | `board.main`, route row, `OVERLAY_SEGMENTS` += `board`, `paramsOf` |
| `src/navigation/registry.ts` | register `board.main` for S T D |
| `src/app/board/[lessonId].tsx` | new thin route |
| `src/app/_layout.tsx` | `board/[lessonId]` screen, `gestureEnabled: false`, `signedIn` guard |
| `src/screens/board/BoardScreen.tsx` | new — states + board |
| `src/screens/board/board-canvas.tsx`, `board-islands.tsx`, `board-menu-sheet.tsx`, `board-text-sheet.tsx`, `board-conditions-sheet.tsx`, `board-selection-bar.tsx`, `board-props.tsx`, `use-board-sync.ts`, `use-board-presence.ts`, `use-board-gestures.ts`, `board-pen-prefs.ts` | new, area-local |
| `src/components/math/*` | board text mode (line breaks kept, one KaTeX document) |
| `src/services/photos/pick-result.ts`, `photo-picker.ts`, `photo-rules.ts` | `maxSide`, `jpegQuality`, `flattenOnWhite` options (C7) |
| `scripts/build-lucide-icons.mjs` → regenerate `src/ui/internal/generated/**` | icons: `pen` (pen), `highlighter`, `eraser`, `hand`, `pointer` (mouse-pointer-2), `type`, `undo` (undo-2), `redo` (redo-2), `lockOpen` (lock-open), `maximize`, `laser`, `square`, `circle`, `diamond`, `triangle`, `line` (slash), `arrowUpRight` (arrow-up-right), `shapes`, `gridBoard` (grid-3x3) |
| `src/i18n/mobile/board.ts`, `src/i18n/mobile/index.ts` | new area strings §3.5 |
| `src/screens/planner/PlannerLessonBoardScreen.tsx` | «Доска» in `DetailAppBar` aside (C2) |
| `src/screens/student/StudentLessonScreen.tsx` | «Доска» in `ShellAppBar` aside (C3) |
| `src/screens/shell/DemoDataScreen.tsx` | `boardScript` switch |
| `docs/foundation.md` | `board` member, stream, area folder |
| `CLAUDE.md` (mobile) | area list += `board`; `ApiClient` member count |

---

## 6. Tests to write

Pure (ported from the site, same cases, `tsx --test`):

- `tests/whiteboard.test.ts` ← site `tests/whiteboard.test.ts`: window and phases (incl. unscheduled), rights
  (`canDrawOnWhiteboard`, `canEditWhiteboardItem`), stroke / image / text parsing (width, rounding, NUL, length,
  card width), ops all-or-nothing and point cap, ids, `thinStrokePoints`, `strokePath`, eraser `strokeHit`,
  `zoomAt`, `fitView`, `fitImageSize`, `itemBounds`, `touchDraws`, `sniffWhiteboardImage`, live chunk parse,
  `acceptLiveChunk` ordering / gaps, `flushLiveGap`, `liveRevealPoints`.
- `tests/whiteboard-select.test.ts` ← site `tests/whiteboard-select.test.ts`: `shapePoints` per kind and constrain,
  arrow path, `itemsInMarquee` (segment touch), translate / scale (group limits), recolor (null for images),
  `presenceColor` / `presenceLabel` / `presenceInitials`, `parsePresenceUpdate`, `laserTrailPath`.
- `tests/whiteboard-text.test.ts` [MOBILE]: block before inline, no inline across a newline, line breaks kept,
  lone `$` stays text.
- (`tests/whiteboard-pdf.test.ts` ← site file — only if «Страница из PDF» is ported.)

Mock (`createTestMock()`, manual clock, `boardScript` off unless stated):

- `tests/mock-board-access.test.ts`: 404 for a foreign teacher / non-participant / homework kind; developer is
  leader; co-teacher is leader; phases from fixtures (`les_live` open, `les_ilya_tomorrow` upcoming,
  `les_unscheduled`, `les_g_unfinalized` closed); phase codes on writes; `getBoard` resolves in every phase.
- `tests/mock-board-ops.test.ts`: create / update / remove / restore rights; student edits only own items;
  locked student create → `boardLocked`, his update / remove skipped; caps count soft-deleted rows; an own
  repeated create counts in `skipped`; `state` from a student → `boardLeaderOnly`; caps →
  `boardTooMany` (student reserve); `taken`; duplicate ids; `pageCount` only grows; `teacherPage` clamped; events
  carry `clientId` + `actorId`.
- `tests/mock-board-stream.test.ts`: `connected` first, presence on join / leave, > 4 streams refused and retried
  after 5 s, `sendPresence` from a non-member → `invalidData`, `closed` at `closesAt`, `closed` on
  `cascade.deleteLesson`, prune after the window.
- `tests/mock-board-images.test.ts`: size / sniff → `boardBadImage`, page → `boardBadPage`, idempotent retry,
  foreign id → `boardIdTaken`, image caps (soft-deleted rows count), `readImage` of a removed image still
  resolves, unknown / non-image id → `boardImageNotFound`.
- `tests/mock-board-script.test.ts` (script on): joins presence, live chunks then the stored stroke with the same
  id, no drawing while locked, follows `teacherPage`, stops after the last unsubscribe, deterministic per seed.
- `tests/mock-student-lesson.test.ts` (extend): `openBoardLessonId` nearest open board, null otherwise.
- Fixture coverage test picks up the new `coverage.ts` entries.
