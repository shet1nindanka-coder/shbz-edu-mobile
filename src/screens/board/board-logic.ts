// Pure rules of the lesson whiteboard screen (93-sync-whiteboard §3.8, 95-sync-whiteboard), ported from the site's client
// (`components/lesson-whiteboard.tsx`, `components/use-whiteboard-presence.ts`). No React, no RN: the
// engine, the presence model and the screen use these, and `tests/board-logic.test.ts` checks them.
import type { BoardView, RealtimeConnectionState, WhiteboardConditionGroup, WhiteboardConditionItem, WhiteboardMember } from '@/api/types';
import { REQUEST_TIMEOUTS } from '@/api/types/limits';
import type { UserRole } from '@/api/types/primitives';
import {
  WHITEBOARD_HIGHLIGHTER_COLORS,
  WHITEBOARD_HIGHLIGHTER_WIDTHS,
  WHITEBOARD_PEN_COLORS,
  WHITEBOARD_PEN_WIDTHS,
  type Box,
  type StrokeData,
  type TextData,
  type WhiteboardCloseReason,
  type WhiteboardItem,
  type WhiteboardItemData,
  type WhiteboardRole,
  type WhiteboardState,
} from '@/domain/whiteboard';
import type { PresenceView } from '@/domain/whiteboard-select';

/* ───────────── constants of the site's client, verbatim ───────────── */

export const MAX_UNDO = 100;
/** A second touch of the same point of the screen comes sooner than this: on a phone «+» comes to stand where «›» was, and a sheet cannot be deleted. */
export const PAGE_TAP_GUARD_MS = 600;
/** The eraser's reach on screen; divided by the zoom it is the world radius. */
export const ERASER_RADIUS_PX = 10;
export const OPS_PER_REQUEST = 150;
/** Points of every stroke of one request — below the server's `WHITEBOARD_MAX_POINTS_PER_REQUEST`. */
export const BATCH_MAX_POINTS = 25_000;
/** Device storage key of the pen preferences (the site's localStorage key). */
export const PEN_PREFS_KEY = 'shbz-whiteboard-pen';
/** How often the own stroke goes out in chunks while drawing. */
export const LIVE_INTERVAL_MS = 30;
/** Chunks in flight at once: on a slow network waiting for each answer would make the stroke jerky. */
export const LIVE_MAX_IN_FLIGHT = 3;
/** How often a dragged selection is sent to the others. */
export const MOVE_SEND_INTERVAL_MS = 100;
/** A remote draft stroke without new chunks for this long is dropped (the writer is gone). */
export const LIVE_STALE_MS = 8000;
/** A failed write is retried after 2, 4, 8 s and so on, at most 15 (429 / 5xx / network). */
const SAVE_RETRY_MS = 2000;
const SAVE_RETRY_MAX_MS = 15_000;
/**
 * Time limits of the requests of the board: a hung one counts as «no connection» and stops nothing after it. A save has one
 * more millisecond per point of its batch.
 */
