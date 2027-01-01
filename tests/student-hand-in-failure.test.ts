// What a homework remembers of a hand-in that has not come through (people, round 5): until it is handed in, closed, or is about
// other photos; the reason is the server's own words or nothing.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { QueryClient } from "@tanstack/query-core";

import { ApiError } from "@/api/errors";
import { boardAnswerStands, keepBoardAnswer, readBoardAnswer, type BoardAnswer } from "@/screens/student/work/board-answer";
import { handInFailureStands, handInReason, keepHandInFailure, serverReason, type HandInFailure } from "@/screens/student/work/hand-in-failure";
import { isPersistableQueryKey } from "@/services/query/persist-policy";

const failure: HandInFailure = { reason: null, checkId: "c1", photos: 2, spoken: false };

describe("a hand-in that has not come through", () => {
  it("stands while the page has the same last check and as many photos", () => {
    assert.equal(handInFailureStands(failure, { checkId: "c1", photos: 2 }), true);
    // Only the answer was lost: there is a newer check.
    assert.equal(handInFailureStands(failure, { checkId: "c2", photos: 0 }), false);
    // One more photo, one less: another hand-in.
    assert.equal(handInFailureStands(failure, { checkId: "c1", photos: 3 }), false);
    assert.equal(handInFailureStands({ ...failure, checkId: null }, { checkId: null, photos: 2 }), true);
    assert.equal(handInFailureStands(null, { checkId: "c1", photos: 2 }), false);
  });

  it("says what the server has said, and of a lost connection nothing: the strip on top does", () => {
    assert.equal(serverReason(new ApiError({ code: "rateLimited", status: 429, message: "Лимит на сегодня" })), "Лимит на сегодня");
    assert.equal(serverReason(ApiError.network("Нет связи")), null);
    assert.equal(serverReason(new Error("left")), null);
  });

  it("is kept beside the answers — a sign-out takes it along — and never on the disk", () => {
    const client = new QueryClient();
    keepHandInFailure(client, "hw", failure);
    const [query] = client.getQueryCache().getAll();
    assert.deepEqual(query?.state.data, failure);
    assert.equal(isPersistableQueryKey(query?.queryKey ?? []), false);
    client.clear();
    assert.equal(client.getQueryCache().getAll().length, 0);
  });

  // Полина, round 10: «Слишком много запросов. Подождите немного…» — of what, and on «вы».
  it("too many of them in an hour are called that; the day's budget, which has the same code, is not", () => {
    const words = { tooOften: "Слишком много сдач за час", many: "Сдавай сразу несколько номеров" };
    const refused = (retryAfterSeconds: number) => new ApiError({ code: "rateLimited", status: 429, message: "Слишком много запросов.", retryAfterSeconds });
    assert.equal(handInReason(refused(14 * 60), words), "Слишком много сдач за час. Сдавай сразу несколько номеров");
    assert.equal(handInReason(refused(14 * 60), { tooOften: words.tooOften }), "Слишком много сдач за час");
    assert.equal(handInReason(refused(7 * 60 * 60), words), "Слишком много запросов.");
    assert.equal(handInReason(new ApiError({ code: "dailyLimit", status: 429, message: "На сегодня всё" }), words), "На сегодня всё");
    assert.equal(handInReason(ApiError.network("Нет связи"), words), null);
  });
});

// Мария, round 10: «Сдать» on the whiteboard, at once «К занятию», and nobody told her that the lesson had asked which number it was.
describe("what the lesson has said to a frame of the whiteboard after he had left", () => {
  const answer: BoardAnswer = { area: { page: 1, box: { minX: 0, minY: 0, maxX: 10, maxY: 10 } }, items: [{ id: "a", number: "120", isExtra: false }], reason: null, after: null, spoken: false };

  it("is kept for the lesson, in memory alone, until it is handed in or dropped", () => {
    const client = new QueryClient();
    keepBoardAnswer(client, "les", null);
    assert.equal(client.getQueryCache().getAll().length, 0);
    keepBoardAnswer(client, "les", answer);
    assert.deepEqual([readBoardAnswer(client, "les"), readBoardAnswer(client, "other")], [answer, null]);
    assert.equal(isPersistableQueryKey(client.getQueryCache().getAll()[0].queryKey), false);
    keepBoardAnswer(client, "les", null);
    assert.equal(readBoardAnswer(client, "les"), null);
  });

  it("only the answer was lost: a newer hand-in of the lesson is this one", () => {
    const lost: BoardAnswer = { ...answer, items: null, after: 1000 };
    assert.equal(boardAnswerStands(lost, 1000), true);
    assert.equal(boardAnswerStands(lost, null), true);
    assert.equal(boardAnswerStands(lost, 1001), false);
    assert.equal(boardAnswerStands({ ...lost, after: null }, 1001), true);
    assert.equal(boardAnswerStands(null, null), false);
  });
});
