// What a question does with a refusal (docs/qa/round-05.md): it closes only when it has worked, or when there is nothing to press again.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import test from "node:test";
import assert from "node:assert/strict";

import { ApiError } from "@/api";
import { closesQuestion, isFinalRefusal, refusalText } from "@/screens/planner/shared/refusal";

const network = new ApiError({ code: "network", message: "Нет связи с сервером.", status: 0 });
const limited = new ApiError({ code: "rateLimited", message: "Слишком много запросов.", status: 429, retryAfterSeconds: 12 });
const gone = new ApiError({ code: "lessonNotFound", message: "Занятие не найдено.", status: 404 });

test("refusalText: a lost connection says what was not done, the server speaks for itself, a final one is not said here", () => {
  assert.equal(refusalText(null, "Не удалось удалить занятие."), null);
  assert.equal(refusalText(network, "Не удалось удалить занятие."), "Не удалось удалить занятие.");
  assert.equal(refusalText(limited, "Не удалось удалить занятие."), "Слишком много запросов.");
  assert.equal(refusalText(gone, "Не удалось удалить занятие."), null);
});

test("closesQuestion: after an answer, or when it cannot be pressed again; never after a lost connection", () => {
  let closed = 0;
  const callbacks = closesQuestion(() => (closed += 1));
  callbacks.onError(network);
  callbacks.onError(limited);
  assert.equal(closed, 0);
  callbacks.onError(gone);
  assert.equal(closed, 1);
  callbacks.onSuccess();
  assert.equal(closed, 2);
  for (const code of ["draftNotFound", "alreadyStarted", "alreadyFinished", "deleteOnlyPrimary", "releaseClosed", "lessonNotActive"] as const) {
    assert.equal(isFinalRefusal(new ApiError({ code, message: "…", status: 409 })), true, code);
  }
});
