// The lesson whiteboard's screen rules (docs/spec/93-sync-whiteboard.md §3.8, §6): the outbox batching, the
// resync order, the connection dot and the banner, the closing timer, people and following, pen preferences,
// the phone's tool width, where «К занятию» leads, the condition card and the width of a text with a formula.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { WhiteboardMember } from "../src/api/types";
import { WHITEBOARD_HIGHLIGHTER_COLORS, WHITEBOARD_PEN_COLORS, WHITEBOARD_PEN_WIDTHS, type StrokeData, type WhiteboardItem } from "../src/domain/whiteboard";
import {
  BATCH_MAX_POINTS,
  DEFAULT_PEN_PREFS,
  MAX_UNDO,
  OPS_PER_REQUEST,
  TEXT_MAX_WIDTH,
  avatarRow,
  batchTake,
  boardBackLink,
  boardBanner,
  boardLayout,
  closingDelay,
  conditionCardText,
  conditionFileKind,
  connectionOf,
  followAfterMembers,
  followsMember,
  groupScaleFactor,
  initialFollow,
  latestFollowedView,
  mergeOps,
  onlinePeople,
  pageCounter,
  pageItemsOf,
  parsePenPrefs,
  pushBounded,
  queueWithUpdate,
  resyncItems,
  shouldRefetchAfterAway,
  toolButtonWidth,
  type ClientOp,
  type LastView,
} from "../src/screens/board/board-logic";
import { boardTextWidth } from "../src/screens/board/board-text-width";

function stroke(id: string, points = 2, page = 0, createdAt = "2026-12-21T10:00:00.000Z"): WhiteboardItem {
  const data: StrokeData = { tool: "pen", color: "#1f2328", width: 4, points: Array.from({ length: points * 2 }, (_, index) => index) };
  return { id, page, kind: "STROKE", authorId: "u1", data, createdAt };
}

function create(id: string, points = 2): ClientOp {
  const item = stroke(id, points);
  return { type: "create", items: [{ id, page: 0, kind: "STROKE", data: item.data as StrokeData }] };
}

const member = (clientId: string, userId: string, role: "leader" | "student" = "student", name = userId): WhiteboardMember => ({ clientId, userId, name, role });

describe("board outbox", () => {
  it("glues consecutive creates, never across another op and never above 150 items", () => {
    const merged = mergeOps([create("a"), create("b"), { type: "remove", ids: ["x"] }, create("c")]);
    assert.equal(merged.length, 3);
    assert.deepEqual(
      merged.map((op) => op.type),
      ["create", "remove", "create"],
    );
    assert.deepEqual(
      (merged[0] as Extract<ClientOp, { type: "create" }>).items.map((item) => item.id),
      ["a", "b"],
    );
    const many = Array.from({ length: OPS_PER_REQUEST + 1 }, (_, index) => create(`s${index}`));
    const glued = mergeOps(many);
    assert.equal(glued.length, 2);
    assert.equal((glued[0] as Extract<ClientOp, { type: "create" }>).items.length, OPS_PER_REQUEST);
  });

  it("takes at most 150 ops and 25 000 points per request, and always at least one", () => {
    const queue = Array.from({ length: 200 }, (_, index) => create(`s${index}`));
    assert.equal(batchTake(queue), OPS_PER_REQUEST);
    const heavy = [create("big", BATCH_MAX_POINTS - 10), create("next", 20), create("later", 1)];
    assert.equal(batchTake(heavy), 1);
    assert.equal(batchTake([create("huge", BATCH_MAX_POINTS + 5)]), 1);
    assert.equal(batchTake([]), 0);
  });

  it("collapses updates of one item to the newest, at the end of the queue", () => {
    const first: ClientOp = { type: "update", id: "a", data: { x: 1, y: 1, w: 2, h: 2 } };
    const other: ClientOp = { type: "update", id: "b", data: { x: 5, y: 5, w: 2, h: 2 } };
    const next = queueWithUpdate([first, other], { type: "update", id: "a", data: { x: 9, y: 9, w: 2, h: 2 } });
    assert.equal(next.length, 2);
    assert.equal((next[0] as Extract<ClientOp, { type: "update" }>).id, "b");
    assert.deepEqual((next[1] as Extract<ClientOp, { type: "update" }>).data, { x: 9, y: 9, w: 2, h: 2 });
  });

  it("keeps the last 100 undo entries", () => {
    let stack: number[] = [];
    for (let index = 0; index < MAX_UNDO + 5; index += 1) stack = pushBounded(stack, index);
    assert.equal(stack.length, MAX_UNDO);
    assert.equal(stack[0], 5);
    assert.equal(stack[stack.length - 1], MAX_UNDO + 4);
  });
});

