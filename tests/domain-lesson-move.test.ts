// What the phone remembers of a lesson that was moved, and which lesson a row of the bell is about (src/domain/lesson-move.ts).
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { keepLessonMoves, lessonOfNotice, movedFrom, rowsOfLesson, startBefore, type LessonMove } from "@/domain/lesson-move";

const NOW = Date.parse("2026-12-25T10:00:00.000Z");
const LATE = "2026-12-26T18:50:00.000Z"; // 21:50 in Moscow
const DAY = "2026-12-26T14:00:00.000Z"; // 17:00
const OTHER = "2026-12-28T14:00:00.000Z";

const lesson = (id: string, startsAt: string, more: { enrolled?: boolean; title?: string; autoTitle?: boolean; status?: string } = {}) => ({
  id,
  startsAt,
  enrolled: true,
  title: "Математика",
  autoTitle: true,
  status: "PLANNED",
  ...more,
});

describe("keepLessonMoves", () => {
  it("records from where an own lesson was moved", () => {
    const moves = keepLessonMoves([], [lesson("a", LATE)], [lesson("a", DAY)], NOW);
    assert.deepEqual(moves, [{ lessonId: "a", from: LATE, to: DAY, at: "2026-12-25T10:00:00.000Z" }]);
    // The same answer again: nothing new, the same array.
    assert.equal(keepLessonMoves(moves, [lesson("a", DAY)], [lesson("a", DAY)], NOW), moves);
  });

  it("a second move has its own from and to", () => {
    const first = keepLessonMoves([], [lesson("a", LATE)], [lesson("a", DAY)], NOW);
    const second = keepLessonMoves(first, [lesson("a", DAY)], [lesson("a", OTHER)], NOW + 1000);
    assert.deepEqual(
      second.map(({ from, to }) => [from, to]),
      [
        [LATE, DAY],
        [DAY, OTHER],
      ],
    );
  });

  it("says nothing of a lesson of others, of a new one, of one he has just signed up for", () => {
    const none: LessonMove[] = [];
    const cases: [ReturnType<typeof lesson>[], ReturnType<typeof lesson>[]][] = [
      [[lesson("a", LATE, { enrolled: false })], [lesson("a", DAY, { enrolled: false })]],
      [[lesson("a", LATE, { enrolled: false })], [lesson("a", DAY)]],
      [[], [lesson("a", DAY)]],
      [[lesson("a", LATE)], []],
      // The same moment written in another way.
      [[lesson("a", DAY)], [lesson("a", "2026-12-26T14:00:00Z")]],
    ];
    for (const [before, after] of cases) assert.equal(keepLessonMoves(none, before, after, NOW), none);
  });

  it("forgets a lesson that has begun and a move of long ago", () => {
    const moves = keepLessonMoves([], [lesson("a", LATE)], [lesson("a", DAY)], NOW);
    assert.deepEqual(keepLessonMoves(moves, [lesson("a", DAY)], [lesson("a", DAY)], Date.parse(DAY)), []);
    const far = lesson("b", "2027-03-01T14:00:00.000Z");
    const old = [{ lessonId: "b", from: LATE, to: far.startsAt, at: "2026-12-25T10:00:00.000Z" }];
    assert.equal(keepLessonMoves(old, [far], [far], NOW + 40 * 86_400_000), old);
    assert.deepEqual(keepLessonMoves(old, [far], [far], NOW + 46 * 86_400_000), []);
  });
});

