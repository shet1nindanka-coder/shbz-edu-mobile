// «Теория» of a student (round 9 of the test people): which lesson its mark is of, and when it says that the other topics have none.
/// <reference path="../node_modules/@types/node/assert.d.ts" />
/// <reference path="../node_modules/@types/node/assert/strict.d.ts" />
/// <reference path="../node_modules/@types/node/test.d.ts" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { missesOwnTopic, theoryLesson } from "../src/screens/student/study/theory-model";

const library = [{ id: "lin", title: "Линейные уравнения" }, { id: "squ", title: "Квадратные функции" }];

describe("the theory", () => {
  const lesson = (day: number, topicTitles: string[], patch: { enrolled?: boolean; status?: "PLANNED" | "ACTIVE" | "FINISHED" } = {}) => ({
    enrolled: true,
    status: "PLANNED" as const,
    startsAt: `2026-12-${day}T15:00:00.000Z`,
    topicTitles,
    ...patch,
  });
  const day = (...lessons: ReturnType<typeof lesson>[]) => theoryLesson(lessons, library)?.startsAt.slice(8, 10) ?? null;

  // Вера signed up for two open lessons before the 31st, and «к занятию: чт, 31 декабря» was gone.
  it("is for the nearest own lesson that has a topic with a file, whatever stands before it", () => {
    assert.equal(day(lesson(31, ["Линейные уравнения"]), lesson(29, []), lesson(30, ["Дроби"])), "31");
    assert.equal(day(lesson(31, ["Линейные уравнения"]), lesson(30, ["Дроби", "Квадратные функции"])), "30");
    assert.equal(day(lesson(29, ["Линейные уравнения"], { enrolled: false }), lesson(28, ["Линейные уравнения"], { status: "FINISHED" })), null);
    assert.equal(day(), null);
  });

  it("says that there is none for the others when a topic of his own is among them", () => {
    assert.equal(missesOwnTopic(["lin", "fra"], library), true);
    assert.equal(missesOwnTopic(["lin", "squ"], library), false);
    assert.equal(missesOwnTopic([], library), false);
  });
});