describe("board resync", () => {
  it("lays the own unconfirmed edits over the snapshot and the events buffered during the read", () => {
    const snapshot = [stroke("a"), stroke("b"), stroke("c")];
    const ownNew = stroke("mine");
    const local = new Map([["mine", ownNew]]);
    const result = resyncItems({
      snapshot,
      buffered: [{ items: [stroke("d")], removed: ["c"] }],
      local,
      pendingCreate: new Set(["mine"]),
      pendingRemove: new Set(["b"]),
      pendingUpdate: new Map([["a", { tool: "pen", color: "#e03131", width: 4, points: [0, 0, 1, 1] }]]),
    });
    assert.deepEqual([...result.keys()].sort(), ["a", "d", "mine"]);
    assert.equal((result.get("a")?.data as StrokeData).color, "#e03131");
  });

  it("sorts a page's items by creation time, then by id, and splits them by kind", () => {
    const items = [
      stroke("z", 2, 0, "2026-12-21T10:00:00.000Z"),
      stroke("a", 2, 0, "2026-12-21T10:00:00.000Z"),
      stroke("early", 2, 0, "2026-12-21T09:00:00.000Z"),
      stroke("other-page", 2, 1),
      { id: "t", page: 0, kind: "TEXT", authorId: "u1", data: { x: 0, y: 0, text: "x", color: "#1f2328", size: 16 }, createdAt: "2026-12-21T08:00:00.000Z" } satisfies WhiteboardItem,
    ];
    const page = pageItemsOf(items, 0);
    assert.deepEqual(
      page.strokes.map((item) => item.id),
      ["early", "a", "z"],
    );
    assert.deepEqual(
      page.texts.map((item) => item.id),
      ["t"],
    );
    assert.equal(page.images.length, 0);
  });
});

describe("board connection, banner and closing", () => {
  it("maps the stream state to the dot", () => {
    assert.equal(connectionOf({ status: "open", connectedAt: "2026-12-21T10:00:00.000Z" }), "live");
    assert.equal(connectionOf({ status: "connecting" }), "connecting");
    assert.equal(connectionOf({ status: "refused", code: "rateLimited", retryAt: "2026-12-21T10:00:05.000Z" }), "offline");
  });

  it("shows one banner: closed, then locked (a student), then offline", () => {
    const locked = { studentsLocked: true };
    assert.equal(boardBanner({ closed: true, role: "student", state: locked, connection: "offline" }), "closedNow");
    assert.equal(boardBanner({ closed: false, role: "student", state: locked, connection: "offline" }), "locked");
    assert.equal(boardBanner({ closed: false, role: "leader", state: locked, connection: "offline" }), "offline");
    assert.equal(boardBanner({ closed: false, role: "leader", state: locked, connection: "live" }), null);
  });

  it("closes by the server's clock", () => {
    // The server is 60 s ahead of the device: the board closes 60 s earlier by the device clock.
    const receivedAt = Date.parse("2026-12-21T10:00:00.000Z");
    const serverNow = "2026-12-21T10:01:00.000Z";
    assert.equal(closingDelay("2026-12-21T10:11:00.000Z", serverNow, receivedAt, receivedAt), 10 * 60_000);
    assert.equal(closingDelay("2026-12-21T10:00:30.000Z", serverNow, receivedAt, receivedAt), 0);
    assert.equal(closingDelay(null, serverNow, receivedAt, receivedAt), null);
    assert.ok((closingDelay("2027-12-21T10:00:00.000Z", serverNow, receivedAt, receivedAt) ?? 0) <= 2_147_483_000);
  });

  it("reads the board again after more than 30 minutes away", () => {
    assert.equal(shouldRefetchAfterAway(30 * 60_000), false);
    assert.equal(shouldRefetchAfterAway(30 * 60_000 + 1), true);
  });
});