export const SAVE_TIMEOUT_MS = 10_000;
export const LIVE_TIMEOUT_MS = 5000;
export const PRESENCE_TIMEOUT_MS = 5000;
export const SNAPSHOT_TIMEOUT_MS = 30_000;
/** A picture upload and «Сдать»: the server draws, reads the photo and asks the AI. */
export const LONG_TIMEOUT_MS = REQUEST_TIMEOUTS.longMs;
/** A picture refused because the board is busy is sent again this many times, this far apart. */
export const IMAGE_BUSY_RETRIES = 3;
export const IMAGE_BUSY_PAUSE_MS = 5000;
/** The site refreshes a tab that was hidden for longer than this. */
export const AWAY_REFRESH_MS = 30 * 60_000;
/** Remembered cancelled live strokes before the set is cleared. */
export const CANCELLED_LIVE_LIMIT = 500;
/** Avatars in the top-right island before «+N». */
export const MAX_AVATARS = 4;
/** Offset of a duplicated selection, world units. */
export const DUPLICATE_OFFSET = 24;
/** A group drag sends intermediate positions only for groups up to this size. */
export const LIVE_MOVE_MAX_ITEMS = 20;
/** Width limit of an old free text without its own width (`max-width: text.w ?? 900`). */
export const TEXT_MAX_WIDTH = 900;
/** The site's tablet layout starts at 900 px (`wb-md-up`); below it leader actions and zoom go into «⋯». */
export const BOARD_WIDE_TABLET = 900;
/** «До 22:51, потом в PDF» is shown in the title island from this width. */
const BOARD_KEPT_UNTIL_WIDTH = 1100;
/** From here on a tablet has room for «Учитель на листе 3» on a board of numbered sheets, and for a longer name of a sheet … */
const BOARD_ROOMY_WIDTH = 1024;
/** … and from here on for «Учитель на листе «Полина З.»» beside «Мой лист». */
const BOARD_NAMED_WORDS_WIDTH = 1180;
/** The button with the name of a sheet: «Александра М. · 2» is 114 wide. */
const SHEET_BUTTON = 190;
const SHEET_BUTTON_NARROW = 150;
/** An iPhone SE of the first size, a window of 320: less than this between the edges, and a row that fits every other phone does not fit. */
export const BOARD_TIGHT = 334;
/** The island's padding (4 + 4), the gap between its buttons, and the air between two islands. */
export const ISLAND_PAD = 8;
export const ISLAND_GAP = 2;
const ISLANDS_APART = 8;

/* ───────────── ops ───────────── */

export type CreateItem = { id: string; page: number; kind: 'STROKE' | 'TEXT'; data: StrokeData | TextData };

/** What the screen sends in `applyOps` (the site's `ClientOp`; the domain `WhiteboardOp` with typed data). */
export type ClientOp =
  | { type: 'create'; items: CreateItem[] }
  | { type: 'update'; id: string; data: WhiteboardItemData }
  | { type: 'remove'; ids: string[] }
  | { type: 'restore'; ids: string[] }
  | { type: 'state'; studentsLocked?: boolean; teacherPage?: number };

/** Glues consecutive creates of one batch: fewer ops per request (≤ 150 items per create). */
export function mergeOps(ops: readonly ClientOp[]): ClientOp[] {
  const merged: ClientOp[] = [];
  for (const op of ops) {
    const last = merged[merged.length - 1];
    if (op.type === 'create' && last?.type === 'create' && last.items.length + op.items.length <= OPS_PER_REQUEST) {
      merged[merged.length - 1] = { type: 'create', items: [...last.items, ...op.items] };
    } else {
      merged.push(op);
    }
  }
  return merged;
}

function pointsOf(data: WhiteboardItemData): number {
  return 'points' in data ? data.points.length / 2 : 0;
}

/** Stroke points an op carries (the batch limit counts them). */
export function opPoints(op: ClientOp): number {
  if (op.type === 'create') return op.items.reduce((sum, item) => sum + pointsOf(item.data), 0);
  if (op.type === 'update') return pointsOf(op.data);
  return 0;
}

/** How many queued ops go into the next request: ≤ 150 ops and ≤ 25 000 points (always at least one). */
export function batchTake(queue: readonly ClientOp[]): number {
  let take = 0;
  let points = 0;
  while (take < queue.length && take < OPS_PER_REQUEST) {
    const next = opPoints(queue[take]);
    if (take > 0 && points + next > BATCH_MAX_POINTS) break;
    points += next;
    take += 1;
  }
  return take;
}

/** A new position of an item replaces its queued, not yet sent one: a group drag does not pile up updates. */
export function queueWithUpdate(queue: readonly ClientOp[], op: Extract<ClientOp, { type: 'update' }>): ClientOp[] {
  return [...queue.filter((queued) => !(queued.type === 'update' && queued.id === op.id)), op];
}

