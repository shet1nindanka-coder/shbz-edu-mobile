// What is said of an action that did not happen, and how long a window waits for a page to be read again (round 5):
// `failedActionText` of src/api/errors.ts, src/services/query/until-read-again.ts.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError, errorText, failedActionText } from "@/api/errors";
import { READ_AGAIN_MS, untilReadAgain } from "@/services/query/until-read-again";

const FALLBACK = "Не удалось удалить занятие.";

describe("failedActionText", () => {
  it("no answer: what was not done, not «нет связи»; a read keeps the words of the connection", () => {
    const failure = ApiError.network("Нет связи с сервером.");
    assert.equal(failedActionText(failure, FALLBACK), FALLBACK);
    assert.equal(errorText(failure, FALLBACK), "Нет связи с сервером.");
  });

  it("a refusal keeps the words of the server; what is no answer of it at all is the fallback", () => {
    assert.equal(failedActionText(new ApiError({ code: "rateLimited", status: 429, message: "Слишком часто.", retryAfterSeconds: 30 }), FALLBACK), "Слишком часто.");
    assert.equal(failedActionText(new ApiError({ code: "serviceUnavailable", status: 503, message: "Сервис временно недоступен." }), FALLBACK), "Сервис временно недоступен.");
    assert.equal(failedActionText(new Error("boom"), FALLBACK), FALLBACK);
  });
});

describe("untilReadAgain", () => {
  it("goes with the read; a read that fails holds nothing up", async () => {
    let read = false;
    await untilReadAgain(async () => {
      read = true;
    });
    assert.equal(read, true);
    await untilReadAgain(() => Promise.reject(new Error("network")));
  });

  it("a read that stands still without a connection is waited for no longer than four seconds", async () => {
    assert.equal(READ_AGAIN_MS, 4_000);
    const began = Date.now();
    await untilReadAgain(() => new Promise(() => undefined), 40);
    assert.ok(Date.now() - began < 1_000);
  });
});
