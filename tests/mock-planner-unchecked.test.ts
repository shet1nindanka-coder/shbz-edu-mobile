// Solutions accepted without an AI check, as the TEACHER meets them on the lesson board (docs/spec/95-sync-lessons.md
// §2.4.5, §3.5 rules 5, 6, 8, 11; the scenarios of the site's tests/lesson-submissions.integration.ts). The acceptance
// itself — shares, slots, what the student reads — is tests/mock-lesson-submissions.test.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { LessonBoardItem, LessonItemResult, PhotoUpload } from "../src/api/types";
import { itemAttention } from "../src/screens/planner/lessons/board-logic";
import { MINUTE_MS } from "../src/domain/moscow-time";
import { TEST_T0, createTestMock, type TestMock } from "../src/mock/testing";

const T0 = Date.parse(TEST_T0);
const iso = (offsetMs: number) => new Date(T0 + offsetMs).toISOString();
const ANNA = "teacher@example.com";
const DASHA = "usr_dasha";
/** Starts 10 minutes after the seed, 30 minutes long; takes solutions until 20 minutes after its end. */
const SOON = "les_dasha_soon";
const SOON_START = 10 * MINUTE_MS;
const SOON_CLOSES = SOON_START + 50 * MINUTE_MS;
const itemId = (label: string) => `li_les_dasha_soon_dasha_${label}`;
const photo = (name = "IMG_0001.jpg"): PhotoUpload => ({ uri: `file:///cache/${name}`, name, mimeType: "image/jpeg", size: 240_000 });

async function running(): Promise<TestMock> {
  const mock = createTestMock();
  await mock.api.ready();
  await mock.signIn(ANNA);
  mock.clock.advance(SOON_START);
  return mock;
}

/** Даша hands the number in; the day's AI limit is over, so nobody checks it. */
const handIn = (mock: TestMock, label: string): void => {
  mock.ctx.limits.exhaust("api:lesson-checks:student-day", DASHA);
  const accepted = mock.ctx.submissions.acceptLessonItemSubmission({ user: mock.ctx.q.user(DASHA)!, itemId: itemId(label), photos: [photo()], aiCheck: true });
  assert.equal(accepted.checked, false);
};
const participantId = (mock: TestMock) => mock.ctx.q.participantOf(SOON, DASHA)!.id;
const mark = (mock: TestMock, label: string, result: LessonItemResult | null) => mock.api.planner.setItemResult(SOON, participantId(mock), itemId(label), result);
const shown = async (mock: TestMock, label: string): Promise<LessonBoardItem> =>
  (await mock.api.planner.getLessonBoard(SOON)).participants[0]!.items.find((item) => item.number === label)!;
const colour = (mock: TestMock, label: string) => mock.ctx.q.status(DASHA, `num_${label}`)?.status ?? null;