/** What ops leave of the items they touch; of several words about one the last counts. */
export type OpMarks = { created: Set<string>; removed: Set<string>; updated: Map<string, WhiteboardItemData> };

/** Lays `ops` over what `marks` says already, in their order. */
export function markOps(marks: OpMarks, ops: readonly ClientOp[]): OpMarks {
  const put = (id: string) => {
    marks.removed.delete(id);
    marks.created.add(id);
  };
  for (const op of ops) {
    if (op.type === 'create') op.items.forEach(({ id }) => put(id));
    else if (op.type === 'restore') op.ids.forEach(put);
    else if (op.type === 'update') marks.updated.set(op.id, op.data);
    else if (op.type === 'remove') {
      for (const id of op.ids) {
        marks.created.delete(id);
        marks.removed.add(id);
      }
    }
  }
  return marks;
}

export const marksOf = (ops: readonly ClientOp[]): OpMarks => markOps({ created: new Set(), removed: new Set(), updated: new Map() }, ops);

/** The pause before a failed save is repeated; `failures` — how many failed in a row before this one. */
export function saveRetryDelay(failures: number): number {
  return Math.min(SAVE_RETRY_MAX_MS, SAVE_RETRY_MS * 2 ** failures);
}

/* ───────────── undo ───────────── */

export type ItemChange = { id: string; before: WhiteboardItemData; after: WhiteboardItemData };

export type UndoChange =
  | { kind: 'add'; ids: string[] }
  | { kind: 'remove'; ids: string[] }
  | { kind: 'updates'; changes: ItemChange[] };

/** A step knows its sheet: «Отменить» takes the last one of the sheet that is open (`@/domain/whiteboard-undo`). */
export type UndoEntry = UndoChange & { page: number };

/** Pushes an entry, dropping the oldest above `MAX_UNDO`. */
export function pushBounded<T>(stack: readonly T[], entry: T, limit = MAX_UNDO): T[] {
  const next = [...stack, entry];
  return next.length > limit ? next.slice(next.length - limit) : next;
}

/* ───────────── resync ───────────── */

export type ResyncInput = {
  snapshot: readonly WhiteboardItem[];
  /** `items` events that arrived while the snapshot was being read, in order. */
  buffered: readonly { items: readonly WhiteboardItem[]; removed: readonly string[] }[];
  /** The current local items (the own not yet confirmed creates are taken from here). */
  local: ReadonlyMap<string, WhiteboardItem>;
  pendingCreate: ReadonlySet<string>;
  pendingRemove: ReadonlySet<string>;
  pendingUpdate: ReadonlyMap<string, WhiteboardItemData>;
};

/**
 * The items after a resync, in the site's order: the snapshot minus own pending removes, then the events
 * buffered during the read, then the own unconfirmed creates, then the own unconfirmed updates on top.
 */
export function resyncItems(input: ResyncInput): Map<string, WhiteboardItem> {
  const next = new Map<string, WhiteboardItem>();
  for (const item of input.snapshot) {
    if (!input.pendingRemove.has(item.id)) next.set(item.id, item);
  }
  for (const event of input.buffered) {
    for (const item of event.items) {
      if (!input.pendingRemove.has(item.id)) next.set(item.id, item);
    }
    for (const id of event.removed) next.delete(id);
  }
  for (const id of input.pendingCreate) {
    const local = input.local.get(id);
    if (local) next.set(id, local);
  }
  for (const [id, data] of input.pendingUpdate) {
    const item = next.get(id);
    if (item) next.set(id, { ...item, data });
  }
  return next;
}

/* ───────────── items of a page ───────────── */

export function sortByCreated(a: WhiteboardItem, b: WhiteboardItem): number {
  if (a.createdAt === b.createdAt) return a.id < b.id ? -1 : 1;
  return a.createdAt < b.createdAt ? -1 : 1;
}

export type PageItems = { strokes: WhiteboardItem[]; images: WhiteboardItem[]; texts: WhiteboardItem[] };

