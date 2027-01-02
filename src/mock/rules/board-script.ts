/**
 * The scripted participant of the lesson whiteboard [MOBILE] (docs/spec/93-sync-whiteboard.md §3.6.6, 101-sync-board.md §3.5).
 *
 * The owner's rule for this sync: realtime is simulated by a scripted fake participant on the mock clock, so that
 * one device shows everything the site shows between two browsers — someone else's cursor with a name, a line
 * appearing while it is being written (live chunks, now and then one out of order), the finished line replacing
 * the draft, the laser, an erase, and (for a leader) a visible box that «следить» follows.
 *
 * - **Who.** When a real viewer's stream opens, ONE other person of that lesson joins (clientId `fake_<userId>`):
 *   for a student viewer the primary teacher, else the first co-teacher, else another participant; for a leader or
 *   developer viewer the first participant by name. Never the viewer himself. Listed in `presence` like a real
 *   member; it leaves when the last real stream of the lesson closes (or the Demo data switch is turned off). With it
 *   come up to three quiet ones, participants who have come: they are in the list, each on his own sheet, move a pointer now and then and hear a
 *   call; they draw nothing. Without them the list of sheets would show one person.
 * - **Where.** On one A4 sheet, never beside it. A leader turns the sheets after each round of scenes — the real `state` op —, and in a group sends
 *   everybody to their sheets once and calls them back once (R15): otherwise the toasts and «Мой лист» are never seen on one device. A student is on
 *   his OWN sheet in a group, else on the leader's; called, he goes. What it shows of the sheet stands still and moves only for a place that is not
 *   in it: whoever follows would otherwise see the sheet sway.
 * - **Rules.** It goes through the very functions a real caller does (`BoardScriptHost` = the board rules: access,
 *   phase, caps, `canDrawOnSheet`, the presence check). A student fake does not draw while the students are
 *   locked (its cursor keeps moving), nor on another pupil's sheet; nobody's fake draws past 40 own items.
 * - **Presence.** Being on the board counts as being at the lesson for a real student only: the script never marks
 *   attendance (96 R12).
 * - **Determinism.** Every random choice comes from one PRNG per lesson, seeded by the lesson id, and every delay
 *   is a timer of the mock clock: the same lesson on the same clock replays the same events.
 */
import type {
  ApplyBoardOpsResult,
  PresenceView,
  StrokeData,
  TextData,
  WhiteboardCall,
  WhiteboardConditionGroup,
  WhiteboardItem,
  WhiteboardMember,
  WhiteboardOp,
  WhiteboardRole,
  WhiteboardState,
} from "@/api/types";
import {
  WHITEBOARD_PEN_COLORS,
  canDrawOnSheet,
  itemBounds,
  newWhiteboardItemId,
  strokeBounds,
  thinStrokePoints,
  type Box,
} from "@/domain/whiteboard";
import { BOARD_CARD, BOARD_CARD_BASE_SIZE } from "@/domain/whiteboard-card";
import { ownSheets } from "@/domain/whiteboard-owners";
import { SHEET, SHEET_CELL, clampToSheet, placeCardOnSheet } from "@/domain/whiteboard-sheet";
import { getDictionary } from "@/i18n/get-dictionary";
import { format } from "@/lib/i18n/format";

import type { MockTimer } from "../clock";
import type { MockUser } from "../store/schema";
import type { BoardAccess } from "./board";
import type { MockCore } from "./core";
import type { MockQueries } from "./queries";

/** What the script may do — exactly what a real caller may (the functions of `rules/board.ts`). */
export type BoardScriptHost = {
  access(user: MockUser, lessonId: string): BoardAccess | null;
  /** The board's state (the row is created when missing, as the site's `loadWhiteboardState`). */
  state(lessonId: string): WhiteboardState;
  /** Items on the board now (removed ones excluded). */
  items(lessonId: string): WhiteboardItem[];
  applyOps(user: MockUser, lessonId: string, input: unknown): ApplyBoardOpsResult;
  sendLive(user: MockUser, lessonId: string, input: unknown): void;
  sendPresence(user: MockUser, lessonId: string, input: unknown): void;
  callStudents(user: MockUser, lessonId: string, input: unknown): void;
  /** Joins the presence list; returns the leave function. */
  join(lessonId: string, user: Pick<MockUser, "id" | "name">, as: Pick<WhiteboardMember, "clientId" | "role">): () => void;
  /** Whether any board item (any lesson, removed ones included) has this id. */
  hasItem(id: string): boolean;
  /** The numbers of the lesson with their conditions, in the order of «Условие на доску» (`getWhiteboardConditions`). */
  conditions(lessonId: string): WhiteboardConditionGroup[];
};

