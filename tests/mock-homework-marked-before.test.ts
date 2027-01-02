// 102 · 2.9: an old «не решено» in a homework given after it — `markedBefore` of the pupil's list and page, `q.isMarkedBefore`.
// Everything runs on the manual clock: time moves only through `mock.clock.advance()`.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { HomeworkMarkSeen, HomeworkNumberStatus, PhotoUpload } from "../src/api/types";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../src/domain/moscow-time";
import { createTestMock, type TestMock } from "../src/mock/testing";

/** Полина: № 204 and № 207 are «не решено» since the autumn; № 211 was solved, and Анна has taken the mark off to give it again. */
const POLINA = "polina@example.com";
const ANNA = "teacher@example.com";

const photo: PhotoUpload = { uri: "file:///cache/IMG_1.jpg", name: "IMG_1.jpg", mimeType: "image/jpeg", size: 240_000 };
const idOf = (label: string) => `num_${label}`;

/** Анна gives Полина these three numbers now; nothing is sent yet. */
async function given(mock: TestMock): Promise<string> {
  // The seeded homework with the same numbers would stand in the way.
  for (const link of mock.store.homeworkNumbers.by("assignmentId", "hw_polina_limit")) mock.store.homeworkNumbers.delete(link.id);
  await mock.signIn(ANNA);
  if (mock.ctx.q.status("usr_polina", idOf("211"))?.status === "GREEN") await mock.api.teacherStudents.setNumberStatus("usr_polina", idOf("211"), null);
  const { assignmentId } = await mock.api.teacherStudents.issueHomework({
    studentId: "usr_polina",
    homeworkNumberIds: ["204", "207", "211"].map(idOf),
    deadlineAt: new Date(mock.ctx.now() + 3 * DAY_MS).toISOString(),
  });
  mock.clock.advance(MINUTE_MS);
  return assignmentId;
}

/** The marks of a homework as the pupil gets them, from both answers: «RED, before», «RED», … */
async function marks(mock: TestMock, assignmentId: string, login = POLINA): Promise<Record<string, string>> {
  await mock.signIn(login);
  const { assignments } = await mock.api.studentWork.listHomeworks();
  const said = (numbers: readonly { number: string; status: HomeworkNumberStatus | null; markedBefore?: boolean }[]) =>
    Object.fromEntries(numbers.map(({ number, status, markedBefore }) => [number, markedBefore ? `${status}, before` : String(status)]));
  const list = said(assignments.find((entry) => entry.id === assignmentId)!.numbers);
  const page = said((await mock.api.studentWork.getHomework(assignmentId)).assignment.numbers);
  assert.deepEqual(page, list, "the list and the page say the same");
  return list;
}

/** The teacher marks a number: on the card of a homework (`seen`), or from no card at all. */
async function teacherMarks(mock: TestMock, label: string, status: HomeworkNumberStatus | null, seen?: HomeworkMarkSeen) {
  await mock.signIn(ANNA);
  await mock.api.teacherStudents.setNumberStatus("usr_polina", idOf(label), status, seen);
}

const FRESH = { "204": "RED, before", "207": "RED, before", "211": "null" };