export function pageItemsOf(items: Iterable<WhiteboardItem>, page: number): PageItems {
  const list = [...items].filter((item) => item.page === page).sort(sortByCreated);
  return {
    strokes: list.filter((item) => item.kind === 'STROKE'),
    images: list.filter((item) => item.kind === 'IMAGE'),
    texts: list.filter((item) => item.kind === 'TEXT'),
  };
}

/* ───────────── connection, banner, closing ───────────── */

export type BoardConnection = 'connecting' | 'live' | 'offline';

/** The dot of the title island from the stream state: open → live, connecting → orange, else red. */
export function connectionOf(state: RealtimeConnectionState): BoardConnection {
  if (state.status === 'open') return 'live';
  if (state.status === 'connecting') return 'connecting';
  return 'offline';
}

export type BoardBanner = { kind: 'closed'; reason: WhiteboardCloseReason } | { kind: 'snapshotFailed' } | { kind: 'locked' } | { kind: 'queued' } | { kind: 'offline' };

/**
 * One banner at a time: why it closed › the board was not read (and there is a connection) › locked (a student) › no connection. A
 * device without the internet says so in the strip of the app: here only that what he has drawn is going to be sent, and nothing
 * while there is nothing to send — two red lines and the strip covered the statement of the problem (test people, round 5). The
 * site's red one is for a server that is silent although the internet is there.
 */
export function boardBanner(input: {
  closeReason: WhiteboardCloseReason | null;
  snapshotFailing: boolean;
  role: WhiteboardRole;
  state: Pick<WhiteboardState, 'studentsLocked'>;
  connection: BoardConnection;
  /** The device has the internet. */
  online: boolean;
  /** Something drawn here waits for the connection (`BoardEngineSnapshot.waiting`). */
  waiting: boolean;
}): BoardBanner | null {
  if (input.closeReason) return { kind: 'closed', reason: input.closeReason };
  if (input.snapshotFailing && input.online && input.connection !== 'offline') return { kind: 'snapshotFailed' };
  if (input.role === 'student' && input.state.studentsLocked) return { kind: 'locked' };
  if (!input.online) return input.waiting ? { kind: 'queued' } : null;
  if (input.connection === 'offline') return { kind: 'offline' };
  return null;
}

/** «Сдать» is there while the lesson takes solutions; `now` — the server's clock. The server checks everything itself. */
export function submitWindowOpen(window: BoardView['submitWindow'], now: number): boolean {
  return window !== null && now >= Date.parse(window.opensAt) && now < Date.parse(window.closesAt);
}

/** Milliseconds until the board closes by the server clock (0 = already closed); capped for `setTimeout`. */
export function closingDelay(closesAt: string | null, serverNow: string, receivedAt: number, deviceNow: number): number | null {
  if (!closesAt) return null;
  const offset = Date.parse(serverNow) - receivedAt;
  const wait = Date.parse(closesAt) - (deviceNow + (Number.isFinite(offset) ? offset : 0));
  if (!Number.isFinite(wait)) return null;
  return Math.max(0, Math.min(wait, 2_147_483_000));
}

/** Away from the app for longer than the site's hidden-tab limit: read the board again. */
export function shouldRefetchAfterAway(awayMs: number): boolean {
  return awayMs > AWAY_REFRESH_MS;
}

/* ───────────── people ───────────── */

export type BoardPerson = { userId: string; name: string; role: WhiteboardRole; self: boolean };

/** A member with the moment he came to his sheet: a person may be there from two devices. */
export type BoardMemberAt = WhiteboardMember & { pageAt?: number };

/** On which sheet somebody is: by the device on which he has turned last; null — he has not said. */
export function sheetOfPerson(members: readonly BoardMemberAt[], userId: string): number | null {
  const last = members
    .filter((member) => member.userId === userId && member.page !== undefined)
    .reduce<BoardMemberAt | null>((best, member) => (!best || (member.pageAt ?? 0) > (best.pageAt ?? 0) ? member : best), null);
  return last?.page ?? null;
}

