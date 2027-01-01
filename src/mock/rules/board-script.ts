/**
 * The scripted participant of the lesson whiteboard [MOBILE] (docs/spec/93-sync-whiteboard.md §3.6.6).
 *
 * The owner's rule for this sync: realtime is simulated by a scripted fake participant on the mock clock, so that
 * one device shows everything the site shows between two browsers — someone else's cursor with a name, a line
 * appearing while it is being written (live chunks, now and then one out of order), the finished line replacing
 * the draft, the laser, an erase, and (for a leader) a visible box that «следить» follows.
 *
 * - **Who.** When a real viewer's stream opens, ONE other person of that lesson joins (clientId `fake_<userId>`):
 *   for a student viewer the primary teacher, else the first co-teacher, else another participant; for a leader or
 *   developer viewer the first participant by name. Never the viewer himself. Listed in `presence` like a real
 *   member; it leaves when the last real stream of the lesson closes (or the Demo data switch is turned off).
 * - **Rules.** It goes through the very functions a real caller does (`BoardScriptHost` = the board rules: access,
 *   phase, caps, `canDrawOnWhiteboard`, the presence check). A student fake does not draw while the students are
 *   locked (its cursor keeps moving); nobody's fake draws past 40 own items; it never changes the state; it is
 *   always on the leader's page (`state.teacherPage`), like a following student.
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
  WhiteboardConditionGroup,
  WhiteboardItem,
  WhiteboardMember,
  WhiteboardOp,
  WhiteboardRole,
  WhiteboardState,
} from "@/api/types";
import {
  WHITEBOARD_PEN_COLORS,
  canDrawOnWhiteboard,
  itemBounds,
  newWhiteboardItemId,
  thinStrokePoints,
  unionBounds,
  type Box,
} from "@/domain/whiteboard";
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
  /** Joins the presence list; returns the leave function. */
  join(lessonId: string, member: WhiteboardMember): () => void;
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
  /** More scripted lines than this on the board: the oldest one is erased. */
  keepStrokes: 4,
} as const;

