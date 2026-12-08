// Ported from the site (tests/homework-edit.test.ts): the same cases against the ported module.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import {
  canRequestHomeworkEdit,
  HOMEWORK_EDIT_IN_FLIGHT_MS,
  HOMEWORK_EDIT_RESULT_VISIBLE_MS,
  HOMEWORK_EDIT_STALE_MS,
  isHomeworkEditPending,
  parseHomeworkAiEditState,
  planHomeworkEdit,
  toHomeworkAiEditView
} from "@/domain/homework-edit";

const current = [
  { homeworkNumberId: "a", locked: false },
  { homeworkNumberId: "b", locked: true },
  { homeworkNumberId: "c", locked: false }
];
const none = new Set<string>();

test("planHomeworkEdit: убирает и добавляет, номера в работе не трогает", () => {
  assert.deepEqual(
    planHomeworkEdit({ current, removeNumberIds: ["a", "b"], addNumberIds: ["x", "y"], solvedNumberIds: none, maxItems: 40 }),
    { remove: ["a"], add: ["x", "y"] }
  );
});

test("planHomeworkEdit: решённый номер не выдаётся повторно, номер из набора не добавляется дважды", () => {
  assert.deepEqual(
    planHomeworkEdit({
      current,
      removeNumberIds: [],
      addNumberIds: ["x", "c", "solved", "x"],
      solvedNumberIds: new Set(["solved"]),
      maxItems: 40
    }),
    { remove: [], add: ["x"] }
  );
});

test("planHomeworkEdit: в ДЗ не больше maxItems номеров — добавления обрезаются с учётом убранного", () => {
  assert.deepEqual(
    planHomeworkEdit({ current, removeNumberIds: ["a"], addNumberIds: ["x", "y", "z"], solvedNumberIds: none, maxItems: 4 }),
    { remove: ["a"], add: ["x", "y"] }
  );
  assert.deepEqual(
    planHomeworkEdit({ current, removeNumberIds: [], addNumberIds: ["x"], solvedNumberIds: none, maxItems: 3 }),
    null
  );
});

test("planHomeworkEdit: менять нечего или ДЗ стало бы пустым — null", () => {
  assert.equal(planHomeworkEdit({ current, removeNumberIds: ["b"], addNumberIds: [], solvedNumberIds: none, maxItems: 40 }), null);
  assert.equal(planHomeworkEdit({ current, removeNumberIds: [], addNumberIds: [], solvedNumberIds: none, maxItems: 40 }), null);

  const unlocked = [{ homeworkNumberId: "a", locked: false }];
  assert.equal(planHomeworkEdit({ current: unlocked, removeNumberIds: ["a"], addNumberIds: [], solvedNumberIds: none, maxItems: 40 }), null);
  // Замена единственного номера — не пустое ДЗ.
  assert.deepEqual(
    planHomeworkEdit({ current: unlocked, removeNumberIds: ["a"], addNumberIds: ["x"], solvedNumberIds: none, maxItems: 40 }),
    { remove: ["a"], add: ["x"] }
  );
});

test("parseHomeworkAiEditState: читает состояние из базы, мусор — null", () => {
  assert.equal(parseHomeworkAiEditState(null), null);
  assert.equal(parseHomeworkAiEditState({ status: "weird", requestedAt: "2026-12-01T10:00:00.000Z" }), null);
  assert.equal(parseHomeworkAiEditState({ status: "pending" }), null);
  assert.deepEqual(
    parseHomeworkAiEditState({
      status: "done",
      requestedAt: "2026-12-01T10:00:00.000Z",
      finishedAt: "2026-12-01T10:00:40.000Z",
      instruction: "убери 283005",
      topicIds: ["t1", 5],
      summary: "Убрал один номер.",
      removed: 1,
      added: "2"
    }),
    {
      status: "done",
      requestedAt: "2026-12-01T10:00:00.000Z",
      finishedAt: "2026-12-01T10:00:40.000Z",
      instruction: "убери 283005",
      topicIds: ["t1"],
      error: undefined,
      summary: "Убрал один номер.",
      removed: 1,
      added: undefined
    }
  );
});

