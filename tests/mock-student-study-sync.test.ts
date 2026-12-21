// The December sync of the student study member (93-sync-student §6, mock): «Мой прогресс», the tasks PDF of a
// number's topic, and the journal rows of the four open-lesson requests (§2.14).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { AnyApiErrorCode } from "../src/api/errors";
import type { AuditLog } from "../src/api/types";
import { TOPIC } from "../src/mock";
import { createTestMock, type TestMock } from "../src/mock/testing";

async function rejects(promise: Promise<unknown>, code: AnyApiErrorCode, status: number): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof ApiError, `expected ApiError, got ${String(error)}`);
    assert.equal(error.code, code);
    assert.equal(error.status, status);
    return error;
  }
  throw new assert.AssertionError({ message: `expected a rejection with "${code}"` });
}

async function signedIn(login: string): Promise<TestMock> {
  const mock = createTestMock();
  await mock.signIn(login);
  return mock;
}

/** The journal rows of the open-lesson requests, oldest first. */
function lessonRows(mock: TestMock): AuditLog[] {
  return mock.store.auditLogs
    .all()
    .filter((row) => row.action.startsWith("open_lesson."))
    .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
}

describe("studentStudy.getProgressTopics", () => {
  it("gives a student with marks the marked topics in bank order, every number of each with its status", async () => {
    const mock = await signedIn("ilya@example.com");
    const { topics } = await mock.api.studentStudy.getProgressTopics();
    assert.ok(topics.length > 0);

    const bankOrder = mock.ctx.q.topicsOrdered().map((topic) => topic.id);
    const positions = topics.map((topic) => bankOrder.indexOf(topic.id));
    assert.ok(positions.every((position) => position >= 0));
    assert.deepEqual(positions, [...positions].sort((left, right) => left - right));

    for (const topic of topics) {
      const bank = mock.ctx.q.numbersOfTopic(topic.id);
      assert.deepEqual(
        topic.numbers.map((entry) => entry.number),
        bank.map((row) => row.number),
        topic.title,
      );
      const { green, yellow, red, none, total } = topic.counts;
      assert.equal(total, bank.length);
      assert.equal(green + yellow + red + none, total);
      assert.ok(green + yellow + red > 0, `${topic.title} has a coloured mark`);
      assert.equal(topic.numbers.filter((entry) => entry.status === "GREEN").length, green);
      assert.equal(topic.numbers.filter((entry) => entry.status === null).length, none);
    }
  });

  it("is empty for a student without marks", async () => {
    const mock = await signedIn("timur@example.com");
    assert.deepEqual(await mock.api.studentStudy.getProgressTopics(), { topics: [] });
  });

  it("is a student method: no session → 401, staff → 403", async () => {
    const anonymous = createTestMock();
    await rejects(anonymous.api.studentStudy.getProgressTopics(), "sessionExpired", 401);
    for (const login of ["teacher@example.com", "dev@example.com"]) {
      const mock = await signedIn(login);
      await rejects(mock.api.studentStudy.getProgressTopics(), "unauthorized", 403);
    }
  });

  it("honours an aborted signal", async () => {
    const mock = await signedIn("ilya@example.com");
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(mock.api.studentStudy.getProgressTopics({ signal: controller.signal }));
  });
});

describe("studentStudy.getNumberDetail — the tasks PDF of the topic", () => {
  it("names the topic's tasks file when it has one and null when it has none", async () => {
    const mock = await signedIn("ilya@example.com");

    const withFile = await mock.api.studentStudy.getNumberDetail("124");
    assert.equal(withFile.topic.id, TOPIC.linear);
    assert.equal(withFile.number.conditionLatex, null);
    const file = mock.store.topics.get(TOPIC.linear)?.homeworkFileId;
    assert.ok(file);
    assert.equal(withFile.topic.tasksFile?.id, file);
    assert.ok(withFile.topic.tasksFile?.originalName);

    const withoutFile = await mock.api.studentStudy.getNumberDetail("310");
    assert.equal(withoutFile.topic.id, TOPIC.derivative);
    assert.equal(withoutFile.topic.tasksFile, null);
  });
});

describe("open-lesson requests — journal rows (§2.14)", () => {
  it("writes one DATA row per sign-up and per cancel, with the student as the actor", async () => {
    const mock = await signedIn("ilya@example.com");
    await mock.api.studentStudy.signUpForLesson("les_open_avail");
    await mock.api.studentStudy.cancelLessonSignup("les_open_avail");

    const rows = lessonRows(mock);
    assert.deepEqual(
      rows.map((row) => [row.category, row.action, row.actorId, row.targetType, row.targetId]),
      [
        ["DATA", "open_lesson.signup", "usr_ilya", "Lesson", "les_open_avail"],
        ["DATA", "open_lesson.signup_cancel", "usr_ilya", "Lesson", "les_open_avail"],
      ],
    );
    for (const row of rows) {
      assert.equal(row.outcome, "ok");
      assert.ok(row.targetLabel);
      assert.deepEqual(row.meta && { lessonId: row.meta.lessonId, studentId: row.meta.studentId }, { lessonId: "les_open_avail", studentId: "usr_ilya" });
    }
  });

  it("writes a row when a request to join is made and when it is withdrawn", async () => {
    const mock = await signedIn("ilya@example.com");
    await mock.api.studentStudy.requestToJoinLesson("les_live");
    await mock.api.studentStudy.withdrawJoinRequest("les_live");
    assert.deepEqual(
      lessonRows(mock).map((row) => [row.action, row.targetId]),
      [
        ["open_lesson.join_request", "les_live"],
        ["open_lesson.join_withdraw", "les_live"],
      ],
    );
  });

  it("writes nothing for a refused request or a repeated sign-up", async () => {
    const mock = await signedIn("ilya@example.com");
    await rejects(mock.api.studentStudy.signUpForLesson("les_open_full"), "lessonFull", 409);
    await rejects(mock.api.studentStudy.cancelLessonSignup("les_open_past"), "cancelClosed", 409);
    assert.equal(lessonRows(mock).length, 0);

    await mock.api.studentStudy.signUpForLesson("les_open_avail");
    await mock.api.studentStudy.signUpForLesson("les_open_avail");
    assert.equal(lessonRows(mock).length, 1);
  });
});
