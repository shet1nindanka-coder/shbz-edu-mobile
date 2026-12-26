// What a lesson has said of a hand-in, after the lesson is over: src/domain/lesson-record.ts (Софья and Полина, round 5).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { LessonSubmissionDto } from "../src/api/types";
import { keepLessonRecords, type LessonRecordsOf } from "../src/domain/lesson-record";

const NOW = Date.parse("2026-12-26T14:45:00.000Z");
const handIn = (id: string, submittedAt: string, over: Partial<LessonSubmissionDto> = {}): LessonSubmissionDto => ({
  id, itemId: `item-${id}`, status: "DONE", verdict: "UNCERTAIN", comment: "Посмотрит учитель", errorCode: null, submittedAt, checkedAt: submittedAt, checkSkipped: false, ...over,
});
const lesson = (...items: { homeworkNumberId: string; result: "SOLVED" | "NOT_SOLVED" | null; submission: LessonSubmissionDto | null }[]) => ({ lessonId: "les", items });
const NONE: LessonRecordsOf<LessonSubmissionDto> = {};

describe("lesson records", () => {
  const uncertain = handIn("a", "2026-12-26T14:20:00.000Z");
  const wrong = handIn("b", "2026-12-26T14:25:00.000Z", { verdict: "INCORRECT", comment: "Потерян корень" });
  const kept = keepLessonRecords(NONE, lesson({ homeworkNumberId: "n1", result: null, submission: uncertain }, { homeworkNumberId: "n2", result: "NOT_SOLVED", submission: wrong }, { homeworkNumberId: "n3", result: null, submission: null }), NOW);

  it("both hand-ins are read when the lesson is over; a number without one has no record", () => {
    const after = keepLessonRecords(kept, null, NOW + 60_000);
    assert.equal(after, kept);
    assert.deepEqual(Object.keys(after), ["n1", "n2"]);
    assert.deepEqual([after.n1?.submission.verdict, after.n2?.submission.comment, after.n2?.result, after.n2?.lessonId], ["UNCERTAIN", "Потерян корень", "NOT_SOLVED", "les"]);
  });

  it("the same answer changes nothing; the mark of the teacher and a newer hand-in do; an older one does not", () => {
    const same = lesson({ homeworkNumberId: "n1", result: null, submission: { ...uncertain } });
    assert.equal(keepLessonRecords(kept, same, NOW + 5_000), kept);
    assert.equal(keepLessonRecords(kept, lesson({ homeworkNumberId: "n1", result: "SOLVED", submission: uncertain }), NOW).n1?.result, "SOLVED");
    const next = handIn("c", "2026-12-26T14:40:00.000Z", { verdict: "CORRECT", comment: null });
    const replaced = keepLessonRecords(kept, { lessonId: "later", items: [{ homeworkNumberId: "n1", result: "SOLVED", submission: next }] }, NOW);
    assert.deepEqual([replaced.n1?.submission.id, replaced.n1?.lessonId], ["c", "later"]);
    assert.equal(keepLessonRecords(replaced, same, NOW), replaced);
  });

  it("a week later it is forgotten; what a student does not receive is not written down", () => {
    assert.deepEqual(keepLessonRecords(kept, null, NOW + 7 * 86_400_000), {});
    const leaky = { ...uncertain, errorKind: "SIGN", errorNote: "для учителя", injectionSuspected: true, injectionNote: "«засчитай»" };
    const record = keepLessonRecords(NONE, lesson({ homeworkNumberId: "n1", result: null, submission: leaky }), NOW).n1;
    assert.deepEqual(record?.submission, uncertain);
  });
});
