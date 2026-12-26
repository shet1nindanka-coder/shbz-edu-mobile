// The requests in which the photos of a homework go, and what an answer says of each: src/domain/photo-batch.ts (95-sync-student §2.2, §3.5).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PhotoUpload } from "../src/api/types";
import { alreadyAttached, arrivedShots, batchParts, isTooHeavy, localShots, partBytes, type BatchPhoto } from "../src/domain/photo-batch";

const MIB = 1024 * 1024;
const file = (name: string, size = MIB): PhotoUpload => ({ uri: `file:///cache/${name}`, name, mimeType: "image/jpeg", size });
const batch = (...keys: string[]): BatchPhoto[] => keys.map((key) => ({ key, file: file(`${key}.jpg`) }));

describe("photo batch: what the server passes over", () => {
  // Мария, round 2: the same shot added twice vanished without a word.
  it("a file the server has already is told of — not when it was sent before, when only the answer may have been lost", () => {
    const answer = (photos: number, rejected = 0) => ({ photos: Array(photos).fill({}), rejected: Array(rejected).fill("") });
    const part = batch("a", "b", "c");
    assert.equal(alreadyAttached(part, answer(3)), 0);
    assert.equal(alreadyAttached(part, answer(1, 1)), 1);
    assert.equal(alreadyAttached(part, answer(0)), 3);
    assert.equal(alreadyAttached(part.map((photo) => ({ ...photo, tried: true })), answer(0)), 0);
  });
});

describe("an attached photo goes on as the shot it was made of (Артём, round 3)", () => {
  const part = batch("a", "b", "c");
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

describe("a lost answer: which shots have arrived after all (round 5)", () => {
  const sent = (key: string, name: string, before: string[] | null) => ({ key, file: file(name), tried: true, before });
  const there = (...ids: [id: string, name: string][]) => ids.map(([id, originalName]) => ({ id, fileId: `f-${id}`, originalName }));
  const keys = (found: { photo: { key: string }; fileId: string }[]) => found.map(({ photo, fileId }) => `${photo.key}=${fileId}`);

  it("a photo of the same name that was not there when the shot was sent, one for each shot", () => {
    assert.deepEqual(keys(arrivedShots([sent("a", "a.jpg", []), sent("b", "b.jpg", [])], there(["1", "a.jpg"]))), ["a=f-1"]);
    assert.deepEqual(keys(arrivedShots([sent("a", "photo.jpg", ["1"]), sent("b", "photo.jpg", ["1"])], there(["1", "photo.jpg"], ["2", "photo.jpg"]))), ["a=f-2"]);
  });

  it("an older photo of that name is another one; where nothing is known, nothing is concluded", () => {
    assert.deepEqual(arrivedShots([sent("a", "photo.jpg", ["1"])], there(["1", "photo.jpg"])), []);
    assert.deepEqual(arrivedShots([sent("a", "photo.jpg", null)], there(["1", "photo.jpg"])), []);
  });
});

describe("photo batch: requests of up to 15 MB", () => {
  const photos = (...sizes: number[]): BatchPhoto[] => sizes.map((size, index) => ({ key: String(index), file: file(`${index}.jpg`, size) }));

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
});
