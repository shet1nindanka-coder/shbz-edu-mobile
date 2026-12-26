// The photos of a homework on their way to the server: src/screens/student/work/photo-batch.ts (95-sync-student §2.2, §3.5).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { ApiError } from "../src/api/errors";
import type { PhotoUpload } from "../src/api/types";
import { alreadyAttached, batchParts, isFileRefusal, isTooHeavy, localShots, partBytes, photoBatchReducer, type BatchPhoto, type PhotoBatchEvent } from "../src/screens/student/work/photo-batch";

const MIB = 1024 * 1024;

const file = (name: string, size = MIB): PhotoUpload => ({ uri: `file:///cache/${name}`, name, mimeType: "image/jpeg", size });
const added = (...keys: string[]): PhotoBatchEvent => ({ type: "added", photos: keys.map((key) => ({ key, file: file(`${key}.jpg`) })) });
const run = (...events: PhotoBatchEvent[]): BatchPhoto[] => events.reduce(photoBatchReducer, []);
const seen = (photos: readonly BatchPhoto[]) => photos.map((photo) => `${photo.key}:${photo.status}`);

describe("photo batch: a photo leaves the list only when the server has answered for it", () => {
  it("added photos are being sent, in the order they came", () => {
    assert.deepEqual(seen(run(added("a", "b"), added("c"))), ["a:sending", "b:sending", "c:sending"]);
  });

  it("a part that went through leaves the list; a part that failed stays and waits", () => {
    const state = run(added("a", "b", "c", "d"), { type: "partSent", keys: ["a", "b"] }, { type: "partFailed", keys: ["c", "d"] });
    assert.deepEqual(seen(state), ["c:failed", "d:failed"]);
    // The file itself is kept: a camera shot is nowhere else.
    assert.equal(state[0]?.file.uri, "file:///cache/c.jpg");
  });

  it("«Повторить» sends every photo that was not sent, and only those", () => {
    const state = run(added("a", "b"), { type: "partFailed", keys: ["a"] }, { type: "retried" });
    assert.deepEqual(seen(state), ["a:sending", "b:sending"]);
    const untouched = run(added("a"));
    assert.equal(photoBatchReducer(untouched, { type: "retried" })[0], untouched[0]);
  });

  // Мария, round 2: the same shot added twice vanished without a word.
  it("a file the server has already is told of — not after «Повторить», when only the answer may have been lost", () => {
    const answer = (photos: number, rejected = 0) => ({ photos: Array(photos).fill({}), rejected: Array(rejected).fill("") });
    const part = run(added("a", "b", "c"));
    assert.equal(alreadyAttached(part, answer(3)), 0);
    assert.equal(alreadyAttached(part, answer(1, 1)), 1);
    assert.equal(alreadyAttached(part, answer(0)), 3);
    const again = run(added("a", "b"), { type: "partFailed", keys: ["a", "b"] }, { type: "retried" });
    assert.equal(alreadyAttached(again, answer(0)), 0);
  });

  it("✕ takes off a photo that was not sent; one being sent cannot be taken back", () => {
    const state = run(added("a", "b"), { type: "partFailed", keys: ["a"] });
    assert.deepEqual(seen(photoBatchReducer(state, { type: "removed", key: "a" })), ["b:sending"]);
    assert.deepEqual(seen(photoBatchReducer(state, { type: "removed", key: "b" })), ["a:failed", "b:sending"]);
  });
});

describe("an attached photo goes on as the shot it was made of (Артём, round 3)", () => {
  const part = run(added("a", "b", "c"));
  const attached = (...names: string[]) => names.map((name) => ({ fileId: `f-${name}`, originalName: `${name}.jpg` }));
  it("the server answers in the order they were sent", () => {
    assert.deepEqual(localShots(part, attached("x", "y", "z")), {
      "f-x": { key: "a", uri: "file:///cache/a.jpg" },
      "f-y": { key: "b", uri: "file:///cache/b.jpg" },
      "f-z": { key: "c", uri: "file:///cache/c.jpg" },
    });
  });
  it("some were left out: only a name that is there once is sure", () => {
    assert.deepEqual(localShots(part, attached("c")), { "f-c": { key: "c", uri: "file:///cache/c.jpg" } });
    const twins = part.map((photo) => ({ ...photo, file: { ...photo.file, name: "photo.jpg" } }));
    assert.deepEqual(localShots(twins, attached("photo")), {});
  });
});

describe("photo batch: requests of up to 15 MB", () => {
  const photos = (...sizes: number[]): BatchPhoto[] => sizes.map((size, index) => ({ key: String(index), file: file(`${index}.jpg`, size), status: "sending" }));

  it("splits in order; exactly 15 MB is one request", () => {
    const parts = batchParts(photos(6 * MIB, 6 * MIB, 6 * MIB, 3 * MIB, 6 * MIB));
    assert.deepEqual(parts.map((part) => part.map((photo) => photo.key)), [["0", "1"], ["2", "3", "4"]]);
    assert.equal(partBytes(parts[1] ?? []), 15 * MIB);
    assert.equal(parts.some(isTooHeavy), false);
    assert.deepEqual(batchParts([]), []);
  });

  it("a photo heavier than the limit by itself is a part of its own and is not sent", () => {
    const parts = batchParts(photos(MIB, 16 * MIB, MIB));
    assert.deepEqual(parts.map((part) => part.map((photo) => photo.key)), [["0"], ["1"], ["2"]]);
    assert.deepEqual(parts.map(isTooHeavy), [false, true, false]);
  });

  it("only a refusal of the files themselves lets the next request go", () => {
    const refusal = (status: number, code: "uploadRejected" | "uploadUnsupportedType" | "rateLimited" | "serverBusy" | "photoLimit") => new ApiError({ status, code, message: "" });
    assert.equal(isFileRefusal(refusal(400, "uploadRejected")), true);
    assert.equal(isFileRefusal(refusal(400, "uploadUnsupportedType")), true);
    for (const failure of [refusal(429, "rateLimited"), refusal(503, "serverBusy"), refusal(400, "photoLimit"), ApiError.network("нет связи")]) {
      assert.equal(isFileRefusal(failure), false, failure.code);
    }
  });
});