/** Who is online: one row per user (several tabs / devices), oneself first. */
export function onlinePeople(members: readonly WhiteboardMember[], selfUserId: string): BoardPerson[] {
  const seen = new Map<string, BoardPerson>();
  for (const member of members) {
    if (!seen.has(member.userId)) {
      seen.set(member.userId, { userId: member.userId, name: member.name, role: member.role, self: member.userId === selfUserId });
    }
  }
  const people = [...seen.values()];
  return [...people.filter((person) => person.self), ...people.filter((person) => !person.self)];
}

/** The avatar row: up to `MAX_AVATARS`, then «+N». */
export function avatarRow<T>(people: readonly T[], max = MAX_AVATARS): { shown: T[]; extra: number } {
  return { shown: people.slice(0, max), extra: Math.max(0, people.length - max) };
}

/* ───────────── follow ───────────── */

export type FollowTarget = 'leaders' | string | null;

/** What a device of a member has last told of his screen. */
export type LastView = { view: PresenceView; page: number; leader: boolean; userId: string; at: number };

/** The most recent view of whoever is followed, to show it at once when following is switched on; `views` — by device, of the leaders only that of the guide counts. */
export function latestFollowedView(views: ReadonlyMap<string, LastView>, following: FollowTarget, leads: (clientId: string, page: number) => boolean = () => true): LastView | null {
  if (!following) return null;
  let best: LastView | null = null;
  for (const [clientId, entry] of views) {
    const match = following === 'leaders' ? entry.leader && leads(clientId, entry.page) : entry.userId === following;
    if (match && (!best || entry.at >= best.at)) best = entry;
  }
  return best;
}

/* ───────────── pen preferences ───────────── */

export type PenPrefs = { penColor: string; penWidth: number; highlighterColor: string; highlighterWidth: number };

export const DEFAULT_PEN_PREFS: PenPrefs = {
  penColor: WHITEBOARD_PEN_COLORS[0],
  penWidth: WHITEBOARD_PEN_WIDTHS[1],
  highlighterColor: WHITEBOARD_HIGHLIGHTER_COLORS[0],
  highlighterWidth: WHITEBOARD_HIGHLIGHTER_WIDTHS[1],
};

function pick<T>(list: readonly T[], value: unknown): T | null {
  return list.includes(value as T) ? (value as T) : null;
}

/** Stored pen preferences; anything not in the board's palettes falls back to the default. */
export function parsePenPrefs(raw: string | null | undefined): PenPrefs {
  let saved: Record<string, unknown> | null = null;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    saved = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    saved = null;
  }
  return {
    penColor: pick(WHITEBOARD_PEN_COLORS, saved?.penColor) ?? DEFAULT_PEN_PREFS.penColor,
    penWidth: pick(WHITEBOARD_PEN_WIDTHS, saved?.penWidth) ?? DEFAULT_PEN_PREFS.penWidth,
    highlighterColor: pick(WHITEBOARD_HIGHLIGHTER_COLORS, saved?.highlighterColor) ?? DEFAULT_PEN_PREFS.highlighterColor,
    highlighterWidth: pick(WHITEBOARD_HIGHLIGHTER_WIDTHS, saved?.highlighterWidth) ?? DEFAULT_PEN_PREFS.highlighterWidth,
  };
}

/* ───────────── selection ───────────── */

/** The corner handle scales by the larger of the two ratios, never below 0.05 (the site's rule). */
export function groupScaleFactor(world: { x: number; y: number }, box: Box): number {
  const width = Math.max(1, box.maxX - box.minX);
  const height = Math.max(1, box.maxY - box.minY);
  return Math.max(0.05, Math.max((world.x - box.minX) / width, (world.y - box.minY) / height));
}

