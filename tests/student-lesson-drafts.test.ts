// Shots of a lesson that were taken and not sent (docs/qa, round 1: fix 38): they wait for their number.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { PhotoUpload } from "../src/api/types";
import { NO_DRAFTS, addShots, draftOf, openDrafts, removeShot, withoutDraft } from "../src/screens/student/work/lesson-drafts";

const shot = (name: string): PhotoUpload => ({ uri: `file:///${name}`, name, mimeType: "image/jpeg", size: 1 });
const names = (drafts: typeof NO_DRAFTS, id: string) => draftOf(drafts, id).map((photo) => photo.name);

describe("shots kept with their number", () => {
  const drafts = addShots(addShots(NO_DRAFTS, "402", [shot("a"), shot("b")], 3), "403", [shot("c")], 3);

  it("every number has its own, three at most", () => {
    assert.deepEqual([names(drafts, "402"), names(drafts, "403"), names(drafts, "404")], [["a", "b"], ["c"], []]);
    assert.deepEqual(names(addShots(drafts, "402", [shot("d"), shot("e")], 3), "402"), ["a", "b", "d"]);
    assert.deepEqual(draftOf(drafts, null), []);
  });

  it("they go when sent or taken off", () => {
    assert.deepEqual(names(removeShot(drafts, "402", 0), "402"), ["b"]);
    assert.deepEqual(names(withoutDraft(drafts, "402"), "402"), []);
    assert.deepEqual(names(withoutDraft(drafts, "402"), "403"), ["c"]);
  });

  it("a number closed meanwhile, or gone from the set, drops them; the others keep theirs", () => {
    const open = (id: string, closed = false) => ({ id, closed });
    assert.equal(openDrafts(drafts, [open("402"), open("403")]), drafts);
    assert.deepEqual(Object.keys(openDrafts(drafts, [open("402", true), open("403")])), ["403"]);
    assert.deepEqual(Object.keys(openDrafts(drafts, [open("402")])), ["402"]);
  });
});