describe("board people and following", () => {
  it("lists a person once, oneself first", () => {
    const people = onlinePeople([member("c1", "u2", "student", "Артём"), member("c2", "me", "leader", "Анна"), member("c3", "u2", "student", "Артём")], "me");
    assert.deepEqual(
      people.map((person) => [person.userId, person.self]),
      [
        ["me", true],
        ["u2", false],
      ],
    );
  });

  it("shows four avatars and «+N»", () => {
    assert.deepEqual(avatarRow([1, 2, 3, 4, 5, 6]), { shown: [1, 2, 3, 4], extra: 2 });
    assert.deepEqual(avatarRow([1, 2]), { shown: [1, 2], extra: 0 });
  });

  it("starts a student on the leaders and a leader on nobody; a member leaving resets it", () => {
    assert.equal(initialFollow("student"), "leaders");
    assert.equal(initialFollow("leader"), null);
    const members = [member("c1", "u2")];
    assert.equal(followAfterMembers("u2", members, "student"), "u2");
    assert.equal(followAfterMembers("u3", members, "student"), "leaders");
    assert.equal(followAfterMembers("u3", members, "leader"), null);
    assert.equal(followAfterMembers("leaders", [], "student"), "leaders");
  });

  it("follows the newest view of the followed people", () => {
    const view = { minX: 0, minY: 0, maxX: 10, maxY: 10 };
    const views = new Map<string, LastView>([
      ["t1", { view, page: 0, leader: true, at: 1 }],
      ["t2", { view, page: 1, leader: true, at: 5 }],
      ["s1", { view, page: 2, leader: false, at: 9 }],
    ]);
    assert.equal(latestFollowedView(views, "leaders")?.page, 1);
    assert.equal(latestFollowedView(views, "s1")?.page, 2);
    assert.equal(latestFollowedView(views, null), null);
    assert.equal(followsMember("leaders", { userId: "t1", role: "leader" }), true);
    assert.equal(followsMember("leaders", { userId: "s1", role: "student" }), false);
    assert.equal(followsMember("s1", { userId: "s1", role: "student" }), true);
  });
});

describe("board pen preferences", () => {
  it("keeps only the board's colours and widths", () => {
    assert.deepEqual(parsePenPrefs(null), DEFAULT_PEN_PREFS);
    assert.deepEqual(parsePenPrefs("{not json"), DEFAULT_PEN_PREFS);
    const saved = parsePenPrefs(JSON.stringify({ penColor: WHITEBOARD_PEN_COLORS[2], penWidth: WHITEBOARD_PEN_WIDTHS[2], highlighterColor: "#000000", highlighterWidth: 999 }));
    assert.equal(saved.penColor, WHITEBOARD_PEN_COLORS[2]);
    assert.equal(saved.penWidth, WHITEBOARD_PEN_WIDTHS[2]);
    assert.equal(saved.highlighterColor, WHITEBOARD_HIGHLIGHTER_COLORS[0]);
    assert.equal(saved.highlighterWidth, DEFAULT_PEN_PREFS.highlighterWidth);
    assert.equal(DEFAULT_PEN_PREFS.penColor, "#1f2328");
    assert.equal(DEFAULT_PEN_PREFS.penWidth, 4);
  });
});

describe("board layout and navigation", () => {
  it("keeps 44-pt tools when they fit, else 36, else as narrow as needed but never under 32", () => {
    assert.equal(toolButtonWidth(1000, 10, 26), 44);
    assert.equal(toolButtonWidth(374, 10, 26), 34);
    assert.equal(toolButtonWidth(390, 10, 26), 36);
    assert.equal(toolButtonWidth(300, 10, 26), 32);
    assert.equal(toolButtonWidth(420, 9, 24), 44);
  });

  it("folds leader actions and zoom into «⋯» on a phone and a narrow tablet", () => {
    assert.deepEqual(boardLayout(390, false), { phone: true, compact: true, keptUntil: false });
    assert.deepEqual(boardLayout(820, true), { phone: false, compact: true, keptUntil: false });
    assert.deepEqual(boardLayout(1024, true), { phone: false, compact: false, keptUntil: false });
    assert.deepEqual(boardLayout(1366, true), { phone: false, compact: false, keptUntil: true });
  });

  it("leads «К занятию» to the student's lesson tab or the staff's lesson card", () => {
    assert.deepEqual(boardBackLink("STUDENT", "les_live"), { screen: "student.lesson" });
    assert.deepEqual(boardBackLink("TEACHER", "les_live"), { screen: "planner.lessonBoard", lessonId: "les_live" });
    assert.deepEqual(boardBackLink("DEVELOPER", "les_live"), { screen: "planner.lessonBoard", lessonId: "les_live" });
  });

  it("counts pages from one", () => {
    assert.deepEqual(pageCounter(0, 3), { n: 1, total: 3 });
    assert.deepEqual(pageCounter(0, 0), { n: 1, total: 1 });
  });
});