describe("markedBefore", () => {
  it("is true of an old red, and the field is absent where there is nothing to say", async () => {
    const mock = createTestMock();
    const id = await given(mock);
    assert.deepEqual(await marks(mock, id), FRESH);
    const { assignment } = await mock.api.studentWork.getHomework(id);
    for (const number of assignment.numbers) assert.equal("markedBefore" in number, number.status === "RED", number.number);
  });

  it("is never said of green and yellow: they are counted, and «1/3» must stay true", async () => {
    const mock = createTestMock();
    assert.deepEqual(await marks(mock, "hw_ilya_soon", "ilya@example.com"), { "121": "YELLOW", "127": "YELLOW", "130": "RED, before" });
    const later = await marks(mock, "hw_ilya_later", "ilya@example.com");
    assert.deepEqual([later["010203"], later["010204"], later["010209"]], ["GREEN", "GREEN", "RED"], "the red one was judged after the homework was given");
  });

  it("goes when a teacher marks the number, on paper, too — and only from that number", async () => {
    const mock = createTestMock();
    const id = await given(mock);
    await teacherMarks(mock, "204", "RED", { assignmentId: id, photosSeenAt: null });
    assert.deepEqual(await marks(mock, id), { ...FRESH, "204": "RED" });

    // From no card at all he counts as having seen everything there was: here there was nothing.
    const other = createTestMock();
    const same = await given(other);
    await teacherMarks(other, "207", "RED");
    assert.deepEqual(await marks(other, same), { ...FRESH, "207": "RED" });
  });

  it("goes when the check of this homework says «неверно» again: the colour does not change, the history has it", async () => {
    const mock = createTestMock();
    const id = await given(mock);
    const changedAt = mock.ctx.q.status("usr_polina", idOf("204"))!.statusChangedAt;
    await mock.signIn(POLINA);
    await mock.api.studentWork.uploadHomeworkPhotos(id, [photo]);
    assert.deepEqual(await marks(mock, id), FRESH, "a photo alone judges nothing");
    mock.api.controls.set("nextCheckOutcome", { kind: "verdicts", verdicts: ["INCORRECT", "UNCERTAIN", "INCORRECT"] });
    await mock.api.studentWork.startHomeworkCheck(id);
    assert.deepEqual(await marks(mock, id), FRESH, "while the check runs, too");
    mock.clock.advance(MINUTE_MS);
    await mock.signIn(POLINA);
    const results = (await mock.api.studentWork.getLatestHomeworkCheck(id)).check!.results;
    const wrong = results.filter((result) => result.verdict === "INCORRECT").map((result) => result.number);
    const left = results.filter((result) => result.verdict === "UNCERTAIN").map((result) => result.number);
    assert.ok(wrong.includes("204"));
    assert.equal(mock.ctx.q.status("usr_polina", idOf("204"))!.statusChangedAt, changedAt, "the same red");
    const checked = await marks(mock, id);
    for (const label of wrong) assert.equal(checked[label], "RED", label);
    // What the check has left to the teacher is judged by nobody yet.
    for (const label of left) assert.equal(checked[label], FRESH[label as keyof typeof FRESH], label);
  });

  it("is not said of a red a check of this very homework has found wrong, though the history has no row of it", async () => {
    const mock = createTestMock();
    const sasha = "usr_sasha";
    // The demo data: № 211 and № 215 were «не решено» before the homework, and its check said «неверно» of both.
    for (const label of ["211", "215"]) {
      const rows = mock.store.progressEvents.by("studentId", sasha).filter((event) => event.homeworkNumberId === idOf(label));
      assert.ok(rows.every((event) => event.createdAt < mock.store.homeworks.get("hw_sasha_open")!.createdAt), label);
      assert.equal(mock.ctx.q.isMarkedBefore("hw_sasha_open", idOf(label)), false, label);
    }
    // Without that verdict it is an old red again.
    for (const check of mock.ctx.q.homeworkChecks("hw_sasha_open"))
      for (const result of mock.ctx.q.checkResults(check.id)) if (result.homeworkNumberId === idOf("211")) mock.store.homeworkCheckResults.update(result.id, { verdict: "UNCERTAIN" });
    assert.equal(mock.ctx.q.isMarkedBefore("hw_sasha_open", idOf("211")), true);
    assert.equal(mock.ctx.q.isMarkedBefore("hw_sasha_open", idOf("215")), false);
  });

  it("goes from every number once a teacher has looked at the photos of this homework: what he left red is his word", async () => {
    const mock = createTestMock();
    const id = await given(mock);
    await mock.signIn(POLINA);
    await mock.api.studentWork.uploadHomeworkPhotos(id, [photo]);
    const photosSeenAt = (await mock.api.studentWork.getHomework(id)).assignment.photos[0]!.createdAt;
    mock.clock.advance(HOUR_MS);
    await teacherMarks(mock, "211", "GREEN", { assignmentId: id, photosSeenAt });
    assert.deepEqual(await marks(mock, id), { "204": "RED", "207": "RED", "211": "GREEN" });
  });

  it("an old mark of the teacher is no look at a homework that came later", async () => {
    const mock = createTestMock();
    // «Не решено» by his hand, from no card: such a mark counts for every homework with the number (`teacherReviewOf`).
    await teacherMarks(mock, "211", "RED");
    mock.clock.advance(DAY_MS);
    const id = await given(mock);
    assert.ok(mock.ctx.q.homeworkReview(id));
    assert.deepEqual(await marks(mock, id), { ...FRESH, "211": "RED, before" });
  });

  it("a red nobody knows the time of is old; of an unknown homework nothing is said", async () => {
    const mock = createTestMock();
    const id = await given(mock);
    await teacherMarks(mock, "204", "RED", { assignmentId: id, photosSeenAt: null });
    assert.equal(mock.ctx.q.isMarkedBefore(id, idOf("204")), false);
    mock.store.statuses.update(mock.ctx.q.status("usr_polina", idOf("204"))!.id, { statusChangedAt: null });
    for (const event of mock.store.progressEvents.by("studentId", "usr_polina")) if (event.homeworkNumberId === idOf("204")) mock.store.progressEvents.delete(event.id);
    assert.equal(mock.ctx.q.isMarkedBefore(id, idOf("204")), true);
    assert.equal(mock.ctx.q.isMarkedBefore("hw_missing", idOf("204")), false);
  });
});
