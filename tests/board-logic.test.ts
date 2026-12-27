// The lesson whiteboard's screen rules (docs/spec/93-sync-whiteboard.md §3.8, §6, 95-sync-whiteboard §6): the outbox batching
// and its pauses, the resync order, the connection dot and the banner, the closing timer, «Сдать», people and following, pen preferences,
// the phone's tool width, where «К занятию» leads, the condition card.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { WhiteboardConditionItem, WhiteboardMember } from "../src/api/types";
import { SCHOOL_ZONE } from "../src/domain/time-zone";
import { boardPdfTitle, type BoardLesson } from "../src/screens/board/board-pdf-title";
import { WHITEBOARD_HIGHLIGHTER_COLORS, WHITEBOARD_PEN_COLORS, WHITEBOARD_PEN_WIDTHS, type StrokeData, type WhiteboardItem } from "../src/domain/whiteboard";
import {
  BATCH_MAX_POINTS,
  DEFAULT_PEN_PREFS,
  MAX_UNDO,
  OPS_PER_REQUEST,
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
  hasWayBack,
  initialFollow,
  latestFollowedView,
  lessonConditions,
  mergeOps,
  onlinePeople,
  pageCounter,
  pageItemsOf,
  parsePenPrefs,
  pushBounded,
  queueWithUpdate,
  resyncItems,
  saveRetryDelay,
  shouldRefetchAfterAway,
  submitWindowOpen,
  toolButtonWidth,
  topicFiles,
  type ClientOp,
  type LastView,
} from "../src/screens/board/board-logic";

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
      { id: "t", page: 0, kind: "TEXT", authorId: "u1", data: { x: 0, y: 0, text: "x", color: "#1f2328", size: 16, card: true }, createdAt: "2026-12-21T08:00:00.000Z" } satisfies WhiteboardItem,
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

  it("shows one banner: why it closed, then the board was not read, then locked (a student), then offline", () => {
    const base = { closeReason: null, snapshotFailing: false, role: "student" as const, state: { studentsLocked: true }, connection: "offline" as const, online: true, waiting: false };
    assert.deepEqual(boardBanner({ ...base, closeReason: "cancelled", snapshotFailing: true }), { kind: "closed", reason: "cancelled" });
    assert.deepEqual(boardBanner({ ...base, snapshotFailing: true, connection: "live" }), { kind: "snapshotFailed" });
    // Without a connection it is the connection that matters.
    assert.deepEqual(boardBanner({ ...base, snapshotFailing: true }), { kind: "locked" });
    assert.deepEqual(boardBanner({ ...base, snapshotFailing: true, role: "leader" }), { kind: "offline" });
    assert.deepEqual(boardBanner(base), { kind: "locked" });
    assert.deepEqual(boardBanner({ ...base, role: "leader" }), { kind: "offline" });
    assert.equal(boardBanner({ ...base, role: "leader", connection: "live" }), null);
  });

  it("without the internet says only what the strip of the app does not: that the drawn is going to be sent (round 5)", () => {
    const base = { closeReason: null, snapshotFailing: false, role: "student" as const, state: { studentsLocked: false }, connection: "offline" as const, online: false, waiting: false };
    assert.equal(boardBanner(base), null);
    assert.deepEqual(boardBanner({ ...base, waiting: true }), { kind: "queued" });
    // The stream may not know yet that it has dropped, and the read of the board has failed already.
    assert.equal(boardBanner({ ...base, connection: "connecting", snapshotFailing: true }), null);
    // The internet is there and the server of the board is silent: the site's words, whatever waits.
    assert.deepEqual(boardBanner({ ...base, online: true, waiting: true }), { kind: "offline" });
  });

  it("waits 2, 4, 8 and then 15 s between failed saves", () => {
    assert.deepEqual([0, 1, 2, 3, 4, 20].map(saveRetryDelay), [2000, 4000, 8000, 15_000, 15_000, 15_000]);
  });

  it("«Сдать» is there from the opening to the closing of the lesson for solutions", () => {
    const window = { opensAt: "2026-12-21T09:55:00.000Z", closesAt: "2026-12-21T11:20:00.000Z" };
    assert.equal(submitWindowOpen(window, Date.parse("2026-12-21T09:54:59.999Z")), false);
    assert.equal(submitWindowOpen(window, Date.parse("2026-12-21T09:55:00.000Z")), true);
    assert.equal(submitWindowOpen(window, Date.parse("2026-12-21T11:19:59.999Z")), true);
    assert.equal(submitWindowOpen(window, Date.parse("2026-12-21T11:20:00.000Z")), false);
    assert.equal(submitWindowOpen(null, Date.parse("2026-12-21T10:00:00.000Z")), false);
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
    // The row of the board: the island's padding 8 and 2 between the buttons; the window without 8 on each side.
    const width = (window: number, count: number) => toolButtonWidth(window - 16, count, 8 + 2 * (count - 1));
    // Eight tools of a student; nine — a leader's, or a student's with «Сдать».
    assert.deepEqual([width(375, 8), width(375, 9)], [36, 36]);
    assert.deepEqual([width(390, 8), width(390, 9)], [44, 36]);
    assert.deepEqual([width(430, 9), width(440, 9)], [36, 44]);
    assert.equal(width(360, 9), 35);
    assert.equal(width(280, 9), 32);
    assert.equal(toolButtonWidth(1000, 9, 24), 44);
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

  it("lists every number of the lesson once, in the order of the sets, and a file of a topic once", () => {
    const file = (id: string, mimeType = "application/pdf") => ({ id, originalName: `${id}.pdf`, mimeType, size: 1 });
    const item = (id: string, number: string, patch: Partial<WhiteboardConditionItem> = {}): WhiteboardConditionItem => ({ id, number, topicTitle: "Логарифмы", conditionLatex: "$x$", homeworkFile: file("logs"), ...patch });
    const items = lessonConditions([
      { studentName: "Артём", items: [item("a1", "010204"), item("a2", "010203", { conditionLatex: null, homeworkFile: null })] },
      { studentName: "Полина", items: [item("p1", "010203"), item("p2", "010205"), item("p3", "010204")] },
    ]);
    assert.deepEqual(items.map((entry) => [entry.id, entry.number, entry.conditionLatex]), [["a1", "010204", "$x$"], ["a2", "010203", "$x$"], ["p2", "010205", "$x$"]]);
    assert.deepEqual(topicFiles(items).map((entry) => entry.homeworkFile?.id), ["logs"]);
    assert.deepEqual(topicFiles([item("d", "1", { homeworkFile: file("doc", "application/msword") }), item("e", "2", { homeworkFile: file("pic", "image/png") })]).map((entry) => entry.id), ["e"]);
    assert.deepEqual(lessonConditions([]), []);
  });

  it("the way back to the teacher is there for a pupil who has moved the board himself, while the teacher is on it", () => {
    const members = [{ role: "leader" as const }, { role: "student" as const }];
    assert.equal(hasWayBack({ role: "student", following: null, members }), true);
    assert.equal(hasWayBack({ role: "student", following: "leaders", members }), false);
    // Somebody else is followed: that has a bar of its own.
    assert.equal(hasWayBack({ role: "student", following: "artem", members }), false);
    assert.equal(hasWayBack({ role: "student", following: null, members: members.slice(1) }), false);
    assert.equal(hasWayBack({ role: "leader", following: null, members }), false);
  });

  it("offers a picture file to the board and a PDF to the viewer", () => {
    assert.equal(conditionFileKind("image/png"), "image");
    assert.equal(conditionFileKind("image/jpeg"), "image");
    assert.equal(conditionFileKind("application/pdf"), "pdf");
    assert.equal(conditionFileKind("application/vnd.openxmlformats-officedocument.wordprocessingml.document"), null);
    assert.equal(conditionFileKind(null), null);
  });
});

