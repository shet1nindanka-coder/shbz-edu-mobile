// Ported from the site (tests/lesson-list.test.ts): the same cases against the ported module, and the [MOBILE]
// `nextLessonShow`.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";
import { LESSON_LIST_MAX, LESSON_LIST_STEP, nextLessonListHref, nextLessonShow, parseLessonListShow, togglePastLessonsHref } from "@/domain/lesson-list";

test("parseLessonListShow: мусор и крайности приводятся к порции и потолку", () => {
  assert.deepEqual(parseLessonListShow({}), { upcoming: LESSON_LIST_STEP, past: 0 });
  assert.deepEqual(parseLessonListShow({ upcoming: "abc", past: "-5" }), { upcoming: LESSON_LIST_STEP, past: LESSON_LIST_STEP });
  assert.deepEqual(parseLessonListShow({ upcoming: "60", past: ["90", "1"] }), { upcoming: 60, past: 90 });
  assert.equal(parseLessonListShow({ past: "999999" }).past, LESSON_LIST_MAX);
});

test("nextLessonListHref: растёт только нужный раздел, второй сохраняется", () => {
  const first = parseLessonListShow({ past: "30" });

  assert.equal(nextLessonListHref("/teacher/lessons", first, "past", 500), "/teacher/lessons?past=60");
  assert.equal(nextLessonListHref("/teacher/lessons", { upcoming: 60, past: 60 }, "past", 500), "/teacher/lessons?upcoming=60&past=90");
  assert.equal(nextLessonListHref("/teacher/lessons", first, "past", 30), null);
  assert.equal(nextLessonListHref("/teacher/lessons", { upcoming: 30, past: LESSON_LIST_MAX }, "past", 5000), null);
  assert.equal(nextLessonListHref("/teacher/lessons", { upcoming: 30, past: 0 }, "upcoming", 500), "/teacher/lessons?upcoming=60");
  assert.equal(nextLessonListHref("/teacher/lessons", { upcoming: 30, past: 30 }, "upcoming", 500), "/teacher/lessons?upcoming=60&past=30");
});

test("togglePastLessonsHref: раскрывает и сворачивает прошедшие, «Ближайшие» не трогает", () => {
  assert.equal(togglePastLessonsHref("/teacher/lessons", parseLessonListShow({})), "/teacher/lessons?past=30");
  assert.equal(togglePastLessonsHref("/teacher/lessons", { upcoming: 30, past: 90 }), "/teacher/lessons");
  assert.equal(togglePastLessonsHref("/teacher/lessons", { upcoming: 60, past: 30 }), "/teacher/lessons?upcoming=60");
});

test("nextLessonShow: the next portion for a screen without an address; null when all rows or the ceiling are shown", () => {
  assert.equal(nextLessonShow(30, 500), 60);
  assert.equal(nextLessonShow(30, 31), 60);
  assert.equal(nextLessonShow(30, 30), null);
  assert.equal(nextLessonShow(30, 12), null);
  assert.equal(nextLessonShow(LESSON_LIST_MAX - 10, 5000), LESSON_LIST_MAX);
  assert.equal(nextLessonShow(LESSON_LIST_MAX, 5000), null);
});
