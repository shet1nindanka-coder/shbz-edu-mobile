// The board mock: «Сдать решение» (`board.submitRegion`, 95-sync-whiteboard A1; 96 R13, R14) — which number the framed
// area is, what the picture holds, every refusal in the site's order, and that the rest is the ordinary hand-in.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { SubmitBoardRegionResult, WhiteboardBox, WhiteboardItem } from "../src/api/types";
import type { MockBoardRegionRequest } from "../src/mock/rules/board";
import { boardRegionRequest, identifyBoardNumber } from "../src/mock/rules/board-identify";
import type { TestMock } from "../src/mock/testing";
import { ID, LIVE, LOGIN, as, boardMock, flush, record } from "./mock-board-support";

async function rejectsWith(promise: Promise<unknown>, code: string, status?: number): Promise<ApiError> {
  let caught: unknown;
  await assert.rejects(promise, (error: unknown) => {
    caught = error;
    assert.ok(error instanceof ApiError, `expected an ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    if (status !== undefined) assert.equal(error.status, status);
    return true;
  });
  return caught as ApiError;
}

const SHARE = "api:lesson-checks:student-day";
const BUDGET = "api:lesson-checks:global";
const hits = (mock: TestMock, scope: string, identifier: string) => mock.store.limiterBuckets.get(`${scope}|${identifier}`)?.hits ?? 0;

/** Полина's sheet and Артём's (101-sync-contract §11); what is shared is sheet 1. */
const POLINA_SHEET = 3;
const ARTEM_SHEET = 1;
/** The card «№ 010205» with Полина's two lines under it; the lines alone; Артём's own line. */
const CARD_AND_LINES: WhiteboardBox = { minX: 20, minY: 0, maxX: 660, maxY: 220 };
const LINES: WhiteboardBox = { minX: 50, minY: 125, maxX: 300, maxY: 205 };
const ARTEM_LINE: WhiteboardBox = { minX: 50, minY: 130, maxX: 130, maxY: 170 };
const EMPTY: WhiteboardBox = { minX: 700, minY: 900, maxX: 820, maxY: 1100 };

const itemId = (mock: TestMock, studentId: string, label: string): string => {
  const participant = mock.ctx.q.participantOf(LIVE, studentId);
  const item = mock.ctx.q.items(participant!.id).find((row) => mock.ctx.q.number(row.homeworkNumberId)?.number === label);
  assert.ok(item, `${label} of ${studentId}`);
  return item.id;
};
const submissionsOf = (mock: TestMock, item: string) => mock.store.submissions.by("itemId", item).length;

function submitted(result: SubmitBoardRegionResult): Extract<SubmitBoardRegionResult, { status: "submitted" }> {
  assert.equal(result.status, "submitted");
  return result as Extract<SubmitBoardRegionResult, { status: "submitted" }>;
}

describe("submitRegion: which number it is", () => {
  it("one number left: any frame goes there, and no AI is asked", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const artem = itemId(mock, ID.artem, "010213");
    // The extra part: № 010212 is being checked, only № 010213 can be handed in.
    const result = submitted(await mock.api.board.submitRegion(LIVE, { page: ARTEM_SHEET, box: ARTEM_LINE }));
    assert.equal(result.number, "010213");
    assert.equal(result.identified, true);
    assert.equal(result.submission.itemId, artem);
    assert.equal(result.submission.status, "PENDING");
    assert.equal(result.submission.checkSkipped, false);
    // One slot: the check itself.
    assert.equal(hits(mock, SHARE, ID.artem), 1);
    assert.equal(hits(mock, BUDGET, "global"), 1);
  });

  it("several numbers and one card in the frame: that number, for one more AI call", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.polina);
    const result = submitted(await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: CARD_AND_LINES }));
    assert.equal(result.number, "010205");
    assert.equal(result.identified, true);
    assert.equal(hits(mock, SHARE, ID.polina), 2);
    // «Не решил» gave way to the new attempt only by a verdict: it is being checked now.
    assert.equal(mock.store.submissions.get(result.submission.id)?.status, "PENDING");
  });

  it("the handwriting alone asks, main part first, and stores nothing; the number picked by hand is submitted", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.polina);
    const before = mock.store.submissions.size;
    const files = mock.store.files.size;
    const asked = await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: LINES });
    assert.equal(asked.status, "needsChoice");
    assert.ok(asked.status === "needsChoice");
    assert.deepEqual(asked.items.map((item) => item.number), ["010205", "010206", "010207", "010209"]);
    assert.ok(asked.items.every((item) => !item.isExtra));
    assert.equal(mock.store.submissions.size, before);
    assert.equal(mock.store.files.size, files);

    const picked = asked.items[2]!;
    const result = submitted(await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: LINES, itemId: picked.id }));
    assert.equal(result.number, "010207");
    assert.equal(result.identified, false);
    assert.equal(result.submission.itemId, picked.id);
  });

  it("two cards in the frame ask as well", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    const card = mock.store.boardItems.get("wb_live_card_010205");
    assert.ok(card && "text" in card.data);
    await mock.api.board.applyOps(LIVE, {
      clientId: "c_anna",
      ops: [{ type: "create", items: [{ id: "wb_card_010206", page: POLINA_SHEET, kind: "TEXT", data: { ...card.data, y: card.data.y + 80, text: "№ 010206\n\nУсловие" } }] }],
    });
    await as(mock, LOGIN.polina);
    assert.equal((await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: CARD_AND_LINES })).status, "needsChoice");
    assert.equal(hits(mock, SHARE, ID.polina), 1);
  });

  it("a «no» that comes while the picture is drawn: nothing is asked of the AI any more, he names the number himself", async () => {
    let drawn = 0;
    const mock: TestMock = boardMock({
      renderBoardRegion: async () => {
        drawn += 1;
        mock.api.controls.answerAsParent(ID.polina, "withoutAi");
        return { uri: "file:///cache/region.png", size: 48_000 };
      },
    });
    await as(mock, LOGIN.polina);
    const result = await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: CARD_AND_LINES });
    assert.deepEqual([drawn, result.status], [1, "needsChoice"]);
    assert.deepEqual([hits(mock, SHARE, ID.polina), hits(mock, BUDGET, "global")], [0, 0], "no call of the AI is counted");
  });

  it("a picture drawn whole for the teacher never goes to the AI, though it is allowed meanwhile", async () => {
    const requests: MockBoardRegionRequest[] = [];
    const mock: TestMock = boardMock({
      renderBoardRegion: async (request) => {
        requests.push(request);
        mock.store.patchSettings({ lessonCheckEnabled: requests.length === 1 });
        return { uri: "file:///cache/region.png", size: 48_000 };
      },
    });
    mock.store.patchSettings({ lessonCheckEnabled: false });
    mock.api.controls.answerAsParent(ID.artem, "withoutAi");
    // A board from before the named sheets: Артём's line lies among hers.
    mock.store.boardItems.update("wb_live_artem_line", { page: POLINA_SHEET });
    await as(mock, LOGIN.polina);
    const whole = submitted(await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: CARD_AND_LINES, itemId: itemId(mock, ID.polina, "010205") }));
    assert.equal(mock.ctx.submissions.aiCheckOf(ID.polina), true, "allowed while the picture was drawn");
    assert.deepEqual([whole.submission.status, whole.submission.checkSkipped], ["DONE", true]);
    assert.deepEqual([hits(mock, SHARE, ID.polina), hits(mock, BUDGET, "global")], [0, 0]);
    // The other way round: drawn for the AI, and it is off by the time of the hand-in.
    const refused = submitted(await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: CARD_AND_LINES, itemId: itemId(mock, ID.polina, "010206") }));
    assert.deepEqual([refused.submission.status, refused.submission.checkSkipped], ["DONE", true]);
    assert.ok(requests[0]!.strokes.length > requests[1]!.strokes.length, "only the picture for the teacher holds the line of Артём, whose parent is against the AI");
  });

  it("no AI left — the student's share or the school's budget: the question instead of an error, then a hand-in without a check", async () => {
    for (const [scope, identifier] of [
      [SHARE, ID.polina],
      [BUDGET, "global"],
    ] as const) {
      const mock = boardMock();
      mock.api.controls.exhaust(scope, identifier);
      await as(mock, LOGIN.polina);
      const share = hits(mock, SHARE, ID.polina);
      const asked = await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: CARD_AND_LINES });
      assert.equal(asked.status, "needsChoice", scope);
      // A refused budget gives the personal slot back.
      assert.equal(hits(mock, SHARE, ID.polina), share, scope);
      const result = submitted(await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: CARD_AND_LINES, itemId: itemId(mock, ID.polina, "010205") }));
      assert.equal(result.submission.checkSkipped, true, scope);
      assert.equal(result.submission.status, "DONE");
    }
  });
});

describe("submitRegion: the hand-in", () => {
  it("the picture is stored as the student's photo, a teacher reads it, and the check ends like any other", async () => {
    const requests: MockBoardRegionRequest[] = [];
    const mock = boardMock({
      renderBoardRegion: async (request) => {
        requests.push(request);
        return { uri: "file:///cache/region.png", size: 48_000 };
      },
    });
    await as(mock, LOGIN.polina);
    const result = submitted(await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: CARD_AND_LINES }));
    const photo = mock.store.submissionPhotos.by("submissionId", result.submission.id)[0];
    assert.ok(photo);
    const file = mock.store.files.get(photo.fileId);
    assert.deepEqual([file?.originalName, file?.mimeType, file?.size, file?.localUri, file?.uploadedById], ["board.png", "image/png", 48_000, "file:///cache/region.png", ID.polina]);

    // What was drawn: the frame at its scale, the card, the lines; the photo to the right is outside the frame.
    const request = requests[0];
    assert.ok(request);
    assert.deepEqual([request.width, request.height, request.scale], [1280, 440, 2]);
    assert.deepEqual(request.box, CARD_AND_LINES);
    assert.deepEqual(request.images, []);
    assert.equal(request.strokes.length, 2);
    assert.ok(request.texts.some((text) => text.card && text.text.startsWith("№ 010205")));

    await as(mock, LOGIN.anna);
    assert.equal(mock.ctx.files.lookup(photo.fileId)?.originalName, "board.png");
    await as(mock, LOGIN.artem);
    assert.equal(mock.ctx.files.lookup(photo.fileId), null);

    await as(mock, LOGIN.polina);
    mock.clock.advance(8000);
    const state = await mock.api.studentWork.getLiveLessonState(LIVE);
    const item = state.items.find((entry) => entry.id === result.submission.itemId);
    assert.equal(item?.submission?.status, "DONE");
    assert.ok(item?.submission?.verdict);
  });

  it("works while the students are locked and leaves nothing on the board; the teacher hears about it", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.anna);
    await mock.api.board.applyOps(LIVE, { clientId: "c_anna", ops: [{ type: "state", studentsLocked: true }] });
    const anna = record(mock, LIVE, "c_anna");
    await flush();
    anna.clear();
    const rows = mock.store.boardItems.by("lessonId", LIVE).length;
    await as(mock, LOGIN.artem);
    submitted(await mock.api.board.submitRegion(LIVE, { page: ARTEM_SHEET, box: ARTEM_LINE }));
    await flush();
    assert.equal(mock.store.boardItems.by("lessonId", LIVE).length, rows);
    assert.deepEqual(anna.of("items"), []);
    anna.unsubscribe();
  });

  it("the extra part opens after the main one: its numbers are not offered and cannot be picked before", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.polina);
    const asked = await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: LINES });
    assert.ok(asked.status === "needsChoice");
    assert.ok(!asked.items.some((item) => ["010210", "010211"].includes(item.number)));
    await rejectsWith(mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: LINES, itemId: itemId(mock, ID.polina, "010210") }), "extraPartLocked", 409);
  });

  it("a picked number is checked by the acceptance: accepted already, being checked, somebody else's", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.polina);
    const error = await rejectsWith(mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: LINES, itemId: itemId(mock, ID.polina, "010203") }), "alreadyAccepted", 409);
    assert.equal(error.params?.number, "010203");
    await rejectsWith(mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: LINES, itemId: itemId(mock, ID.artem, "010213") }), "itemNotFound", 404);
    const free = itemId(mock, ID.polina, "010207");
    submitted(await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: LINES, itemId: free }));
    await rejectsWith(mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: LINES, itemId: free }), "alreadyRunning", 409);
  });
});

describe("submitRegion: refusals", () => {
  it("an empty frame, a frame under 16 or beside the sheet, a sheet that cannot be", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    await rejectsWith(mock.api.board.submitRegion(LIVE, { page: 0, box: EMPTY }), "boardEmptyArea", 400);
    // The second shared sheet has only Игорь's lines, far from this frame.
    await rejectsWith(mock.api.board.submitRegion(LIVE, { page: 5, box: EMPTY }), "boardEmptyArea");
    await rejectsWith(mock.api.board.submitRegion(LIVE, { page: 0, box: { minX: 0, minY: 0, maxX: 15, maxY: 200 } }), "invalidData", 400);
    await rejectsWith(mock.api.board.submitRegion(LIVE, { page: 0, box: { minX: 900, minY: 0, maxX: 1100, maxY: 200 } }), "invalidData");
    await rejectsWith(mock.api.board.submitRegion(LIVE, { page: 60, box: ARTEM_LINE }), "invalidData");
    // @ts-expect-error — the mock accepts unknown input, like the route.
    await rejectsWith(mock.api.board.submitRegion(LIVE, { page: 0 }), "invalidData");
    assert.equal(submissionsOf(mock, itemId(mock, ID.artem, "010213")), 0);
  });

  it("staff — 403 without a sign-out; a lesson that is not his — 404; a lesson that is not on — 409", async () => {
    const mock = boardMock();
    for (const login of [LOGIN.anna, LOGIN.dev]) {
      await as(mock, login);
      await rejectsWith(mock.api.board.submitRegion(LIVE, { page: ARTEM_SHEET, box: ARTEM_LINE }), "unauthorized", 403);
    }
    await as(mock, LOGIN.ilya);
    await rejectsWith(mock.api.board.submitRegion(LIVE, { page: ARTEM_SHEET, box: ARTEM_LINE }), "itemNotFound", 404);
    await rejectsWith(mock.api.board.submitRegion("les_nope", { page: ARTEM_SHEET, box: ARTEM_LINE }), "itemNotFound", 404);
    // The board of the lesson is open already, the lesson itself is not.
    await as(mock, LOGIN.dasha);
    await mock.api.board.getBoard("les_dasha_soon");
    await rejectsWith(mock.api.board.submitRegion("les_dasha_soon", { page: ARTEM_SHEET, box: ARTEM_LINE }), "lessonNotActive", 409);
  });

  it("the queue is full — 503 queueFull with a pause, before the limit; without the AI nothing waits in it", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    const spent = hits(mock, "api:lesson-checks", ID.artem);
    mock.api.controls.set("checkQueueFull", true);
    const full = await rejectsWith(mock.api.board.submitRegion(LIVE, { page: ARTEM_SHEET, box: ARTEM_LINE }), "queueFull", 503);
    assert.equal(full.retryAfterSeconds, 120);
    assert.equal(hits(mock, "api:lesson-checks", ID.artem), spent);
    mock.store.patchSettings({ lessonCheckEnabled: false });
    const taken = await mock.api.board.submitRegion(LIVE, { page: ARTEM_SHEET, box: ARTEM_LINE });
    assert.ok(taken.status === "needsChoice" || taken.submission.checkSkipped);
  });

  it("every call counts, the second one too, in the hourly limit shared with photos", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.polina);
    await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: LINES });
    await mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: LINES, itemId: itemId(mock, ID.polina, "010207") });
    assert.equal(hits(mock, "api:lesson-checks", ID.polina), 2);
    await mock.api.studentWork.submitLessonItem(LIVE, itemId(mock, ID.polina, "010205"), [{ uri: "file:///a.jpg", name: "a.jpg", mimeType: "image/jpeg", size: 1000 }]);
    assert.equal(hits(mock, "api:lesson-checks", ID.polina), 3);
    mock.api.controls.exhaust("api:lesson-checks", ID.polina);
    await rejectsWith(mock.api.board.submitRegion(LIVE, { page: POLINA_SHEET, box: LINES }), "rateLimited", 429);
  });

  it("nothing left to hand in — 409 boardNothingToSubmit", async () => {
    const mock = boardMock();
    await as(mock, LOGIN.artem);
    submitted(await mock.api.board.submitRegion(LIVE, { page: ARTEM_SHEET, box: ARTEM_LINE }));
    await rejectsWith(mock.api.board.submitRegion(LIVE, { page: ARTEM_SHEET, box: ARTEM_LINE }), "boardNothingToSubmit", 409);
  });

  it("a picture that could not be drawn — 503 boardSnapshotFailed, nothing stored, no AI spent", async () => {
    for (const renderBoardRegion of [async () => null, () => Promise.reject(new Error("no surface"))]) {
      const mock = boardMock({ renderBoardRegion });
      await as(mock, LOGIN.artem);
      await rejectsWith(mock.api.board.submitRegion(LIVE, { page: ARTEM_SHEET, box: ARTEM_LINE }), "boardSnapshotFailed", 503);
      assert.equal(submissionsOf(mock, itemId(mock, ID.artem, "010213")), 0);
      assert.equal(hits(mock, SHARE, ID.artem), 0);
    }
  });
});

describe("the framed area for the device layer", () => {
  const box: WhiteboardBox = { minX: 0, minY: 0, maxX: 400, maxY: 200 };
  const card = (id: string, x: number, y: number, number: string, sign = "№"): WhiteboardItem => ({
    id,
    page: 0,
    kind: "TEXT",
    authorId: null,
    createdAt: `2026-12-23T10:00:0${id.length % 10}.000Z`,
    data: { x, y, text: `${sign} ${number}\n\nУсловие`, color: "#1f2328", size: 16, card: true, w: 560 },
  });
  const candidates = [
    { id: "a", number: "113" },
    { id: "b", number: "114" },
  ];

  it("a card in the leader's language names the number; its label must be inside the frame", () => {
    assert.equal(identifyBoardNumber([card("c1", 10, 10, "113")], box, candidates), "a");
    assert.equal(identifyBoardNumber([card("c1", 10, 10, "114", "No.")], box, candidates), "b");
    // Only the bottom of the card is framed: the number cannot be read.
    assert.equal(identifyBoardNumber([card("c1", 10, -60, "113")], box, candidates), null);
    // The card of a number he cannot hand in now does not count, two of his do not decide.
    assert.equal(identifyBoardNumber([card("c1", 10, 10, "999"), card("c2", 10, 90, "114")], box, candidates), "b");
    assert.equal(identifyBoardNumber([card("c1", 10, 10, "113"), card("c2", 10, 90, "114")], box, candidates), null);
    assert.equal(identifyBoardNumber([], box, candidates), null);
  });

  it("pictures, texts and lines by time; a picture without a file is left out; a marker is see-through, a shape is straight", () => {
    const image = (id: string, second: number): WhiteboardItem => ({ id, page: 0, kind: "IMAGE", authorId: null, createdAt: `2026-12-23T10:00:0${second}.000Z`, data: { x: second, y: 0, w: 10, h: 10 } });
    const stroke = (id: string, second: number, extra: object): WhiteboardItem => ({
      id,
      page: 0,
      kind: "STROKE",
      authorId: null,
      createdAt: `2026-12-23T10:00:0${second}.000Z`,
      data: { tool: "pen", color: "#1f2328", width: 4, points: [0, 0, 10, 10], ...extra },
    });
    const request = boardRegionRequest(
      [image("late", 5), image("lost", 3), image("early", 1), stroke("s2", 4, { straight: true, arrow: true }), stroke("s1", 2, { tool: "highlighter" }), card("c1", 10, 10, "113")],
      box,
      (id) => (id === "lost" ? null : `file:///${id}`),
    );
    assert.deepEqual(request.images.map((entry) => entry.uri), ["file:///early", "file:///late"]);
    assert.deepEqual([request.width, request.height, request.scale], [800, 400, 2]);
    assert.equal(request.strokes.length, 2);
    assert.ok(request.strokes[0]!.opacity < 1);
    assert.equal(request.strokes[1]!.opacity, 1);
    // The arrow head is a second piece of the path.
    assert.equal(request.strokes[1]!.d.split("M").length, 3);
    assert.deepEqual(request.texts, [{ text: "№ 113\n\nУсловие", x: 10, y: 10, w: 560, size: 16, color: "#1f2328", card: true }]);
  });
});