/** A point inside a box (inclusive). */
export function boxContains(box: Box, x: number, y: number): boolean {
  return x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;
}

/* ───────────── conditions ───────────── */

/** The text of a condition card: «№ 5» and the statement (the site's `putText`). */
export function conditionCardText(numberSign: string, latex: string | null): string {
  return `${numberSign}\n\n${latex ?? ''}`.trim();
}

/**
 * The numbers of «Условие на доску», each once: the set of the first student in its order, then what the others add. A number whose
 * statement or file only another set has is taken from there. `first` — the student whose sheet is open: his numbers stand at the top.
 */
export function lessonConditions(groups: readonly WhiteboardConditionGroup[], first: string | null = null): WhiteboardConditionItem[] {
  const byNumber = new Map<string, WhiteboardConditionItem>();
  const ordered = [...groups.filter((group) => group.studentId === first), ...groups.filter((group) => group.studentId !== first)];
  for (const item of ordered.flatMap((group) => group.items)) {
    const known = byNumber.get(item.number);
    byNumber.set(item.number, known ? { ...known, conditionLatex: known.conditionLatex ?? item.conditionLatex, homeworkFile: known.homeworkFile ?? item.homeworkFile } : item);
  }
  return [...byNumber.values()];
}

/** One number for every homework file that may be used here: the file is of its topic, and the others of the topic have the same. */
export function topicFiles(items: readonly WhiteboardConditionItem[]): WhiteboardConditionItem[] {
  const seen = new Set<string>();
  return items.filter(({ homeworkFile: file }) => {
    if (!file || conditionFileKind(file.mimeType) === null || seen.has(file.id)) return false;
    seen.add(file.id);
    return true;
  });
}

/** What a homework file of a condition offers: a picture to the board, a PDF to the viewer. */
export function conditionFileKind(mimeType: string | null | undefined): 'image' | 'pdf' | null {
  if (mimeType === 'image/png' || mimeType === 'image/jpeg') return 'image';
  if (mimeType === 'application/pdf') return 'pdf';
  return null;
}

/* ───────────── navigation and layout ───────────── */

/** Where «Назад» leads (the site's `backHref`): the student's lesson tab with this very lesson — another may be on at that hour (102 · 4.14) —, the staff's lesson card. */
export function boardBackLink(role: UserRole, lessonId: string): { screen: 'student.lesson'; lesson: string } | { screen: 'planner.lessonBoard'; lessonId: string } {
  return role === 'STUDENT' ? { screen: 'student.lesson', lesson: lessonId } : { screen: 'planner.lessonBoard', lessonId };
}

/** What the button that leads to the teacher says while he is on another sheet: nothing (the notes over the tools do), «К учителю», or where he is. */
export type TeacherWords = 'none' | 'short' | 'full';

export type BoardLayout = {
  phone: boolean;
  /** «Мой лист», «Новый лист», the lock and the bin, the words of who leads live in «⋯» and in the notes (phone, tablet below 900 pt). */
  compact: boolean;
  /** «До 22:51, потом в PDF» fits the title island. */
  keptUntil: boolean;
  /** On a board of named sheets there is «Мой лист» and the name of a sheet beside it, so the words come later. */
  teacherWords: { named: TeacherWords; numbered: TeacherWords };
  /** The most the button with the name of a sheet takes. */
  sheetButton: number;
};

export function boardLayout(width: number, tablet: boolean): BoardLayout {
  const compact = !tablet || width < BOARD_WIDE_TABLET;
  const wordsFrom = (full: number): TeacherWords => (compact ? 'none' : width < full ? 'short' : 'full');
  return {
    phone: !tablet,
    compact,
    keptUntil: tablet && width >= BOARD_KEPT_UNTIL_WIDTH,
    teacherWords: { named: wordsFrom(BOARD_NAMED_WORDS_WIDTH), numbered: wordsFrom(BOARD_ROOMY_WIDTH) },
    sheetButton: tablet && width < BOARD_ROOMY_WIDTH ? SHEET_BUTTON_NARROW : SHEET_BUTTON,
  };
}

