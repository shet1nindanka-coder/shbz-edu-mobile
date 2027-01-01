// «на проверку» of the overview and of the student card are the same numbers, for every student of the school: the overview has
// the time of a mark, the card asks the history of the number (`doubtCandidates`, `isDoubtOpen`).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { createTestMock } from "../src/mock/testing";
import { doubtCandidates, homeworkWaits, isAssignmentCompleted, isDoubtOpen, missingWord } from "../src/screens/teacher/card/review-logic";

describe("doubts of the AI: the overview and the card", () => {
  it("send the teacher to a homework in which a number waits", async () => {
    const mock = createTestMock();
    await mock.signIn("teacher@example.com");
    const api = mock.api.teacherStudents;
    const { attention } = await api.getTeacherHome({ students: "all" });
    let doubted = 0;
    for (const student of mock.store.users.filter((user) => user.role === "STUDENT")) {
      const { assignments } = await api.getStudentHomeworks(student.id);
      const open = new Map<string, Set<string>>();
      for (const candidate of doubtCandidates(assignments)) {
        const { entries } = await api.getProgressHistory(student.id, candidate.homeworkNumberId);
        if (isDoubtOpen(candidate.checkedAt, entries)) open.set(candidate.assignmentId, (open.get(candidate.assignmentId) ?? new Set()).add(candidate.homeworkNumberId));
      }
      doubted += open.size;
      const onCard = assignments.filter((entry) => !isAssignmentCompleted(entry)).reduce((sum, entry) => sum + homeworkWaits(entry, open.get(entry.id), mock.clock.now()).numbers, 0);
      const item = attention.find((entry) => entry.kind === "student" && entry.id === student.id);
      const review = item?.kind === "student" ? item.review : 0;
      // [MOBILE] The card asks of every number the check that read it last, the overview the last check of the homework alone: it may say less.
      assert.ok(onCard <= review, `${student.name}: ${onCard} on the card, ${review} on the overview`);
      // The rest of the overview's are of a lesson, which its row then leads to.
      if (review > 0 && item?.kind === "student" && item.reviewLessonId === null) assert.ok(onCard > 0, `${student.name}: nothing waits on the card, ${review} on the overview`);
    }
    assert.ok(doubted > 0, "the class has a red number the AI could not judge again");
  });
});

describe("«на фото не нашли» (test people, round 7)", () => {
  const number = (status: "GREEN" | "YELLOW" | "RED" | null) => ({ homeworkNumberId: "num_226", number: "226", status });
  const word = (status: "GREEN" | "YELLOW" | "RED" | null, notOnPhoto: string[], marked: string[] = []) => missingWord(number(status), { notSent: [], notOnPhoto }, new Set(marked));

  it("stands at a red number too: the red is of an older work, not a verdict of this check", () => {
    assert.equal(word(null, ["226"]), "notOnPhoto");
    assert.equal(word("RED", ["226"]), "notOnPhoto");
    assert.equal(word("GREEN", ["226"]), null);
    assert.equal(word("RED", ["308"]), null);
  });

  it("does not comment on a mark he has set just now", () => {
    assert.equal(word("RED", ["226"], ["num_226"]), null);
  });
});