/** The condition card as the site puts it (`putText`), and how far under the page's content the script lays it. */
const CARD = { width: 560, size: 16, color: "#1f2328", gap: 48 } as const;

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
  /** The scripted lines, oldest first. */
  strokes: string[];
  /** Rounds of `CYCLE` played. */
  scene: number;
  /** The leader's card scene has been played in this run (it may have had no card to put). */
  carded: boolean;
  /** Laser touch number (`LaserSegment.s`). */
  touch: number;
  /** Phase of the slow pan of the visible box. */
  pan: number;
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

  const syncPage = (run: Run): number => {
    run.page = host.state(run.lessonId).teacherPage;
    return run.page;
  };

  /** Where the fake works: the content of its page (at least 1200 × 800 world units around its centre). */
  const workBox = (run: Run): Box => {
    const content = unionBounds(
      host
        .items(run.lessonId)
        .filter((item) => item.page === run.page)
        .map((item) => itemBounds(item)),
    );
    const centreX = content ? (content.minX + content.maxX) / 2 : 600;
    const centreY = content ? (content.minY + content.maxY) / 2 : 400;
    const halfWidth = Math.max(600, content ? (content.maxX - content.minX) / 2 + 40 : 0);
    const halfHeight = Math.max(400, content ? (content.maxY - content.minY) / 2 + 40 : 0);
    return { minX: centreX - halfWidth, minY: centreY - halfHeight, maxX: centreX + halfWidth, maxY: centreY + halfHeight };
  };

  /** A point in the inner part of the box (the shapes reach ~220 to the right and ~60 up / down). */
  const pointIn = (run: Run, box: Box): Point => {
    const width = box.maxX - box.minX;
    const height = box.maxY - box.minY;
    return { x: round1(box.minX + width * (0.15 + 0.5 * run.rng())), y: round1(box.minY + height * (0.2 + 0.6 * run.rng())) };
  };

  /** The visible box of the fake, panned slowly (`view` — what «следить» follows). */
  const viewBox = (run: Run): PresenceView => {
    const box = workBox(run);
    run.pan += 0.15;
    const dx = 48 * Math.sin(run.pan);
    const dy = 24 * Math.sin(run.pan * 0.6);
    return { minX: round1(box.minX + dx), minY: round1(box.minY + dy), maxX: round1(box.maxX + dx), maxY: round1(box.maxY + dy) };
  };

  const sendCursor = (run: Run, extra: { page?: number; laser?: boolean; trail?: { s: number; p: number[] }[]; view?: PresenceView | null } = {}): boolean =>
    attempt(() =>
      host.sendPresence(run.user, run.lessonId, {
        clientId: run.clientId,
        page: extra.page ?? syncPage(run),
        x: round1(run.x),
        y: round1(run.y),
        laser: extra.laser ?? false,
        trail: extra.trail ?? [],
        view: extra.view ?? null,
      }),
    );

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

  /** Scripted lines still on the board, oldest first. */
  const liveStrokes = (run: Run): string[] => {
    const present = new Set(host.items(run.lessonId).map((item) => item.id));
    run.strokes = run.strokes.filter((id) => present.has(id));
    return run.strokes;
  };

  const canDraw = (run: Run): boolean => canDrawOnWhiteboard(run.role, host.state(run.lessonId)) && ownItems(run).length < T.maxOwnItems;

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
    move(run, pointIn(run, workBox(run)), duration, true, () => done());
  };

  const stroke = (run: Run, done: () => void): void => {
    const page = syncPage(run);
    const origin = pointIn(run, workBox(run));
    const shape = SHAPES[Math.floor(run.rng() * SHAPES.length)] ?? SHAPES[0]!;
    const points = shape(origin, run.rng).map(round1);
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
    const centre = pointIn(run, workBox(run));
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

  /** A leader puts the condition of the first number that has none on the board yet; no such number — a walk. */
  const card = (run: Run, done: () => void): void => {
    const page = syncPage(run);
    const items = host.items(run.lessonId);
    const onBoard = new Set(items.flatMap((item) => (item.kind === "TEXT" ? [(item.data as TextData).text.split("\n", 1)[0]?.trim() ?? ""] : [])));
    // The script writes in the school's language, whatever language the viewer reads.
    const sign = getDictionary("ru").common.numberSign;
    const next = host
      .conditions(run.lessonId)
      .flatMap((group) => group.items)
      .find((item) => item.conditionLatex && !onBoard.has(format(sign, { n: item.number })));
    if (!next) return walk(run, done);

    // Below everything on the page, at its left edge: the card covers nothing.
    const content = unionBounds(items.filter((item) => item.page === page).map((item) => itemBounds(item)));
    const at = { x: Math.round(content?.minX ?? 80), y: Math.round((content?.maxY ?? 0) + CARD.gap) };
    move(run, at, T.approachMs, false, (completed) => {
      if (completed) {
        const data: TextData = { ...at, text: `${format(sign, { n: next.number })}\n\n${next.conditionLatex}`, color: CARD.color, size: CARD.size, card: true, w: CARD.width };
        applyOps(run, [{ type: "create", items: [{ id: freshId(run), page, kind: "TEXT", data }] }]);
      }
      done();
    });
  };

  const erase = (run: Run, done: () => void): void => {
    const oldest = liveStrokes(run)[0];
    const item = oldest ? host.items(run.lessonId).find((entry) => entry.id === oldest) : undefined;
    if (!oldest || !item) return done();
    const points = (item.data as StrokeData).points;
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

  function nextScene(run: Run): void {
    if (!alive(run)) return stopRun(run);
    const scene = pickScene(run);
    SCENES[scene](run, () => {
      if (run.stopped) return;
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

  return {
    start(lessonId, viewer) {
      if (runs.has(lessonId)) return;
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
        x: 0,
        y: 0,
        page: 0,
        strokes: [],
        scene: 0,
        carded: false,
        touch: 0,
        pan: 0,
        live: null,
        stopped: false,
      };
      runs.set(lessonId, run);
      syncPage(run);
      const box = workBox(run);
      run.x = round1((box.minX + box.maxX) / 2);
      run.y = round1((box.minY + box.maxY) / 2);
      run.leave = host.join(lessonId, { clientId, userId: fake.id, name: fake.name, role: found.role });
      after(run, T.firstSceneMs, () => nextScene(run));
    },
    stop(lessonId) {
      const run = runs.get(lessonId);
      if (run) stopRun(run);
    },
    stopAll() {
      for (const run of [...runs.values()]) stopRun(run);
    },
    participant(lessonId) {
      const run = runs.get(lessonId);
      return run ? { clientId: run.clientId, userId: run.user.id, name: run.user.name, role: run.role } : null;
    },
  };
}