export interface MockBoardScript {
  /** A real viewer's stream opened: the fake of that lesson joins (once per lesson) and starts its scenes. */
  start(lessonId: string, viewer: MockUser): void;
  /** The fake of the lesson leaves (no-op when none runs). */
  stop(lessonId: string): void;
  stopAll(): void;
  /** A leader has called the students: to his sheet, or each to his own (`callStudents` of the board rules). */
  called(lessonId: string, to: WhiteboardCall): void;
  /** The fake participant of the lesson now, or null. */
  participant(lessonId: string): WhiteboardMember | null;
}

/** Timings of the script (mock clock). */
export const BOARD_SCRIPT_TIMINGS = {
  /** The first scene starts this long after the fake joined. */
  firstSceneMs: 1_200,
  /** Pause between two scenes: 4…8 s. */
  sceneGapMinMs: 4_000,
  sceneGapMaxMs: 8_000,
  /** A cursor event while moving (the site's `PRESENCE_INTERVAL_MS`). */
  cursorMs: 50,
  /** Every fourth cursor event of a walk carries the visible box (the site's `VIEW_INTERVAL_MS` = 200 ms). */
  viewEvery: 4,
  /** A live chunk (the site's `LIVE_INTERVAL_MS`). */
  liveMs: 30,
  /** Points (pairs) per live chunk — a hand writing at ~100 points per second; at most 20 by the spec. */
  livePointsPerChunk: 3,
  walkMinMs: 2_000,
  walkMaxMs: 3_000,
  /** Moving to where the next line or erase happens. */
  approachMs: 400,
  /** The two laser touches and the pause between them (1–2 s of laser in all). */
  laserTouchMs: [900, 700] as const,
  laserGapMs: 250,
  /** The fake stops drawing once it has this many items on the board. */
  maxOwnItems: 40,
  /** More scripted lines than this on the open sheet: the oldest of it is erased. */
  keepStrokes: 2,
  /** After a leader has turned the sheet: who was with him has come along before the call is heard. */
  callAfterTurnMs: 900,
  /** A quiet one says on which sheet he is, and then moves his pointer every 12…20 s. */
  quietFirstMs: 400,
  quietMinMs: 12_000,
  quietMaxMs: 20_000,
} as const;

/** After which round of scenes a leader of a group sends everybody to their own sheets, and after which he calls them to his (once a run each, R15). */
export const BOARD_SCRIPT_CALLS: Readonly<Record<number, WhiteboardCall>> = { 2: "own", 4: "teacher" };

/** Participants who have come beside the one that draws. */
const MAX_QUIET = 3;

/** Where a line may begin on the sheet: the shapes reach ~220 to the right and ~80 up and down of it. */
const ORIGINS = { minX: 60, maxX: 560, minY: 100, maxY: 1080 } as const;
/** How much of the sheet, at its full width, the fake has before its eyes. */
const SEEN_HEIGHT = 900;
/** Another place is tried this many times before a line may cross what is drawn. */
const FREE_PLACE_TRIES = 12;

/** The condition card as the site puts it (`putText`). */
const CARD = { x: SHEET_CELL * 2, y: SHEET_CELL, w: BOARD_CARD.width, size: BOARD_CARD_BASE_SIZE, color: "#1f2328" } as const;
/** Letters in a line of a card, roughly: the mock has no layout, and a card that is put a little lower covers nothing. */
const CARD_LINE_LETTERS = 60;

/** About how high a card is, board units (the screen measures it: `estimateBoardCardHeight`). */
function cardHeight(text: string): number {
  const lines = text.split("\n").filter((line) => line.trim().length > 0);
  // The number and the statement make one line.
  const joined = lines.length > 1 ? [`${lines[0]} ${lines[1]}`, ...lines.slice(2)] : lines;
  const rows = joined.reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / CARD_LINE_LETTERS)), 0);
  return rows * BOARD_CARD.lineHeight + Math.max(0, joined.length - 1) * BOARD_CARD.lineGap + BOARD_CARD.padding * 2;
}

/** The place of an item on the sheet; of a card by its text. */
function placeOf(item: WhiteboardItem): Box {
  const box = itemBounds(item);
  return item.kind === "TEXT" ? { ...box, maxY: Math.max(box.maxY, box.minY + cardHeight((item.data as TextData).text)) } : box;
}

const touches = (left: Box, right: Box, air: number): boolean =>
  left.minX < right.maxX + air && left.maxX > right.minX - air && left.minY < right.maxY + air && left.maxY > right.minY - air;