describe("planner: a solution nobody checked", () => {
  it("waits for the teacher on the board, during the lesson and after it", async () => {
    const mock = await running();
    handIn(mock, "401");
    const item = await shown(mock, "401");
    assert.deepEqual([item.result, item.submission?.status, item.submission?.verdict, item.submission?.checkSkipped], [null, "DONE", "UNCERTAIN", true]);
    // The model has read nothing: there is nothing to show as its answer or its comment.
    assert.deepEqual([item.submission?.recognizedAnswer, item.submission?.aiComment, item.submission?.confidence], [null, null, null]);
    assert.equal(itemAttention(item), "notChecked");

    // «Завершить занятие» closes everything else: what was never handed in is «не успел», this one keeps waiting.
    mock.clock.advance(MINUTE_MS);
    assert.deepEqual(await mock.api.planner.finishLesson(SOON), { finalized: { notSolved: 0, skipped: 3 } });
    assert.equal((await mock.api.planner.getLessonBoard(SOON)).status, "FINISHED");
    assert.deepEqual([(await shown(mock, "401")).result, itemAttention(await shown(mock, "401"))], [null, "notChecked"]);
    assert.equal(mock.store.lessons.get(SOON)?.status, "FINISHED");
    // The teacher marks it whenever he gets to it.
    assert.equal((await mark(mock, "401", "SOLVED")).result, "SOLVED");
    assert.deepEqual([itemAttention(await shown(mock, "401")), colour(mock, "401")], [null, "GREEN"]);
  });

  it("takes «не решил» off when it is a new attempt: the number waits again, red from this lesson is not «before» it", async () => {
    const mock = await running();
    await mark(mock, "401", "NOT_SOLVED");
    mock.clock.advance(MINUTE_MS);
    const before = await shown(mock, "401");
    assert.deepEqual([before.result, before.markedAt, before.studentStatus], ["NOT_SOLVED", iso(SOON_START), null]);

    handIn(mock, "401");
    const after = await shown(mock, "401");
    assert.deepEqual([after.result, after.markedAt, after.studentStatus, itemAttention(after)], [null, null, null, "notChecked"]);
    assert.equal(colour(mock, "401"), "RED");
  });

  it("keeps a mark the teacher put after that hand-in", async () => {
    const mock = await running();
    handIn(mock, "401");
    const submittedAt = mock.ctx.nowIso();
    mock.clock.advance(MINUTE_MS);
    await mark(mock, "401", "NOT_SOLVED");
    assert.equal(mock.ctx.submissions.reopenResubmittedItem({ itemId: itemId("401"), submittedAt }), false);
    assert.equal((await shown(mock, "401")).result, "NOT_SOLVED");
  });

  it("«не успел» and a cleared mark return the colour from before the lesson", async () => {
    const mock = await running();
    // Red since an earlier day; a slip of the finger at the lesson and its undo.
    mock.ctx.progress.write({ source: "teacher", status: "YELLOW", studentId: DASHA, homeworkNumberId: "num_401" });
    mock.clock.advance(MINUTE_MS);
    await mark(mock, "401", "SOLVED");
    assert.equal(colour(mock, "401"), "GREEN");
    await mark(mock, "401", "SKIPPED");
    assert.equal(colour(mock, "401"), "YELLOW");
    await mark(mock, "401", "NOT_SOLVED");
    await mark(mock, "401", null);
    assert.equal(colour(mock, "401"), "YELLOW");
  });
});

describe("planner: closing a lesson with a check in flight (K4)", () => {
  it("closes the results only when the check has ended; the next read gives the late number its result", async () => {
    const mock = await running();
    const accepted = mock.ctx.submissions.acceptLessonItemSubmission({ user: mock.ctx.q.user(DASHA)!, itemId: itemId("401"), photos: [photo()], aiCheck: true });
    assert.equal(accepted.checked, true);
    mock.clock.advance(1000);
    // «Не успел» for the three others; the number being checked keeps its place in the queue, the results stay open.
    assert.deepEqual(await mock.api.planner.finishLesson(SOON), { finalized: { notSolved: 0, skipped: 3 } });
    assert.deepEqual([mock.store.lessons.get(SOON)?.status, mock.store.lessonItems.get(itemId("401"))?.result], ["PLANNED", null]);

    // The check ends «не распознано»: no result by itself. The next lazy read closes the rest.
    mock.api.controls.set("nextCheckOutcome", { kind: "verdicts", verdicts: ["UNCERTAIN"] });
    mock.clock.advance(10_000);
    mock.ctx.jobs.runDue();
    assert.equal(mock.store.lessonItems.get(itemId("401"))?.result, null);
    assert.equal((await shown(mock, "401")).result, "NOT_SOLVED");
    assert.equal(mock.store.lessons.get(SOON)?.status, "FINISHED");
  });

  it("closes by itself 20 minutes after the end by schedule, at the first read of the list", async () => {
    const mock = await running();
    handIn(mock, "401");
    mock.clock.set(T0 + SOON_CLOSES);
    await mock.api.planner.listLessons();
    assert.equal(mock.store.lessons.get(SOON)?.status, "FINISHED");
    const items = mock.ctx.q.items(participantId(mock)).map((item) => item.result);
    assert.deepEqual([...items].sort(), ["SKIPPED", "SKIPPED", "SKIPPED", null].sort());
  });
});