test("правка, идущая дольше порога, считается потерянной и показывается как неудача", () => {
  const requestedAt = "2026-12-01T10:00:00.000Z";
  const state = parseHomeworkAiEditState({ status: "pending", requestedAt, instruction: "добавь два номера" });
  const start = new Date(requestedAt).getTime();

  assert.equal(isHomeworkEditPending(state, start + 60_000), true);
  assert.equal(isHomeworkEditPending(state, start + HOMEWORK_EDIT_STALE_MS + 1), false);
  assert.equal(toHomeworkAiEditView(state, start + 60_000)?.status, "pending");
  assert.deepEqual(toHomeworkAiEditView(state, start + HOMEWORK_EDIT_STALE_MS + 1), {
    status: "failed",
    requestedAt,
    instruction: "добавь два номера",
    error: "failed",
    summary: null,
    removed: 0,
    added: 0,
    canRetry: true
  });
  assert.equal(toHomeworkAiEditView(null, start), null);
});

test("повторить правку можно, когда прежняя не идёт или идёт дольше обычного", () => {
  const requestedAt = "2026-12-01T10:00:00.000Z";
  const start = new Date(requestedAt).getTime();
  const pending = parseHomeworkAiEditState({ status: "pending", requestedAt, instruction: "убери 283005" });
  const done = parseHomeworkAiEditState({ status: "done", requestedAt, instruction: "убери 283005" });

  // Только что запрошена — второй запуск дал бы две параллельные правки.
  assert.equal(canRequestHomeworkEdit(pending, start + 30_000), false);
  assert.equal(toHomeworkAiEditView(pending, start + 30_000)?.canRetry, false);
  // Идёт дольше обычного (сервер могли перезапустить) — карточка уже предлагает попросить заново.
  assert.equal(canRequestHomeworkEdit(pending, start + HOMEWORK_EDIT_IN_FLIGHT_MS), true);
  assert.equal(toHomeworkAiEditView(pending, start + HOMEWORK_EDIT_IN_FLIGHT_MS)?.status, "pending");
  assert.equal(toHomeworkAiEditView(pending, start + HOMEWORK_EDIT_IN_FLIGHT_MS)?.canRetry, true);
  assert.equal(canRequestHomeworkEdit(done, start + 1000), true);
  assert.equal(canRequestHomeworkEdit(null, start), true);
});

test("итог правки виден на карточке час, дальше карточка его не показывает", () => {
  const requestedAt = "2026-12-01T10:00:00.000Z";
  const finishedAt = "2026-12-01T10:01:00.000Z";
  const finished = new Date(finishedAt).getTime();
  const done = parseHomeworkAiEditState({ status: "done", requestedAt, finishedAt, instruction: "убери 283005", removed: 1 });
  const failed = parseHomeworkAiEditState({ status: "failed", requestedAt, finishedAt, instruction: "убери 283005", error: "editNoChanges" });

  assert.equal(toHomeworkAiEditView(done, finished + 5 * 60_000)?.status, "done");
  assert.equal(toHomeworkAiEditView(done, finished + HOMEWORK_EDIT_RESULT_VISIBLE_MS + 1), null);
  assert.equal(toHomeworkAiEditView(failed, finished + 5 * 60_000)?.error, "editNoChanges");
  assert.equal(toHomeworkAiEditView(failed, finished + HOMEWORK_EDIT_RESULT_VISIBLE_MS + 1), null);

  // Потерянная правка (сервер перезапустили) тоже не висит на карточке вечно.
  const pending = parseHomeworkAiEditState({ status: "pending", requestedAt, instruction: "убери 283005" });
  const start = new Date(requestedAt).getTime();
  assert.equal(toHomeworkAiEditView(pending, start + HOMEWORK_EDIT_STALE_MS + HOMEWORK_EDIT_RESULT_VISIBLE_MS + 1), null);
});
