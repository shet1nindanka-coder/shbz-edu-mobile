// A hand-in at a lesson without the AI (docs/spec/100-sync-contract.md O7, §7.2; 100-sync-staff.md §3.4 rule 5): accepted, `checkSkipped`, the teacher
// looks at it — from the lesson and from its whiteboard, whether the school has switched the AI off, he or his parent has refused, or he has not
// been asked yet. No daily share is taken and a full queue does not matter.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PhotoUpload } from "../src/api/types";
import { USER } from "../src/mock/fixtures/ids";
import { createTestMock, type TestMock } from "../src/mock/testing";

const LIVE = "les_live";
/** Handwriting without a card of a condition (`tests/mock-board-submit.test.ts`). */
const LINES = { minX: 90, minY: 585, maxX: 340, maxY: 665 };
const photo: PhotoUpload = { uri: "file:///1.jpg", name: "1.jpg", mimeType: "image/jpeg", size: 200_000 };
const share = (mock: TestMock, studentId: string) => mock.store.limiterBuckets.filter((row) => row.id.includes(studentId) && row.id.includes("day")).reduce((sum, row) => sum + row.hits, 0);
const budget = (mock: TestMock) => mock.store.limiterBuckets.get("api:lesson-checks:global|global")?.hits ?? 0;

/** How the AI is off for him: by the panel, by his parent, by himself, by the school. */
const OFF: Record<string, (mock: TestMock) => void> = {
  "the switch of the lesson checks": (mock) => void mock.store.patchSettings({ lessonCheckEnabled: false }),
  "the switch of the AI": (mock) => void mock.store.patchSettings({ aiEnabled: false }),
  "a refusal of his parent": (mock) => void mock.api.controls.answerAsParent(USER.polina, "withoutAi"),
  "his own refusal": (mock) => void mock.ctx.consent.record({ studentId: USER.polina, givenBy: "student", signerName: "Полина Морозова", aiAllowed: false }),
  "the school": (mock) => void mock.ctx.consent.record({ studentId: USER.polina, givenBy: "school", signerName: "Анна Петрова", aiAllowed: false, reason: "under-age" }),
};

async function polina(off: (mock: TestMock) => void): Promise<TestMock> {
  const mock = createTestMock();
  off(mock);
  mock.api.controls.set("checkQueueFull", true);
  await mock.signIn("polina@example.com");
  return mock;
}

describe("a solution at a lesson without the AI", () => {
  for (const [why, off] of Object.entries(OFF)) {
    it(`is taken with ${why}: no share, no queue, no job`, async () => {
      const mock = await polina(off);
      const [mine, everybody, jobs] = [share(mock, USER.polina), budget(mock), mock.store.jobs.size];
      const live = await mock.api.studentWork.getLiveLesson();
      assert.equal(live.aiMode, "off");
      const item = live.active!.items.find((entry) => entry.number === "010206")!;
      const { submission } = await mock.api.studentWork.submitLessonItem(LIVE, item.id, [photo]);
      assert.deepEqual([submission.status, submission.verdict, submission.checkSkipped, submission.errorCode], ["DONE", "UNCERTAIN", true, null]);
      assert.deepEqual([share(mock, USER.polina), budget(mock), mock.store.jobs.size], [mine, everybody, jobs]);
      // The leader has it in his list of what waits for him.
      await mock.signIn("teacher@example.com");
      const board = await mock.api.planner.getLessonBoard(LIVE);
      const shown = board.participants.find((entry) => entry.studentId === USER.polina)!.items.find((entry) => entry.id === item.id)!;
      assert.equal(shown.submission?.checkSkipped, true);
    });
  }

  it("from the whiteboard: he picks the number himself, one call of the AI less; the teacher's picture is whole", async () => {
    const mock = await polina(OFF["the school"]!);
    const board = await mock.api.board.getBoard(LIVE);
    assert.deepEqual([board.aiMode, board.submitWindow !== null], ["off", true]);
    const asked = await mock.api.board.submitRegion(LIVE, { page: 0, box: LINES });
    assert.ok(asked.status === "needsChoice");
    const taken = await mock.api.board.submitRegion(LIVE, { page: 0, box: LINES, itemId: asked.items[0]!.id });
    assert.ok(taken.status === "submitted");
    assert.deepEqual([taken.submission.checkSkipped, taken.submission.verdict], [true, "UNCERTAIN"]);
  });

  it("he has not been asked yet: the page asks, and what comes without an answer goes to the teacher", async () => {
    const mock = createTestMock({ consents: "fixtures" });
    await mock.signIn("kirill@example.com");
    const live = await mock.api.studentWork.getLiveLesson();
    assert.equal(live.aiMode, "ask");
    await mock.api.studentWork.joinLesson(LIVE);
    const item = live.active!.items.find((entry) => entry.result === null && entry.submission === null)!;
    const { submission } = await mock.api.studentWork.submitLessonItem(LIVE, item.id, [photo]);
    assert.deepEqual([submission.status, submission.checkSkipped], ["DONE", true]);
  });
});