describe("board selection, conditions and texts", () => {
  it("scales a group by the larger ratio, never below 0.05", () => {
    assert.equal(groupScaleFactor({ x: 20, y: 15 }, { x: 0, y: 0 }, { width: 10, height: 10 }), 2);
    assert.equal(groupScaleFactor({ x: -50, y: -50 }, { x: 0, y: 0 }, { width: 10, height: 10 }), 0.05);
  });

  it("writes a condition card as «№ n», an empty line and the statement", () => {
    assert.equal(conditionCardText("№ 5", "x^2 = 4"), "№ 5\n\nx^2 = 4");
    assert.equal(conditionCardText("№ 5", null), "№ 5");
  });

  it("offers a picture file to the board and a PDF to the viewer", () => {
    assert.equal(conditionFileKind("image/png"), "image");
    assert.equal(conditionFileKind("image/jpeg"), "image");
    assert.equal(conditionFileKind("application/pdf"), "pdf");
    assert.equal(conditionFileKind("application/vnd.openxmlformats-officedocument.wordprocessingml.document"), null);
    assert.equal(conditionFileKind(null), null);
  });

  it("estimates a formula text's width from its widest line by KaTeX's metrics, within the board's limits", () => {
    const short = boardTextWidth("$x$", 22);
    assert.equal(short, 44);
    const formula = boardTextWidth("$\\log_2 8 = 3$", 22);
    assert.ok(formula > 44 && formula < 200, String(formula));
    assert.ok(boardTextWidth("first\nmuch longer second line", 16) > boardTextWidth("first", 16));
    assert.equal(boardTextWidth("x".repeat(500), 48), TEXT_MAX_WIDTH);

    // Widths KaTeX lays these out at, size 22 (measured in Chromium with the app's CSS and Onest Medium): the
    // estimate never falls short (a formula would break mid-equation) and stays within a quarter above.
    const measured: [string, number][] = [
      ["Корни: $x^2-5x+6=0 \\Rightarrow x_1=2,\\ x_2=3$", 469],
      ["$\\log_2 (x+1) = 3 \\Leftrightarrow x+1 = 8$", 327],
      ["$\\frac{1}{2} + \\frac{1}{3} = \\frac{5}{6}$", 116],
      ["$x_{1,2} = \\frac{-b \\pm \\sqrt{D}}{2a}$", 151],
      ["$(x-2)(x-3) \\geq 0 \\iff x \\in (-\\infty; 2] \\cup [3; +\\infty)$", 550],
      ["$$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$", 157],
      ["Найдите $f'(x)$, если $f(x) = 3x^3 - 2x + 1$", 457],
      ["$\\left(\\frac{1}{2}\\right)^x > 4$", 101],
      ["$\\vec{a} \\cdot \\vec{b} = |\\vec a| |\\vec b| \\cos\\varphi$", 198],
      ["$1000 \\cdot 1{,}05^{3} \\approx 1157{,}63$", 254],
      ["$MMMM WWWW$", 231],
      ["$f(x) = \\begin{cases} x, & x \\ge 0 \\\\ -x, & x < 0 \\end{cases}$", 246],
      ["Длина окружности $C = 2\\pi R$, площадь круга $S = \\pi R^2$", 592],
      ["$\\overrightarrow{AB} + \\overrightarrow{BC} = \\overrightarrow{AC}$", 193],
    ];
    for (const [text, width] of measured) {
      const estimate = boardTextWidth(text, 22);
      assert.ok(estimate >= width && estimate <= width * 1.25, `${text}: ${estimate} for ${width}`);
    }
    // Malformed TeX still gives a width.
    for (const broken of ["$\\frac{1$", "$x^$", "$\\left($", "$\\begin{cases}$", "$}}}{{$", "$\\$"]) {
      assert.ok(Number.isFinite(boardTextWidth(broken, 22)), broken);
    }
  });
});