describe("the title of a board's PDF (round 5)", () => {
  const lesson = (patch: Partial<BoardLesson>): BoardLesson => ({ startsAt: "2026-12-27T13:05:00.000Z", autoTitle: false, nameNearTime: "Математика", topics: [], students: [], ...patch });
  const title = (patch: Partial<BoardLesson>) => boardPdfTitle(lesson(patch), "{topic} и ещё {n}", "ru", SCHOOL_ZONE).replaceAll("\u00a0", " ");

  it("the day first, then the topic: of a name in two parts the second, in place of «Математика» what it was about", () => {
    assert.equal(title({ nameNearTime: "Открытое занятие · Логарифмические уравнения" }), "27 дек., 16:05 · Логарифмические уравнения");
    assert.equal(title({ autoTitle: true, topics: ["Производная"] }), "27 дек., 16:05 · Производная");
    assert.equal(title({ autoTitle: true, topics: ["Производная", "Логарифмы"] }), "27 дек., 16:05 · Производная и ещё 1");
    assert.equal(title({ nameNearTime: "Разбор пробника", topics: ["Производная"] }), "27 дек., 16:05 · Разбор пробника");
  });

  it("for the staff an automatic name gives way to the only student; without a time there is only the name", () => {
    assert.equal(title({ autoTitle: true, students: ["Кирилл Зайцев"] }), "27 дек., 16:05 · Кирилл Зайцев");
    assert.equal(title({ autoTitle: true, students: ["Кирилл Зайцев", "Вера Гришина"] }), "27 дек., 16:05 · Математика");
    assert.equal(title({ startsAt: null }), "Математика");
  });
});
