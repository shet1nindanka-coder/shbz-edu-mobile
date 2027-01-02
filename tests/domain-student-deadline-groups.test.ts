// Ported from the site (tests/student-deadline-groups.test.ts): the same cases against the ported module.
// [MOBILE] A deadline item carries `assignmentId` instead of the site URL `href`.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";
import { mapStudentHomeworksToDeadlineItems } from "@/domain/student-deadline-groups";

test("mapStudentHomeworksToDeadlineItems maps real assignments to sorted deadline items", () => {
  const items = mapStudentHomeworksToDeadlineItems([
    { id: "a2", title: null, orderInTopic: 2, topicTitle: "Тема", deadlineAt: "2026-04-12T15:00:00.000Z", totalNumbers: 4, solvedCount: 4 },
    { id: "a1", title: null, orderInTopic: 1, topicTitle: "Тема", deadlineAt: "2026-04-10T15:00:00.000Z", totalNumbers: 2, solvedCount: 1 },
    { id: "a3", title: null, orderInTopic: 3, topicTitle: "Тема", deadlineAt: null, totalNumbers: 3, solvedCount: 0 }
  ]);

  assert.equal(items.length, 2);
  assert.equal(items[0]?.id, "a1");
  assert.equal(items[0]?.label, "ДЗ · Тема", "the first of its topic has no number (102 · 1.10)");
  assert.equal(items[0]?.assignmentId, "a1");
  assert.equal(items[0]?.status, "IN_PROGRESS");
  assert.equal(items[1]?.status, "DONE");
});

test("mapStudentHomeworksToDeadlineItems skips invalid deadlines", () => {
  const items = mapStudentHomeworksToDeadlineItems([
    { id: "a1", title: null, orderInTopic: 1, topicTitle: "Тема", deadlineAt: "not-a-date", totalNumbers: 2, solvedCount: 0 }
  ]);

  assert.equal(items.length, 0);
});

test("mapStudentHomeworksToDeadlineItems: подпись на языке интерфейса, своё название важнее номера", () => {
  const items = mapStudentHomeworksToDeadlineItems(
    [
      { id: "a1", title: null, orderInTopic: 2, topicTitle: "Topic", deadlineAt: "2026-04-10T15:00:00.000Z", totalNumbers: 1, solvedCount: 0 },
      { id: "a2", title: "Revision", orderInTopic: 3, topicTitle: "Topic", deadlineAt: "2026-04-11T15:00:00.000Z", totalNumbers: 1, solvedCount: 0 }
    ],
    "en"
  );

  assert.equal(items[0]?.label, "Homework 2 · Topic");
  assert.equal(items[1]?.label, "Revision · Topic");
});

test("mapStudentHomeworksToDeadlineItems: выполненное ДЗ называет номера «с ошибками» (QA 10.12.2026)", () => {
  const items = mapStudentHomeworksToDeadlineItems([
    { id: "a1", title: null, orderInTopic: 1, topicTitle: "Тема", deadlineAt: "2026-04-10T15:00:00.000Z", totalNumbers: 2, solvedCount: 2, mistakesCount: 1, handedIn: true },
    // Старый кэш без полей — ноль и «нет», а не undefined.
    { id: "a2", title: null, orderInTopic: 2, topicTitle: "Тема", deadlineAt: "2026-04-11T15:00:00.000Z", totalNumbers: 2, solvedCount: 2 }
  ]);

  assert.equal(items[0]?.status, "DONE");
  assert.equal(items[0]?.mistakesNumbers, 1);
  assert.equal(items[1]?.mistakesNumbers, 0);
  assert.deepEqual(items.map((item) => item.handedIn), [true, false]);
});