/** The clientId of the fake: `fake_<userId>` passes the site's `parseClientId` for every fixture id. */
export function boardScriptClientId(userId: string): string {
  const id = `fake_${userId}`.replace(/[^A-Za-z0-9_-]/g, "_");
  return id.length > 40 ? id.slice(0, 40) : id;
}

/** FNV-1a of a string: the seed of a lesson's PRNG. */
function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32: a small deterministic PRNG in [0, 1). */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const round1 = (value: number) => Math.round(value * 10) / 10;

type Point = { x: number; y: number };

/** The canned pen lines (~6, as the spec asks): a short formula-like scribble, an underline, an arrow, … */
const SHAPES: readonly ((origin: Point, rng: () => number) => number[])[] = [
  // A formula-like scribble.
  (o, rng) => {
    const points: number[] = [];
    for (let index = 0; index <= 60; index += 1) {
      const t = index / 60;
      points.push(o.x + 150 * t, o.y + 13 * Math.sin(t * 7 * Math.PI) + (rng() - 0.5) * 1.6);
    }
    return points;
  },
  // An underline.
  (o) => {
    const points: number[] = [];
    for (let index = 0; index <= 40; index += 1) {
      const t = index / 40;
      points.push(o.x + 220 * t, o.y + 3 * Math.sin(t * Math.PI));
    }
    return points;
  },
  // An arrow: the shaft, then both barbs from the tip.
  (o) => {
    const tip = { x: o.x + 150, y: o.y - 60 };
    const points: number[] = [];
    for (let index = 0; index <= 30; index += 1) {
      const t = index / 30;
      points.push(o.x + (tip.x - o.x) * t, o.y + (tip.y - o.y) * t);
    }
    const angle = Math.atan2(tip.y - o.y, tip.x - o.x);
    const barb = (turn: number) => ({ x: tip.x - 22 * Math.cos(angle + turn), y: tip.y - 22 * Math.sin(angle + turn) });
    const left = barb(0.5);
    const right = barb(-0.5);
    for (const [from, to] of [
      [tip, left],
      [left, tip],
      [tip, right],
    ] as const) {
      for (let index = 1; index <= 6; index += 1) {
        const t = index / 6;
        points.push(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
      }
    }
    return points;
  },
  // A loop around something.
  (o) => {
    const points: number[] = [];
    for (let index = 0; index <= 70; index += 1) {
      const angle = (index / 70) * 2.1 * Math.PI - Math.PI / 2;
      points.push(o.x + 60 + 64 * Math.cos(angle), o.y + 34 * Math.sin(angle));
    }
    return points;
  },
  // A check mark.
  (o) => {
    const points: number[] = [];
    for (let index = 0; index <= 12; index += 1) points.push(o.x + (25 * index) / 12, o.y + (30 * index) / 12);
    for (let index = 1; index <= 24; index += 1) points.push(o.x + 25 + (55 * index) / 24, o.y + 30 - (75 * index) / 24);
    return points;
  },
  // A «3».
  (o) => {
    const points: number[] = [];
    for (let index = 0; index <= 24; index += 1) {
      const angle = -Math.PI * 0.85 + (index / 24) * Math.PI * 1.35;
      points.push(o.x + 16 * Math.cos(angle), o.y - 16 + 16 * Math.sin(angle));
    }
    for (let index = 0; index <= 24; index += 1) {
      const angle = -Math.PI / 2 + (index / 24) * Math.PI * 1.35;
      points.push(o.x + 16 * Math.cos(angle), o.y + 16 + 16 * Math.sin(angle));
    }
    return points;
  },
];

type Scene = "walk" | "stroke" | "laser" | "card" | "erase";

/** The scenes of one round; the card (leader, once per board) and the erase (more than 4 lines) cut in. */
const CYCLE: readonly Scene[] = ["walk", "stroke", "laser", "walk", "stroke"];

type LiveDraft = { strokeId: string; page: number; nextSeq: number; color: string; width: number };

/** One who has come and only looks. */
type Quiet = { user: MockUser; clientId: string; x: number; y: number; leave: () => void; gone: boolean };

type Run = {
  lessonId: string;
  user: MockUser;
  role: WhiteboardRole;
  clientId: string;
  rng: () => number;
  timers: Set<MockTimer>;
  leave: () => void;
  x: number;
  y: number;
  page: number;
  /** Called to the leader, or on his own sheet (a student of a group). */
  called: WhiteboardCall;
  /** The scripted lines, oldest first. */
  strokes: string[];
  /** Scenes of `CYCLE` played. */
  scene: number;
  /** Rounds of `CYCLE` after which a leader has turned the sheet. */
  rounds: number;
  /** The leader's card scene has been played in this run (it may have had no card to put). */
  carded: boolean;
  /** Laser touch number (`LaserSegment.s`). */
  touch: number;
  /** The first line of the sheet before its eyes. */
  seenTop: number;
  quiet: Quiet[];
  /** The line being written now (cancelled when the run stops half-way). */
  live: LiveDraft | null;
  stopped: boolean;
};

export function createBoardScript(core: MockCore, deps: { q: MockQueries; host: BoardScriptHost }): MockBoardScript {
  const { store } = core;
  const { q, host } = deps;
  const T = BOARD_SCRIPT_TIMINGS;
  const runs = new Map<string, Run>();
  /** One PRNG per lesson for the client's lifetime: a second run of the same lesson continues the sequence. */
  const rngs = new Map<string, () => number>();

  // ───────────────────────────── plumbing ─────────────────────────────

  const after = (run: Run, delayMs: number, work: () => void): void => {
    const timer = core.clock.setTimeout(() => {
      run.timers.delete(timer);
      if (!run.stopped) work();
    }, delayMs);
    run.timers.add(timer);
  };

  /** A host call that may be refused (phase over, access lost, locked): false instead of an exception. */
  const attempt = (work: () => void): boolean => {
    try {
      work();
      return true;
    } catch {
      return false;
    }
  };

  /** `count` steps `intervalMs` apart (the first one now); `done(true)` after the last, `done(false)` on a failed step. */
  const steps = (run: Run, intervalMs: number, count: number, step: (index: number) => boolean, done: (completed: boolean) => void): void => {
    let index = 0;
    const tick = () => {
      if (!step(index)) return done(false);
      index += 1;
      if (index >= count) return done(true);
      after(run, intervalMs, tick);
    };
    tick();
  };

  const alive = (run: Run): boolean => {
    if (run.stopped || !store.controls.boardScript) return false;
    const user = store.users.get(run.user.id);
    const found = user ? host.access(user, run.lessonId) : null;
    return found !== null && found.phase === "open";
  };

  /** On which sheet he is: a student of a group on his own one until he is called, everybody else on the leader's. */
  const sheetOf = (run: Run, user: MockUser, role: WhiteboardRole): number => {
    const state = host.state(run.lessonId);
    const own = role === "student" && run.called === "own" ? ownSheets(state.owners, user.id)[0] : undefined;
    return own ?? state.teacherPage;
  };

  const syncPage = (run: Run): number => {
    const page = sheetOf(run, run.user, run.role);
    if (page !== run.page) run.seenTop = 0;
    run.page = page;
    return page;
  };

  /** The part of the sheet before its eyes (`view` — what «следить» follows): the full width, and still. */
  const viewBox = (run: Run): PresenceView => ({ minX: 0, minY: run.seenTop, maxX: SHEET.width, maxY: run.seenTop + SEEN_HEIGHT });

  /** The next place is not in sight: the sheet is scrolled to it, once. */
  const lookAt = (run: Run, box: Box): void => {
    if (box.minY >= run.seenTop && box.maxY <= run.seenTop + SEEN_HEIGHT) return;
    run.seenTop = round1(Math.min(SHEET.height - SEEN_HEIGHT, Math.max(0, box.minY - SEEN_HEIGHT / 3)));
  };

  /** What lies on the open sheet. */
  const taken = (run: Run): Box[] => host.items(run.lessonId).filter((item) => item.page === run.page).map(placeOf);

  const randomPoint = (run: Run): Point => ({
    x: round1(ORIGINS.minX + (ORIGINS.maxX - ORIGINS.minX) * run.rng()),
    y: round1(ORIGINS.minY + (ORIGINS.maxY - ORIGINS.minY) * run.rng()),
  });

  /** A point of the sheet; it comes into sight. */
  const pointIn = (run: Run): Point => {
    const point = randomPoint(run);
    lookAt(run, { minX: point.x, minY: point.y - 60, maxX: point.x, maxY: point.y + 60 });
    return point;
  };

  /** A line on free paper: the first of a few places where it touches nothing, else the last of them. It comes into sight. */
  const freeLine = (run: Run, shape: (origin: Point, rng: () => number) => number[]): number[] => {
    const others = taken(run);
    let points: number[] = [];
    for (let attemptNo = 0; attemptNo < FREE_PLACE_TRIES; attemptNo += 1) {
      points = shape(randomPoint(run), run.rng).map(round1);
      const box = strokeBounds(points);
      if (!others.some((other) => touches(box, other, SHEET_CELL / 2))) break;
    }
    lookAt(run, strokeBounds(points));
    return points;
  };

  /** His pointer never leaves the sheet: a curve of a walk may bend past its edge. */
  const sendCursor = (run: Run, extra: { page?: number; laser?: boolean; trail?: { s: number; p: number[] }[]; view?: PresenceView | null } = {}): boolean =>
    attempt(() => {
      const { x, y } = clampToSheet(run.x, run.y);
      host.sendPresence(run.user, run.lessonId, {
        clientId: run.clientId,
        page: extra.page ?? syncPage(run),
        x: round1(x),
        y: round1(y),
        laser: extra.laser ?? false,
        trail: extra.trail ?? [],
        view: extra.view ?? null,
      });
    });

  /** The fake's batch through the real `applyOps`; null when refused (phase over, locked, caps …). */
  const applyOps = (run: Run, ops: WhiteboardOp[]): ApplyBoardOpsResult | null => {
    try {
      return host.applyOps(run.user, run.lessonId, { clientId: run.clientId, ops });
    } catch {
      return null;
    }
  };

  const freshId = (run: Run): string => {
    let id = newWhiteboardItemId(run.rng);
    for (let tries = 0; tries < 10 && host.hasItem(id); tries += 1) id = newWhiteboardItemId(run.rng);
    return id;
  };

  const ownItems = (run: Run): WhiteboardItem[] => host.items(run.lessonId).filter((item) => item.authorId === run.user.id);

  /** Scripted lines still on the open sheet, oldest first. */
  const liveStrokes = (run: Run): string[] => {
    const pages = new Map(host.items(run.lessonId).map((item) => [item.id, item.page]));
    run.strokes = run.strokes.filter((id) => pages.has(id));
    return run.strokes.filter((id) => pages.get(id) === run.page);
  };

  const canDraw = (run: Run): boolean => canDrawOnSheet(run.role, run.user.id, host.state(run.lessonId), run.page) && ownItems(run).length < T.maxOwnItems;

  /** Moves the cursor along a soft curve; with `withView` every fourth event carries the visible box. */
  const move = (run: Run, target: Point, durationMs: number, withView: boolean, done: (completed: boolean) => void): void => {
    const from = { x: run.x, y: run.y };
    const bend = (run.rng() - 0.5) * 0.6;
    const control = { x: (from.x + target.x) / 2 - (target.y - from.y) * bend, y: (from.y + target.y) / 2 + (target.x - from.x) * bend };
    const count = Math.max(1, Math.round(durationMs / T.cursorMs));
    steps(
      run,
      T.cursorMs,
      count,
      (index) => {
        const t = (index + 1) / count;
        const e = t * t * (3 - 2 * t);
        run.x = (1 - e) * (1 - e) * from.x + 2 * (1 - e) * e * control.x + e * e * target.x;
        run.y = (1 - e) * (1 - e) * from.y + 2 * (1 - e) * e * control.y + e * e * target.y;
        return sendCursor(run, { view: withView && index % T.viewEvery === 0 ? viewBox(run) : null });
      },
      done,
    );
  };

  /** Drops the draft on the others' screens at once (a cancel chunk passes even while locked). */
  const cancelLive = (run: Run): void => {
    const draft = run.live;
    run.live = null;
    if (!draft) return;
    attempt(() =>
      host.sendLive(run.user, run.lessonId, {
        clientId: run.clientId,
        strokeId: draft.strokeId,
        page: draft.page,
        seq: draft.nextSeq,
        tool: "pen",
        color: draft.color,
        width: draft.width,
        points: [],
        cancel: true,
      }),
    );
  };

  // ───────────────────────────── scenes ─────────────────────────────

  const walk = (run: Run, done: () => void): void => {
    syncPage(run);
    const duration = T.walkMinMs + (T.walkMaxMs - T.walkMinMs) * run.rng();
    move(run, pointIn(run), duration, true, () => done());
  };

  const stroke = (run: Run, done: () => void): void => {
    const page = syncPage(run);
    const points = freeLine(run, SHAPES[Math.floor(run.rng() * SHAPES.length)] ?? SHAPES[0]!);
    const color = WHITEBOARD_PEN_COLORS[Math.floor(run.rng() * WHITEBOARD_PEN_COLORS.length)] ?? WHITEBOARD_PEN_COLORS[0];
    const width = run.rng() < 0.75 ? 4 : 2;
    const strokeId = freshId(run);

    const chunks: number[][] = [];
    const size = T.livePointsPerChunk * 2;
    for (let index = 0; index < points.length; index += size) chunks.push(points.slice(index, index + size));
    // Now and then two neighbouring chunks travel in the wrong order (the receiver's `acceptLiveChunk` sorts them).
    const order = chunks.map((_, index) => index);
    if (chunks.length >= 4 && run.rng() < 0.35) {
      const at = 1 + Math.floor(run.rng() * (chunks.length - 2));
      const first = order[at]!;
      order[at] = order[at + 1]!;
      order[at + 1] = first;
    }

    const write = () => {
      run.live = { strokeId, page, nextSeq: chunks.length, color, width };
      steps(
        run,
        T.liveMs,
        order.length,
        (index) => {
          const seq = order[index]!;
          const chunk = chunks[seq]!;
          const sent = attempt(() =>
            host.sendLive(run.user, run.lessonId, { clientId: run.clientId, strokeId, page, seq, tool: "pen", color, width, points: chunk }),
          );
          if (!sent) return false;
          // The name tag follows the pen.
          if (index % 2 === 1 && chunk.length >= 2) {
            run.x = chunk[chunk.length - 2]!;
            run.y = chunk[chunk.length - 1]!;
            sendCursor(run, { page });
          }
          return true;
        },
        (completed) => {
          if (!completed) {
            cancelLive(run);
            return done();
          }
          after(run, T.liveMs, () => {
            const data: StrokeData = { tool: "pen", color, width, points: thinStrokePoints(points, 0.6) };
            const result = applyOps(run, [{ type: "create", items: [{ id: strokeId, page, kind: "STROKE", data }] }]);
            // The finished line replaces the draft on the others' screens; a refused one is cancelled.
            if (result !== null && result.skipped === 0) {
              run.live = null;
              run.strokes.push(strokeId);
            } else {
              cancelLive(run);
            }
            done();
          });
        },
      );
    };

    move(run, { x: points[0]!, y: points[1]! }, T.approachMs, false, (completed) => (completed ? write() : done()));
  };

  const laser = (run: Run, done: () => void): void => {
    syncPage(run);
    const centre = pointIn(run);
    const [circleMs, zigzagMs] = T.laserTouchMs;
    const touch = (shape: (t: number) => Point, durationMs: number, next: (completed: boolean) => void) => {
      const s = run.touch;
      run.touch += 1;
      const count = Math.max(2, Math.round(durationMs / T.cursorMs));
      steps(
        run,
        T.cursorMs,
        count,
        (index) => {
          const point = shape(index / (count - 1));
          run.x = point.x;
          run.y = point.y;
          return sendCursor(run, { laser: true, trail: [{ s, p: [round1(point.x), round1(point.y)] }] });
        },
        next,
      );
    };
    const circle = (t: number): Point => ({ x: centre.x + 44 * Math.cos(t * 2 * Math.PI), y: centre.y + 30 * Math.sin(t * 2 * Math.PI) });
    const zigzag = (t: number): Point => ({ x: centre.x - 60 + 120 * t, y: centre.y + 56 + 8 * Math.sin(t * 6 * Math.PI) });
    move(run, circle(0), T.approachMs, false, (reached) => {
      if (!reached) return done();
      touch(circle, circleMs, (first) => {
        if (!first) return done();
        sendCursor(run);
        after(run, T.laserGapMs, () =>
          touch(zigzag, zigzagMs, (second) => {
            // The touch is over: a pointer without the laser, or the trail would hang on the others' screens (C4).
            if (second) sendCursor(run);
            done();
          }),
        );
      });
    });
  };

  /**
   * A leader puts the condition of the first number that has none on the board yet, of the pupil whose sheet is open first; no such number — a walk.
   */
  const card = (run: Run, done: () => void): void => {
    const page = syncPage(run);
    const items = host.items(run.lessonId);
    const onBoard = new Set(items.flatMap((item) => (item.kind === "TEXT" ? [(item.data as TextData).text.split("\n", 1)[0]?.trim() ?? ""] : [])));
    // The script writes in the school's language, whatever language the viewer reads.
    const sign = getDictionary("ru").common.numberSign;
    const owner = host.state(run.lessonId).owners[page]?.id;
    const next = host
      .conditions(run.lessonId)
      .sort((left, right) => Number(right.studentId === owner) - Number(left.studentId === owner))
      .flatMap((group) => group.items)
      .find((item) => item.conditionLatex && !onBoard.has(format(sign, { n: item.number })));
    if (!next) return walk(run, done);

    const text = `${format(sign, { n: next.number })}\n\n${next.conditionLatex}`;
    const box: Box = { minX: CARD.x, minY: CARD.y, maxX: CARD.x + CARD.w, maxY: CARD.y + cardHeight(text) };
    // On free paper from the first line it sees (the site's `placeCardOnSheet`).
    const data = placeCardOnSheet({ ...CARD, text, card: true }, box, taken(run), run.seenTop);
    lookAt(run, { minX: data.x, minY: data.y, maxX: data.x + CARD.w, maxY: data.y + (box.maxY - box.minY) });
    move(run, { x: data.x, y: data.y }, T.approachMs, false, (completed) => {
      if (completed) applyOps(run, [{ type: "create", items: [{ id: freshId(run), page, kind: "TEXT", data }] }]);
      done();
    });
  };

  const erase = (run: Run, done: () => void): void => {
    const oldest = liveStrokes(run)[0];
    const item = oldest ? host.items(run.lessonId).find((entry) => entry.id === oldest) : undefined;
    if (!oldest || !item) return done();
    const points = (item.data as StrokeData).points;
    lookAt(run, strokeBounds(points));
    move(run, { x: points[0] ?? run.x, y: points[1] ?? run.y }, T.approachMs, false, (completed) => {
      if (completed && applyOps(run, [{ type: "remove", ids: [oldest] }]) !== null) {
        run.strokes = run.strokes.filter((id) => id !== oldest);
      }
      done();
    });
  };

  /**
   * The card is laid once per board, not once per visit: a run ends with the last viewer, the board stays. Told by the
   * board's own rows, a card taken off again included, so it holds over a restart of the app too. The cards of the
   * fixtures (`wb_…`) are not the script's.
   */
  const hasOwnCard = (run: Run): boolean =>
    store.boardItems.by("lessonId", run.lessonId).some((row) => row.kind === "TEXT" && row.authorId === run.user.id && !row.id.startsWith("wb_"));

  const pickScene = (run: Run): Scene => {
    syncPage(run);
    const drawing = canDraw(run);
    if (drawing && liveStrokes(run).length > T.keepStrokes) return "erase";
    if (drawing && run.role === "leader" && run.scene >= 2 && !run.carded && !hasOwnCard(run)) {
      run.carded = true;
      return "card";
    }
    const next = CYCLE[run.scene % CYCLE.length] ?? "walk";
    run.scene += 1;
    return next === "stroke" && !drawing ? "walk" : next;
  };

  const SCENES: Record<Scene, (run: Run, done: () => void) => void> = { walk, stroke, laser, card, erase };

  /**
   * The round is over: a leader turns to the next sheet, like a teacher who goes from one to another, and in a group gathers the class once and sends it
   * away once. The turn is his real op, so whoever follows comes along.
   */
  const turnSheet = (run: Run): void => {
    if (run.role !== "leader" || Math.floor(run.scene / CYCLE.length) === run.rounds) return;
    run.rounds += 1;
    const { pageCount, teacherPage, owners } = host.state(run.lessonId);
    if (pageCount > 1) applyOps(run, [{ type: "state", teacherPage: (teacherPage + 1) % pageCount }]);
    syncPage(run);
    sendCursor(run, { view: viewBox(run) });
    const to = owners.some(Boolean) ? BOARD_SCRIPT_CALLS[run.rounds] : undefined;
    if (!to) return;
    after(run, T.callAfterTurnMs, () => attempt(() => host.callStudents(run.user, run.lessonId, { clientId: run.clientId, to, page: run.page })));
  };

  // ───────────────────────────── the quiet ones ─────────────────────────────

  /** He moves his pointer a little on his sheet: the others see him there, the list of sheets says where he is. */
  const showQuiet = (run: Run, quiet: Quiet): void => {
    const to = { x: quiet.x + (run.rng() - 0.5) * 120, y: quiet.y + (run.rng() - 0.5) * 120 };
    const point = clampToSheet(to.x, to.y);
    quiet.x = round1(point.x);
    quiet.y = round1(point.y);
    attempt(() =>
      host.sendPresence(quiet.user, run.lessonId, { clientId: quiet.clientId, page: sheetOf(run, quiet.user, "student"), x: quiet.x, y: quiet.y, laser: false, trail: [], view: null }),
    );
  };

  const leaveQuiet = (quiet: Quiet): void => {
    if (quiet.gone) return;
    quiet.gone = true;
    quiet.leave();
  };

  const watch = (run: Run, quiet: Quiet, delayMs: number): void =>
    after(run, delayMs, () => {
      if (quiet.gone) return;
      showQuiet(run, quiet);
      watch(run, quiet, T.quietMinMs + (T.quietMaxMs - T.quietMinMs) * run.rng());
    });

  function nextScene(run: Run): void {
    if (!alive(run)) return stopRun(run);
    const scene = pickScene(run);
    SCENES[scene](run, () => {
      if (run.stopped) return;
      turnSheet(run);
      const gap = T.sceneGapMinMs + (T.sceneGapMaxMs - T.sceneGapMinMs) * run.rng();
      after(run, gap, () => nextScene(run));
    });
  }

  function stopRun(run: Run): void {
    if (run.stopped) return;
    cancelLive(run);
    run.stopped = true;
    for (const timer of run.timers) timer.cancel();
    run.timers.clear();
    if (runs.get(run.lessonId) === run) runs.delete(run.lessonId);
    run.leave();
    run.quiet.forEach(leaveQuiet);
  }

  // ───────────────────────────── who joins ─────────────────────────────

  /**
   * The other person of the lesson the viewer sees on the board (never the viewer). A leader sees a student who has come, else one nobody has marked
   * as absent, else another leader: the one he had just marked «отсутствует» drew on the board (Игорь, rounds 3 and 10; the call does the same).
   */
  const pickFake = (lessonId: string, viewer: MockUser): MockUser | null => {
    const lesson = q.lesson(lessonId);
    if (!lesson) return null;
    const leaders = q
      .leaderIds(lesson)
      .map((id) => q.user(id))
      .filter((user): user is MockUser => user !== undefined && user.id !== viewer.id);
    const participants = q
      .participants(lessonId)
      .map((row) => ({ user: q.user(row.studentId), hasCome: row.joinedAt !== null || row.attendance === "PRESENT" || row.attendance === "LATE", isAway: row.attendance === "ABSENT" || row.attendance === "EXCUSED" }))
      .filter((entry): entry is typeof entry & { user: MockUser } => entry.user !== undefined && entry.user.id !== viewer.id);
    if (viewer.role === "STUDENT") return leaders[0] ?? participants[0]?.user ?? null;
    const expected = participants.filter((entry) => !entry.isAway);
    // SPEC-GAP: a lesson without participants is not covered by §3.6.6; another leader joins then.
    return (expected.find((entry) => entry.hasCome) ?? expected[0])?.user ?? leaders[0] ?? null;
  };

  /** Up to three more who have come: not the viewer, not the one that draws. */
  const pickQuiet = (lessonId: string, except: readonly string[]): MockUser[] =>
    q
      .participants(lessonId)
      .filter((row) => (row.joinedAt !== null || row.attendance === "PRESENT" || row.attendance === "LATE") && row.attendance !== "ABSENT" && row.attendance !== "EXCUSED")
      .flatMap((row) => q.user(row.studentId) ?? [])
      .filter((user) => !except.includes(user.id))
      .slice(0, MAX_QUIET);

  return {
    start(lessonId, viewer) {
      const running = runs.get(lessonId);
      if (running) {
        // A quiet one has come himself (another account of this device): he is not there twice.
        running.quiet.filter((quiet) => quiet.user.id === viewer.id).forEach(leaveQuiet);
        return;
      }
      const fake = pickFake(lessonId, viewer);
      const found = fake ? host.access(fake, lessonId) : null;
      if (!fake || !found || found.phase !== "open") return;
      let rng = rngs.get(lessonId);
      if (!rng) {
        rng = createRng(hashSeed(lessonId));
        rngs.set(lessonId, rng);
      }
      const clientId = boardScriptClientId(fake.id);
      const run: Run = {
        lessonId,
        user: fake,
        role: found.role,
        clientId,
        rng,
        timers: new Set(),
        leave: () => undefined,
        x: SHEET.width / 2,
        y: SEEN_HEIGHT / 2,
        page: 0,
        called: "own",
        strokes: [],
        scene: 0,
        rounds: 0,
        carded: false,
        touch: 0,
        seenTop: 0,
        quiet: [],
        live: null,
        stopped: false,
      };
      runs.set(lessonId, run);
      syncPage(run);
      run.leave = host.join(lessonId, fake, { clientId, role: found.role });
      pickQuiet(lessonId, [viewer.id, fake.id]).forEach((user, index) => {
        const quiet: Quiet = { user, clientId: boardScriptClientId(user.id), x: SHEET.width * 0.6, y: 320 + index * 160, leave: () => undefined, gone: false };
        quiet.leave = host.join(lessonId, user, { clientId: quiet.clientId, role: "student" });
        run.quiet.push(quiet);
        watch(run, quiet, T.quietFirstMs * (index + 1));
      });
      after(run, T.firstSceneMs, () => nextScene(run));
    },
    stop(lessonId) {
      const run = runs.get(lessonId);
      if (run) stopRun(run);
    },
    stopAll() {
      for (const run of [...runs.values()]) stopRun(run);
    },
    called(lessonId, to) {
      const run = runs.get(lessonId);
      if (!run) return;
      run.called = to;
      // They go at once, and the list of sheets shows it; the one that draws finishes his line first.
      for (const quiet of run.quiet) if (!quiet.gone) showQuiet(run, quiet);
    },
    participant(lessonId) {
      const run = runs.get(lessonId);
      return run ? { clientId: run.clientId, userId: run.user.id, name: run.user.name, role: run.role } : null;
    },
  };
}