/**
 * «Назад», «Отменить», «Вернуть» of a phone: 44 wide, 36 where the two islands of the top row would not stand beside each other — at 320 they lay on
 * one another by 14 points and covered a part of «Вернуть» (101 R12; the owner's answer for the tools). `available` — of the window between its edges.
 */
export function boardTitleButton(available: number): number {
  return available < BOARD_TIGHT ? 36 : 44;
}

/** Of a phone: what the title island and «⋯» leave to the button with the name of the sheet (101 §6.1). */
export function phoneSheetButton(available: number): number {
  const title = 3 * boardTitleButton(available) + 2 * ISLAND_GAP + ISLAND_PAD;
  const menu = 44 + ISLAND_GAP + ISLAND_PAD;
  return Math.min(SHEET_BUTTON, available - title - ISLANDS_APART - menu);
}

/**
 * What stands over the tools, the notes first of all, is as wide as the window; on a tablet whose scale stands one row higher — between it and the other edge,
 * so that it stays in the middle and never lies on the scale. `zoom` — the width of the scale, null — it stands in the row of the tools or is not there.
 */
export function middleWidth(available: number, zoom: number | null): number {
  return zoom === null ? available : Math.max(available / 2, available - 2 * (zoom + ISLANDS_APART));
}

/** What stands over the tools (101 §6.3): the state of the open sheet, and the ways out of it. Two rows at most, by the widths of the words. */
export type BoardNotesShown = {
  /** Another student's sheet is open. */
  watchOnly: boolean;
  /** «Мой лист →» */
  mine: boolean;
  /** … in the island of `watchOnly`; on the narrowest phones it is one of its own. */
  together: boolean;
  /** `at` — «Учитель на листе 3 →», `short` — «К учителю» with the eye: under 350 points, and when he is on this very sheet [MOBILE]. */
  teacher: 'at' | 'short' | null;
};

/** null — nothing to say. `teacher` — as in `BoardSheets`, null also while there is no stream: nobody leads anywhere then. */
export function boardNotes(input: {
  /** Of the window between its edges; with larger letters of the device — by as much less. */
  available: number;
  compact: boolean;
  sheets: { foreign: boolean; mine: number | null; onMine: boolean };
  teacher: { here: boolean } | null;
}): BoardNotesShown | null {
  const { compact, sheets, teacher } = input;
  const narrow = input.available < BOARD_TIGHT;
  const shown: BoardNotesShown = {
    watchOnly: sheets.foreign,
    // With room for a button of its own it stands at the top; on another's sheet it is the way out on every device.
    mine: sheets.mine !== null && !sheets.onMine && (compact || sheets.foreign),
    together: sheets.foreign && !narrow,
    teacher: !compact || !teacher ? null : teacher.here || narrow ? 'short' : 'at',
  };
  return shown.watchOnly || shown.mine || shown.teacher ? shown : null;
}

/** A name of a sheet for a place that may be too narrow for it: the person gives way, the number of his sheet never does (101 R13). */
export function sheetNameParts(name: string): { who: string; nth: string } {
  const [, who = name, nth = ''] = /^(.*) (· \d+)$/.exec(name) ?? [];
  return { who, nth };
}

/**
 * Width of a tool button (93-sync-whiteboard §3.8.3, 94 R26, accepted by the owner 22.12.2026): 44 pt; on a
 * phone 36 pt when the row of `count` buttons (plus `chrome`: the island's padding) would not fit `available`;
 * below that, as narrow as the row needs, never under the site's own `min-width: 32px`.
 */
export function toolButtonWidth(available: number, count: number, chrome: number): number {
  if (count <= 0 || count * 44 + chrome <= available) return 44;
  if (count * 36 + chrome <= available) return 36;
  return Math.max(32, Math.floor((available - chrome) / count));
}