describe("the lesson of a row of the bell", () => {
  const row = (startsAt: string, createdAt: string, params: Record<string, unknown> = {}, type = "lesson-scheduled") => ({
    type,
    createdAt,
    params: { title: "Математика", autoTitle: true, startsAt, ...params },
  });
  const set = row(LATE, "2026-12-24T10:00:00.000Z");
  const moved = row(DAY, "2026-12-25T09:00:00.000Z", { variant: "moved" });
  const rows = [moved, set];
  const a = lesson("a", DAY);
  const seen: LessonMove[] = [{ lessonId: "a", from: LATE, to: DAY, at: "2026-12-25T09:00:01.000Z" }];

  it("is his own one that begins at the moment of the row", () => {
    assert.equal(lessonOfNotice(moved, rows, [a, lesson("b", OTHER)], [])?.id, "a");
    assert.equal(lessonOfNotice(moved, rows, [lesson("a", DAY, { enrolled: false })], []), null);
  });

  it("of two at one hour — the one of the same name", () => {
    const named = lesson("n", DAY, { title: "Разбор пробника", autoTitle: false });
    assert.equal(lessonOfNotice(moved, rows, [named, a], [])?.id, "a");
    assert.equal(lessonOfNotice(row(DAY, moved.createdAt, { title: "Разбор пробника", autoTitle: undefined }), rows, [named, a], [])?.id, "n");
    assert.equal(lessonOfNotice(moved, rows, [a, lesson("c", DAY)], []), null);
  });

  it("follows a lesson this phone saw leave the hour of the row", () => {
    assert.equal(lessonOfNotice(set, [set], [a], seen)?.id, "a");
    assert.equal(lessonOfNotice(set, [set], [a], []), null);
    // Another own lesson has taken that hour: the row is about the one with its name.
    const taken = lesson("n", LATE, { title: "Разбор пробника", autoTitle: false });
    assert.equal(lessonOfNotice(set, [set], [taken, a], seen)?.id, "a");
  });

  it("without that memory follows the bell, when it leads to one lesson only", () => {
    assert.equal(lessonOfNotice(set, rows, [a, lesson("b", OTHER)], [])?.id, "a");
    const again = row(OTHER, "2026-12-25T09:30:00.000Z", { variant: "moved" });
    // Two lessons of one name were moved: which of them the old row was about is not known.
    assert.equal(lessonOfNotice(set, [again, ...rows], [a, lesson("b", OTHER)], []), null);
    // A lesson that was held before the move, or was cancelled, is not the one that was moved.
    assert.equal(lessonOfNotice(row("2026-12-24T14:00:00.000Z", "2026-12-23T10:00:00.000Z"), rows, [a], []), null);
    const cancelled = row(LATE, "2026-12-25T08:00:00.000Z", {}, "lesson-cancelled");
    assert.equal(lessonOfNotice(set, [cancelled, ...rows], [a], []), null);
    assert.equal(lessonOfNotice(cancelled, [cancelled, ...rows], [lesson("c", LATE)], []), null);
  });

  // Кирилл, round 10: Анна set the lesson and put its time right in the same minute, and the first row said that there was no such lesson.
  it("of two rows of one moment the one about the move is the later, in whatever order they stand", () => {
    const moment = set.createdAt;
    const at = { ...moved, createdAt: moment };
    for (const both of [[set, at], [at, set]]) {
      assert.equal(lessonOfNotice(set, both, [a], [])?.id, "a");
      assert.equal(lessonOfNotice(at, both, [a], [])?.id, "a");
      assert.equal(startBefore(at, both, [a], []), LATE);
      assert.equal(startBefore(set, both, [a], []), null);
      assert.equal(rowsOfLesson(set, both, [a], []).length, 2);
    }
    // Set and cancelled at once: it is gone.
    const cancelled = row(LATE, moment, {}, "lesson-cancelled");
    assert.equal(lessonOfNotice(set, [set, cancelled, moved], [a], []), null);
    assert.deepEqual(rowsOfLesson(set, [set, cancelled], [], []), [cancelled, set]);
  });

  it("says from where a lesson ahead was moved, until it begins", () => {
    const lessons = [a, lesson("b", OTHER)];
    assert.equal(movedFrom(a, rows, lessons, seen), LATE);
    // Another phone: the bell alone knows of the move, and of the time before it (Саша, Кирилл: «Было: …» there, «Перенесено учителем» here).
    assert.equal(movedFrom(a, rows, lessons, []), LATE);
    assert.equal(movedFrom(a, [moved], lessons, []), null);
    assert.equal(movedFrom(lessons[1]!, rows, lessons, seen), undefined);
    assert.equal(movedFrom(a, [set], lessons, []), undefined);
    assert.equal(movedFrom(lesson("a", DAY, { status: "ACTIVE" }), rows, lessons, seen), undefined);
    // Moved twice: the old time is the one before the last move.
    const twice: LessonMove[] = [...seen, { lessonId: "a", from: DAY, to: OTHER, at: "2026-12-25T09:30:00.000Z" }];
    assert.equal(movedFrom(lesson("a", OTHER), [], [lesson("a", OTHER)], twice), DAY);
  });
});
