// Ported from the site (tests/student-starter.test.ts, 93-sync-student §6): «С чего начать» only for a newcomer.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";

import { showStudentStarter } from "../src/domain/student-starter";

const empty = { homeworkCount: 0, progressTopicCount: 0, currentStreak: 0, solvedThisWeek: 0 };

test("showStudentStarter: a new student with no homework and no marks gets «С чего начать»", () => {
  assert.equal(showStudentStarter(empty), true);
});

test("showStudentStarter: homework, marks or a streak — the usual home", () => {
  assert.equal(showStudentStarter({ ...empty, homeworkCount: 1 }), false);
  assert.equal(showStudentStarter({ ...empty, progressTopicCount: 1 }), false);
  assert.equal(showStudentStarter({ ...empty, currentStreak: 2 }), false);
  assert.equal(showStudentStarter({ ...empty, solvedThisWeek: 1 }), false);
});
