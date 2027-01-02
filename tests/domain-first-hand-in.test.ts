// «He has never handed in anything»: one rule for the line about who sets the marks, the card of a homework and the hints of a new pupil (102 R6).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";

import { hasHandedInNothing, type FirstHandInHomeworks } from "@/domain/first-hand-in";

import { createTestMock } from "@/mock/testing";

type Homework = FirstHandInHomeworks["assignments"][number];
const homework = (fields: Partial<Homework> = {}): Homework => ({ latestCheckStatus: null, photosReviewed: false, sentWithoutAi: false, photosCount: 0, ...fields });
const list = (assignments: Homework[], fields: Partial<FirstHandInHomeworks> = {}): FirstHandInHomeworks => ({ available: true, aiMode: "on", assignments, ...fields });

test("nothing is handed in: no homework at all, or homeworks nobody has checked or looked at", () => {
  for (const aiMode of ["on", "ask", "off"] as const) {
    assert.equal(hasHandedInNothing(list([], { aiMode })), true);
    assert.equal(hasHandedInNothing(list([homework(), homework()], { aiMode })), true);
  }
});

test("a check in any state is a hand-in, one that failed, too", () => {
  for (const latestCheckStatus of ["PENDING", "CHECKING", "DONE", "FAILED"]) {
    assert.equal(hasHandedInNothing(list([homework(), homework({ latestCheckStatus })])), false, latestCheckStatus);
  }
});

test("photos are handed in when they go to the teacher as they are; attached for the AI they still wait for the press", () => {
  const attached = homework({ photosCount: 2 });

  assert.equal(hasHandedInNothing(list([attached])), true);
  assert.equal(hasHandedInNothing(list([attached], { aiMode: "ask" })), true);
  assert.equal(hasHandedInNothing(list([attached], { aiMode: "off" })), false);
  // The AI was allowed after that: what he has done once stays done, and the line does not come back (102 · 9.12).
  assert.equal(hasHandedInNothing(list([{ ...attached, sentWithoutAi: true }])), false);
  assert.equal(hasHandedInNothing(list([homework({ sentWithoutAi: true })])), true, "the photos are deleted");
  assert.equal(hasHandedInNothing(list([homework({ photosReviewed: true, photosCount: 1 })])), false, "a teacher has looked");
});

test("no table of homeworks: nothing is known of him, so nothing is claimed", () => {
  assert.equal(hasHandedInNothing(list([], { available: false })), false);
});

test("of the demo pupils it is true of those who have done nothing", async () => {
  const firstTime = async (login: string) => {
    const mock = createTestMock();
    await mock.signIn(login);
    return hasHandedInNothing(await mock.api.studentWork.listHomeworks());
  };

  assert.equal(await firstTime("timur@example.com"), true);
  assert.equal(await firstTime("ilya@example.com"), false);
});
