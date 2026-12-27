// The photos of a homework without the AI (docs/spec/100-sync-contract.md §5.4, §5.6, §7.2): up to thirty of them, handed in as they are attached; and
// what a check does with more than it can take, when the AI is allowed afterwards. The page reads the same answers (`splitBatch`).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { PhotoUpload } from "../src/api/types";
import { CONSENT_VERSION } from "../src/lib/legal/documents/consent";
import { USER } from "../src/mock/fixtures/ids";
import { createTestMock, type TestMock } from "../src/mock/testing";
import { splitBatch } from "../src/screens/student/work/check-model";

/** Лев, under 14 by the word of the school: 25 photos, three days before the deadline. */
const SENT = "hw_orphan_sent";
const shots = (count: number, from = 0): PhotoUpload[] => Array.from({ length: count }, (_, index) => ({ uri: `file:///new-${from + index}.jpg`, name: `new-${from + index}.jpg`, mimeType: "image/jpeg", size: 200_000 + from + index }));

async function lev(): Promise<TestMock> {
  const mock = createTestMock({ consents: "fixtures" });
  await mock.signIn("lev@example.com");
  return mock;
}
const batchOf = async (mock: TestMock) => {
  const { assignment, limits } = await mock.api.studentWork.getHomework(SENT);
  const taken = assignment.photoGallery.checked.find((batch) => batch.checkId === assignment.latestCheck?.id);
  const files = taken ? new Set(taken.photos.map((photo) => photo.fileId)) : null;
  return { assignment, ...splitBatch(assignment.photos, assignment.latestCheck, { files, limit: limits.maxPhotosPerAssignment }) };
};

describe("a homework without the AI", () => {
  it("takes thirty photos; every one is handed in, and the thirty-first has no room", async () => {
    const mock = await lev();
    const before = await mock.api.studentWork.getHomework(SENT);
    assert.deepEqual([before.aiMode, before.aiOff, before.limits.maxPhotosPerAssignment], ["off", { by: "underAge" }, 30]);
    assert.deepEqual([before.assignment.photosCount, before.assignment.handedIn, before.assignment.photosReviewed], [25, true, false]);
    await mock.api.studentWork.uploadHomeworkPhotos(SENT, shots(5));
    await assert.rejects(mock.api.studentWork.uploadHomeworkPhotos(SENT, shots(1, 9)), (error) => error instanceof ApiError && error.code === "photoLimit" && error.params?.max === 30);
    await assert.rejects(mock.api.studentWork.startHomeworkCheck(SENT), (error) => error instanceof ApiError && error.code === "noConsent");
    assert.equal(mock.store.homeworkChecks.by("assignmentId", SENT).length, 0);
  });

  it("allowed since, a check takes the ten oldest and leaves the rest for the next one", async () => {
    const mock = await lev();
    const refusal = mock.store.consentAnswers.by("studentId", USER.orphan).find((row) => row.givenBy === "school" && row.endedAt === null)!;
    assert.equal(mock.ctx.consent.cancel(USER.orphan, refusal.id, "Анна Петрова"), true);
    await mock.api.consent.setAiConsent({ allow: true, version: CONSENT_VERSION });

    const { assignment } = await mock.api.studentWork.getHomework(SENT);
    const oldest = assignment.photos.slice(0, 10).map((photo) => photo.id);
    // The wire says ten again: nothing can be added to the twenty-five.
    await assert.rejects(mock.api.studentWork.uploadHomeworkPhotos(SENT, shots(1)), (error) => error instanceof ApiError && error.code === "photoLimit" && error.params?.max === 10);
    await mock.api.studentWork.startHomeworkCheck(SENT);
    const running = await batchOf(mock);
    assert.deepEqual([running.sent.map((photo) => photo.id), running.waiting.length], [oldest, 15]);

    mock.clock.advance(60_000);
    const done = await batchOf(mock);
    assert.equal(done.assignment.latestCheck?.status, "DONE");
    // The fifteen are older than the check, too: by the time alone they were taken for its own, and could never be handed in.
    assert.deepEqual([done.sent.length, done.waiting.length, done.assignment.photosCount], [0, 15, 15]);
    await mock.api.studentWork.startHomeworkCheck(SENT);
    assert.equal((await batchOf(mock)).sent.length, 10);
  });
});
