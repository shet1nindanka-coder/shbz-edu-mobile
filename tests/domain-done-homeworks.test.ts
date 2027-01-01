// The order of the homeworks that are done, one for the pupil and the teacher (round 9).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import test from "node:test";

import { byNewestDone, doneDay, doneDayText } from "@/domain/done-homeworks";
import { SCHOOL_ZONE } from "@/domain/time-zone";

const homework = (id: string, createdAt: string, deadlineAt: string | null = null) => ({ id, createdAt, deadlineAt });

test("doneDay: the deadline, or the day it was given", () => {
  assert.equal(doneDay(homework("a", "2026-10-01T10:00:00.000Z", "2026-10-05T17:00:00.000Z")), "2026-10-05T17:00:00.000Z");
  assert.equal(doneDay(homework("a", "2026-10-01T10:00:00.000Z")), "2026-10-01T10:00:00.000Z");
});

// Мария, round 9: «30 дек.» on the 28th — «Я выполнила это послезавтра?»
test("doneDayText: a deadline that is ahead says that it is one", () => {
  const text = (deadlineAt: string | null) =>
    doneDayText(homework("a", "2026-12-20T10:00:00.000Z", deadlineAt), { now: Date.parse("2026-12-28T13:30:00.000Z"), by: "до {date}", locale: "ru", zone: SCHOOL_ZONE }).replaceAll("\u00a0", " ");
  assert.equal(text("2026-12-30T17:00:00.000Z"), "до 30 дек.");
  assert.equal(text("2026-12-14T17:00:00.000Z"), "14 дек.");
  assert.equal(text(null), "20 дек.");
});

test("byNewestDone: the newest day first, whatever it is taken from; one instant — by id", () => {
  const rows = [
    homework("old", "2026-03-01T10:00:00.000Z", "2026-03-05T17:00:00.000Z"),
    homework("no-deadline", "2026-12-20T10:00:00.000Z"),
    // Given before the one above, due after it.
    homework("long", "2026-12-01T10:00:00.000Z", "2026-12-24T17:00:00.000Z"),
    homework("b", "2026-11-01T10:00:00.000Z", "2026-11-05T17:00:00.000Z"),
    homework("a", "2026-11-02T10:00:00.000Z", "2026-11-05T17:00:00.000Z"),
  ];

  assert.deepEqual([...rows].sort(byNewestDone).map(({ id }) => id), ["long", "no-deadline", "a", "b", "old"]);
  assert.deepEqual([...rows].reverse().sort(byNewestDone).map(({ id }) => id), ["long", "no-deadline", "a", "b", "old"]);
});
